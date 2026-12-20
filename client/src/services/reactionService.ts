import type {
  ClientGameState,
  GameDomainEvent,
  ReactionKind,
  RoomReactionPayload,
} from '@capitalloop/shared';
import { getSocket } from './socketClient';
import { soundService } from './soundService';

export interface ReactionPreset {
  id: string;
  kind: ReactionKind;
  label: string;
}

export const EMOJI_REACTIONS: readonly ReactionPreset[] = [
  { id: 'e_laugh', kind: 'EMOJI', label: '😂' },
  { id: 'e_money', kind: 'EMOJI', label: '💸' },
  { id: 'e_cry', kind: 'EMOJI', label: '😭' },
  { id: 'e_fire', kind: 'EMOJI', label: '🔥' },
  { id: 'e_devil', kind: 'EMOJI', label: '😈' },
  { id: 'e_clap', kind: 'EMOJI', label: '👏' },
  { id: 'e_shock', kind: 'EMOJI', label: '😱' },
  { id: 'e_deal', kind: 'EMOJI', label: '🤝' },
] as const;

export const QUICK_TEXT_REACTIONS: readonly ReactionPreset[] = [
  { id: 'q_payup', kind: 'QUICK_TEXT', label: 'Pay up!' },
  { id: 'q_nicedeal', kind: 'QUICK_TEXT', label: 'Nice deal!' },
  { id: 'q_unlucky', kind: 'QUICK_TEXT', label: 'So unlucky!' },
  { id: 'q_nomercy', kind: 'QUICK_TEXT', label: 'No mercy!' },
  { id: 'q_hurry', kind: 'QUICK_TEXT', label: 'Hurry up!' },
  { id: 'q_lucky', kind: 'QUICK_TEXT', label: 'Lucky roll!' },
  { id: 'q_wait', kind: 'QUICK_TEXT', label: 'Wait...' },
  { id: 'q_gg', kind: 'QUICK_TEXT', label: 'GG!' },
] as const;

const PRESET_MAP = new Map<string, ReactionPreset>(
  [...EMOJI_REACTIONS, ...QUICK_TEXT_REACTIONS].map((p) => [p.id, p]),
);

export interface ActiveReaction {
  id: string;
  playerId: string;
  kind: ReactionKind;
  label: string;
}

type PlayerReactionListener = (reaction: ActiveReaction | null) => void;

const DISPLAY_DURATION_MS = 2600;
export const REACTION_CLIENT_COOLDOWN_MS = 3000;

const activeByPlayer = new Map<string, ActiveReaction>();
const expiryTimers = new Map<string, number>();
const listenersByPlayer = new Map<string, Set<PlayerReactionListener>>();
const botPendingTimers = new Set<number>();
const botLastReactedAt = new Map<string, number>();

let socketBound = false;
let lastSelfSentAt = 0;

function notifyPlayer(playerId: string, reaction: ActiveReaction | null): void {
  const subs = listenersByPlayer.get(playerId);
  if (!subs) return;
  for (const fn of subs) {
    fn(reaction);
  }
}

function showReaction(playerId: string, presetId: string, id: string, playSound = true): void {
  const preset = PRESET_MAP.get(presetId);
  if (!preset) return;

  const existingTimer = expiryTimers.get(playerId);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }

  const next: ActiveReaction = {
    id,
    playerId,
    kind: preset.kind,
    label: preset.label,
  };
  activeByPlayer.set(playerId, next);
  notifyPlayer(playerId, next);

  if (playSound) {
    soundService.play('playerJoin');
  }

  const timerId = window.setTimeout(() => {
    expiryTimers.delete(playerId);
    if (activeByPlayer.get(playerId)?.id === id) {
      activeByPlayer.delete(playerId);
      notifyPlayer(playerId, null);
    }
  }, DISPLAY_DURATION_MS);

  expiryTimers.set(playerId, timerId);
}

export function ensureReactionSocketBound(): void {
  if (socketBound || typeof window === 'undefined') return;
  socketBound = true;
  const socket = getSocket();
  socket.on('room:reaction', (payload: RoomReactionPayload) => {
    showReaction(payload.playerId, payload.presetId, payload.id, true);
  });
}

export function subscribePlayerReaction(
  playerId: string,
  listener: PlayerReactionListener,
): () => void {
  ensureReactionSocketBound();
  let set = listenersByPlayer.get(playerId);
  if (!set) {
    set = new Set();
    listenersByPlayer.set(playerId, set);
  }
  set.add(listener);
  listener(activeByPlayer.get(playerId) ?? null);

  return () => {
    const cur = listenersByPlayer.get(playerId);
    if (!cur) return;
    cur.delete(listener);
    if (cur.size === 0) listenersByPlayer.delete(playerId);
  };
}

export function getReactionCooldownRemainingMs(): number {
  return Math.max(0, REACTION_CLIENT_COOLDOWN_MS - (Date.now() - lastSelfSentAt));
}

export function sendPlayerReaction(
  roomCode: string,
  playerId: string,
  sessionToken: string,
  presetId: string,
): Promise<boolean> {
  ensureReactionSocketBound();
  if (!PRESET_MAP.has(presetId)) return Promise.resolve(false);
  if (getReactionCooldownRemainingMs() > 0) return Promise.resolve(false);

  lastSelfSentAt = Date.now();
  return new Promise<boolean>((resolve) => {
    getSocket().emit(
      'room:sendReaction',
      { roomCode, playerId, sessionToken, presetId },
      (res) => {
        if (!res.ok) {
          soundService.play('error');
          resolve(false);
          return;
        }
        resolve(true);
      },
    );
  });
}

export function clearAllReactions(): void {
  for (const id of expiryTimers.values()) {
    window.clearTimeout(id);
  }
  expiryTimers.clear();
  for (const id of botPendingTimers) {
    window.clearTimeout(id);
  }
  botPendingTimers.clear();
  botLastReactedAt.clear();

  const playerIds = Array.from(activeByPlayer.keys());
  activeByPlayer.clear();
  for (const pid of playerIds) {
    notifyPlayer(pid, null);
  }
}

/** Simple deterministic hash so all connected players see identical rare bot reactions. */
function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function scheduleBotReaction(
  botId: string,
  presetId: string,
  seedKey: string,
  delayMs: number,
): void {
  const now = Date.now();
  const prev = botLastReactedAt.get(botId) ?? 0;
  if (now - prev < 14000) return; // Keep bots chill and rare (max 1 reaction per 14s per bot)
  botLastReactedAt.set(botId, now);

  const timerId = window.setTimeout(() => {
    botPendingTimers.delete(timerId);
    showReaction(botId, presetId, `bot_${seedKey}_${now}`, true);
  }, delayMs);
  botPendingTimers.add(timerId);
}

/**
 * Triggers rare, natural, deterministic contextual reactions for AI bots
 * purely from existing GameDomainEvent broadcasts — zero server/core changes.
 */
export function processBotReactionsFromEvents(
  roomCode: string,
  gameState: ClientGameState,
  events: GameDomainEvent[],
): void {
  if (typeof window === 'undefined' || events.length === 0) return;

  const activePlayerId = gameState.turnOrder[gameState.currentPlayerIndex] ?? '';
  const baseSeed = `${roomCode}:${gameState.turnNumber}:${gameState.log.length}`;

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i]!;
    const h = stableHash(`${baseSeed}:${i}:${ev.type}`);
    const roll = h % 100;
    const delayMs = 450 + (h % 550);

    switch (ev.type) {
      case 'RENT_PAID': {
        const receiver = gameState.players[ev.toPlayerId];
        const payer = gameState.players[activePlayerId];
        if (receiver?.isBot && roll < 38) {
          const choices = ['e_money', 'q_payup', 'e_devil'];
          scheduleBotReaction(receiver.id, choices[h % choices.length]!, `${baseSeed}_${i}`, delayMs);
          return;
        }
        if (payer?.isBot && roll >= 38 && roll < 70) {
          const choices = ['e_cry', 'q_unlucky', 'e_shock'];
          scheduleBotReaction(payer.id, choices[h % choices.length]!, `${baseSeed}_${i}`, delayMs);
          return;
        }
        break;
      }

      case 'SENT_TO_JAIL': {
        const jailed = gameState.players[activePlayerId];
        if (jailed?.isBot && roll < 55) {
          const choices = ['e_cry', 'q_unlucky', 'e_shock'];
          scheduleBotReaction(jailed.id, choices[h % choices.length]!, `${baseSeed}_${i}`, delayMs);
          return;
        }
        break;
      }

      case 'TRADE_UPDATED': {
        const trade = gameState.trades.find((t) => t.id === ev.tradeId);
        if (!trade) break;
        const proposer = gameState.players[trade.proposerId];
        const recipient = gameState.players[trade.recipientId];
        if (ev.status === 'ACCEPTED') {
          const bot = recipient?.isBot ? recipient : proposer?.isBot ? proposer : null;
          if (bot && roll < 65) {
            const choices = ['q_nicedeal', 'e_deal', 'e_clap'];
            scheduleBotReaction(bot.id, choices[h % choices.length]!, `${baseSeed}_${i}`, delayMs);
            return;
          }
        } else if (ev.status === 'REJECTED' && proposer?.isBot && roll < 45) {
          scheduleBotReaction(proposer.id, 'q_nomercy', `${baseSeed}_${i}`, delayMs);
          return;
        }
        break;
      }

      case 'AUCTION_ENDED': {
        if (!ev.winnerId) break;
        const winner = gameState.players[ev.winnerId];
        if (winner?.isBot && roll < 45) {
          const choices = ['e_fire', 'e_devil', 'q_nomercy'];
          scheduleBotReaction(winner.id, choices[h % choices.length]!, `${baseSeed}_${i}`, delayMs);
          return;
        }
        break;
      }

      case 'VACATION_POT_WON': {
        const winner = gameState.players[ev.playerId];
        if (winner?.isBot && roll < 60) {
          const choices = ['q_lucky', 'e_fire', 'e_laugh'];
          scheduleBotReaction(winner.id, choices[h % choices.length]!, `${baseSeed}_${i}`, delayMs);
          return;
        }
        break;
      }

      case 'DEBT_REQUIRED': {
        const debtorId = gameState.pendingDebt?.debtorId;
        const debtor = debtorId ? gameState.players[debtorId] : undefined;
        if (debtor?.isBot && roll < 50) {
          scheduleBotReaction(debtor.id, h % 2 === 0 ? 'e_shock' : 'e_cry', `${baseSeed}_${i}`, delayMs);
          return;
        }
        break;
      }

      case 'GAME_FINISHED': {
        const champ = gameState.players[ev.winnerId];
        if (champ?.isBot) {
          scheduleBotReaction(champ.id, 'q_gg', `${baseSeed}_${i}`, 400);
          return;
        }
        break;
      }

      default:
        break;
    }
  }
}
