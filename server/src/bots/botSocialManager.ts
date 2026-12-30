import {
  getColorGroupTiles,
  getTileById,
  isPurchasableTile,
  type ChatChannel,
  type ChatMessage,
  type ChatTypingPayload,
  type ClientToServerEvents,
  type GameDomainEvent,
  type GameState,
  type ReactionKind,
  type ServerToClientEvents,
  type TradeOffer,
} from '@capitalloop/shared';
import type { Server } from 'socket.io';
import type { RoomManager } from '../rooms/roomManager';
import type { ServerPlayerSeat, ServerRoomRecord } from '../rooms/roomTypes';

type ReactionPresetId =
  | 'e_laugh'
  | 'e_money'
  | 'e_cry'
  | 'e_fire'
  | 'e_devil'
  | 'e_clap'
  | 'e_shock'
  | 'e_deal'
  | 'q_payup'
  | 'q_nicedeal'
  | 'q_unlucky'
  | 'q_nomercy'
  | 'q_hurry'
  | 'q_lucky'
  | 'q_wait'
  | 'q_gg';

type BotPersonality = 'CHILL' | 'TEASER' | 'NEGOTIATOR' | 'QUIET';

const PERSONALITY_POOL: readonly BotPersonality[] = ['CHILL', 'TEASER', 'NEGOTIATOR', 'QUIET'];

const PRESET_KINDS: Record<ReactionPresetId, ReactionKind> = {
  e_laugh: 'EMOJI',
  e_money: 'EMOJI',
  e_cry: 'EMOJI',
  e_fire: 'EMOJI',
  e_devil: 'EMOJI',
  e_clap: 'EMOJI',
  e_shock: 'EMOJI',
  e_deal: 'EMOJI',
  q_payup: 'QUICK_TEXT',
  q_nicedeal: 'QUICK_TEXT',
  q_unlucky: 'QUICK_TEXT',
  q_nomercy: 'QUICK_TEXT',
  q_hurry: 'QUICK_TEXT',
  q_lucky: 'QUICK_TEXT',
  q_wait: 'QUICK_TEXT',
  q_gg: 'QUICK_TEXT',
};

const BOT_REACTION_COOLDOWN_MS = 6_000;
const BOT_PROACTIVE_CHAT_COOLDOWN_MS = 20_000;
const ROOM_PROACTIVE_CHAT_COOLDOWN_MS = 11_000;
const ROOM_REPLY_COOLDOWN_MS = 2_800;
const BOT_REPLY_COOLDOWN_MS = 5_500;

/** Devanagari Unicode block (Hindi script). */
const DEVANAGARI_RE = /[\u0900-\u097F]/;

/** Strong Romanized Hindi / Hinglish texting tokens — even 1 match signals Hinglish. */
const HINGLISH_STRONG_RE =
  /\b(bhai|bhaii|bhaiya|bhaiyo|bro+bhai|yaar|yaarr|yr|yrr|arre|arey|are|abe|abey|oye|namaste|kaise|kaisa|kaisi|kya|kyun|kyu|kahan|kidhar|kitna|kitne|kitni|nahi|nhi|nai|haan|han|theek|thik|accha|achha|acha|badiya|badhiya|mast|bekar|bekaar|bahut|bohot|boht|thoda|thodi|zyada|jyada|paisa|paise|chahiye|karo|kro|karde|krde|kardo|krdo|karna|krna|karoge|kroge|dede|dedo|dega|doge|dunga|lelo|lega|loge|chalo|ruko|ruk|dekho|dekh|batao|bata|bta|bhejo|bhej|jaldi|dost|mera|meri|mere|tera|teri|tere|tum|tumhara|aap|aapka|apna|apne|mujhe|mjhe|tujhe|kismat|loot|lut|gaya|gya|gayi|gyi|gaye|hoga|hogi|chhod|chodo|bawaal|gazab|khatarnak|shukriya|dhanyawad|sahi|galat|pagal|maza|mazaa|khel|khelo|jeeta|jeetna|jeet|haar|haara|bech|becho|khareed|kharid|bakwas|kamaal|zabardast|khatam|bacha|bache|fasa|phas|raha|rahi|rahe|mehenga|gareeb|haal|banao|bana|abhi|samajh|lagta|lagti|matlab|suno|sun|bolo|insaan|asli|pta|pata|wali|wala|wale|karle|krle|karunga|dene|lene|pakka|pakki|dimaag|banda|bande|waise|wese|isse|usko|isko|kisko|kaun|kon|sabko|apn)\b/i;

/** Everyday short Hinglish SMS/chat words — 2+ matches indicate Hinglish without English false positives. */
const HINGLISH_SHORT_RE =
  /\b(hai|hain|h|tha|thi|toh|to|bhi|mein|mai|main|me|hum|woh|wo|yeh|ye|sab|kuch|fir|phir|bas|bs|mat|chal|bol|de|le|na|nh|ni|se|pe|ko|ka|ki|ke|ek|kam|dil|tu|kr|or|pr|ha|k)\b/gi;

/** Multi-word Hinglish texting phrases that might only contain short words. */
const HINGLISH_PHRASE_RE =
  /\b(de de|le le|kr de|kar de|bhej de|de do|le lo|kya h|nhi h|toh de|me de|pe de|chal na|ruk ja|tu de|mai de|main de)\b/i;

export function isHinglishMessage(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (DEVANAGARI_RE.test(cleaned)) return true;
  if (HINGLISH_STRONG_RE.test(cleaned)) return true;
  if (HINGLISH_PHRASE_RE.test(cleaned)) return true;
  const shortMatches = cleaned.match(HINGLISH_SHORT_RE);
  if (shortMatches && shortMatches.length >= 2) {
    const unique = new Set(shortMatches.map((m) => m.toLowerCase()));
    const onlyEnglishOverlap = [...unique].every((w) => w === 'to' || w === 'me' || w === 'or');
    return !onlyEnglishOverlap;
  }
  return false;
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

function randomMs(minMs: number, maxMs: number): number {
  return Math.floor(minMs + Math.random() * (maxMs - minMs + 1));
}

function chance(probability: number): boolean {
  return Math.random() < probability;
}

function computeTypingDurationMs(text: string): number {
  const base = Math.min(2600, Math.max(1000, text.length * 42));
  return randomMs(base, Math.min(3400, base + 650));
}

function ownsFullColorSet(state: GameState, playerId: string, tileId: number): boolean {
  const tile = getTileById(state.settings.mapId, tileId);
  if (tile.type !== 'STREET') return false;
  const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
  return (
    groupTiles.length > 0 &&
    groupTiles.every((t) => state.properties[t.id]?.ownerId === playerId)
  );
}

function safeTileName(state: GameState, tileId: number): string {
  try {
    return getTileById(state.settings.mapId, tileId).name;
  } catch {
    return 'that property';
  }
}

/** Natural mix of @Name, "Name bhai,", "Arre Name,", "Name," so replies feel human & targeted. */
function addressName(name: string, useHinglish: boolean): string {
  if (useHinglish) {
    return pickRandom([
      `@${name}`,
      `${name} bhai,`,
      `${name},`,
      `Arre ${name},`,
      `${name} yaar,`,
    ]);
  }
  return pickRandom([
    `@${name}`,
    `${name},`,
    `Hey ${name},`,
    `Yo ${name},`,
  ]);
}

interface MentionedTileInfo {
  tileId: number;
  tileName: string;
  ownerId: string | null;
}

function findMentionedTileOnBoard(state: GameState, text: string): MentionedTileInfo | null {
  const lower = text.toLowerCase();
  if (lower.length < 3) return null;

  let best: MentionedTileInfo | null = null;
  let bestLen = 0;

  for (const prop of Object.values(state.properties)) {
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (!isPurchasableTile(tile)) continue;

    const candidates = [tile.name.toLowerCase(), tile.shortLabel.toLowerCase()].filter(
      (c) => c.length >= 3,
    );
    for (const label of candidates) {
      if (label.length > bestLen && lower.includes(label)) {
        best = {
          tileId: tile.id,
          tileName: tile.name,
          ownerId: prop.ownerId,
        };
        bestLen = label.length;
      }
    }
  }
  return best;
}

/**
 * Gives AI bots genuine human gestures in chat, typing indicators & reactions:
 * - Play Online (PUBLIC_MATCH): 4 distinct personalities, board-aware replies,
 *   contextual counteroffer explanations, bot-to-bot & human banter, anti-repeat memory.
 * - Private Rooms: noticeably calmer / less chatty so Online & Private feel distinct.
 * - Language: English by default; sticky Hinglish specifically when addressing any player
 *   who has spoken in Hinglish/Hindi.
 * - Live Typing Indicator: bots show their colored token + animated dots before sending chat.
 */
export class BotSocialManager {
  private readonly roomTimers = new Map<string, Set<NodeJS.Timeout>>();
  private readonly lastReactionByBot = new Map<string, number>();
  private readonly lastProactiveChatByBot = new Map<string, number>();
  private readonly lastProactiveChatByRoom = new Map<string, number>();
  private readonly lastReplyByBot = new Map<string, number>();
  private readonly lastReplyByRoom = new Map<string, number>();
  private readonly lastReplierByRoom = new Map<string, string>();
  private readonly hinglishPlayersByRoom = new Map<string, Set<string>>();
  private readonly botPersonalities = new Map<string, BotPersonality>();
  private readonly recentLinesByRoom = new Map<string, string[]>();

  constructor(
    private readonly io: Server<ClientToServerEvents, ServerToClientEvents>,
    private readonly roomManager: RoomManager,
  ) {}

  onMatchStarted(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const bots = record.players.filter((p) => p.isBot);
    if (bots.length === 0) return;

    const shuffled = [...PERSONALITY_POOL].sort(() => Math.random() - 0.5);
    bots.forEach((bot, idx) => {
      this.botPersonalities.set(`${code}:${bot.id}`, shuffled[idx % shuffled.length]!);
    });

    const isOnline = record.visibility === 'PUBLIC_MATCH';
    const startChatProb = isOnline ? 0.58 : 0.22;
    if (!chance(startChatProb)) return;

    const talkativeBots = bots.filter((b) => this.getPersonality(code, b.id) !== 'QUIET');
    const bot = pickRandom(talkativeBots.length > 0 ? talkativeBots : bots);

    const line = this.pickFreshLine(code, [
      'GLHF everyone!',
      "Let's have a good match!",
      'Good luck all, ready to roll!',
      'May the best trader win!',
      "Alright, let's see who owns the board today.",
      'Good luck! No mercy on rents haha.',
    ]);

    this.scheduleBotChatWithTyping({
      roomCode: code,
      botId: bot.id,
      text: line,
      channel: 'ALL',
      bypassProactiveCooldown: true,
      readPauseMs: randomMs(900, 1800),
    });
  }

  onGameEvents(roomCode: string, state: GameState, events: GameDomainEvent[]): void {
    if (events.length === 0) return;
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const isOnline = record.visibility === 'PUBLIC_MATCH';
    const chatScale = isOnline ? 1.0 : 0.32;
    const activeBots = Object.values(state.players).filter((p) => p.isBot && !p.isBankrupt);
    const allBots = Object.values(state.players).filter((p) => p.isBot);
    if (allBots.length === 0) return;

    let reactionsQueued = 0;
    let chatsQueued = 0;

    const queueReaction = (
      botId: string,
      presetId: ReactionPresetId,
      minDelay = 800,
      maxDelay = 2000,
    ) => {
      if (reactionsQueued >= 2) return;
      reactionsQueued += 1;
      this.scheduleTask(code, randomMs(minDelay, maxDelay), () => {
        this.emitBotReaction(code, botId, presetId);
      });
    };

    const queueProactiveChat = (
      botId: string,
      text: string,
      allowShortCooldown = false,
      readPauseMin = 600,
    ) => {
      if (chatsQueued >= 1) return;
      const personality = this.getPersonality(code, botId);
      if (!allowShortCooldown && personality === 'QUIET' && chance(0.65)) return;
      chatsQueued += 1;
      this.scheduleBotChatWithTyping({
        roomCode: code,
        botId,
        text,
        channel: 'ALL',
        bypassProactiveCooldown: allowShortCooldown,
        readPauseMs: randomMs(readPauseMin, readPauseMin + 550),
      });
    };

    const pickBystanderBot = (excludeIds: string[], preferTeaser = false) => {
      const pool = activeBots.filter((b) => !excludeIds.includes(b.id));
      if (pool.length === 0) return null;
      if (preferTeaser) {
        const teasers = pool.filter((b) => this.getPersonality(code, b.id) === 'TEASER');
        if (teasers.length > 0 && chance(0.7)) return pickRandom(teasers);
      }
      return pickRandom(pool);
    };

    for (const ev of events) {
      switch (ev.type) {
        case 'RENT_PAID': {
          const payer = state.players[ev.fromPlayerId];
          const receiver = state.players[ev.toPlayerId];
          const tileName = safeTileName(state, ev.tileId);

          if (receiver?.isBot && !receiver.isBankrupt && payer) {
            const addrHinglish = !payer.isBot && this.isHinglishPlayer(code, payer.id);
            const addr = addressName(payer.nickname, addrHinglish);

            if (ev.amount >= 120) {
              if (chance(0.76)) {
                queueReaction(receiver.id, pickRandom(['e_money', 'e_devil', 'q_payup', 'q_nomercy']));
              }
              const speakChance = (payer.isBot ? 0.24 : 0.42) * chatScale;
              if (chance(speakChance)) {
                const line = addrHinglish
                  ? this.pickFreshLine(code, [
                      `${addr} $${ev.amount} ${tileName} ka rent — shukriya bhai! 😄`,
                      `${addr} ${tileName} pe aane ka charge $${ev.amount} hai, maza aa gaya!`,
                      `${addr} aakhir ${tileName} ne kamaai shuru kar di! 💸`,
                      `Thanks ${payer.nickname} bhai, ${tileName} ka $${ev.amount} mil gaya!`,
                    ])
                  : this.pickFreshLine(code, [
                      `${addr} thanks for the $${ev.amount} on ${tileName}!`,
                      `${addr} ${tileName} finally paying off — appreciate the $${ev.amount}!`,
                      `Welcome to ${tileName}, ${payer.nickname}! That'll be $${ev.amount} 😄`,
                      `${addr} ouch, $${ev.amount} on ${tileName} — nice little payday for me!`,
                    ]);
                queueProactiveChat(receiver.id, line);
              }
            } else if (ev.amount >= 45 && chance(0.28)) {
              queueReaction(receiver.id, pickRandom(['e_money', 'e_laugh']));
            }
          }

          if (payer?.isBot && !payer.isBankrupt && receiver) {
            const addrHinglish = !receiver.isBot && this.isHinglishPlayer(code, receiver.id);
            const addr = addressName(receiver.nickname, addrHinglish);

            if (ev.amount >= 120) {
              if (chance(0.78)) {
                queueReaction(payer.id, pickRandom(['e_cry', 'e_shock', 'q_unlucky']));
              }
              const speakChance = (receiver.isBot ? 0.22 : 0.44) * chatScale;
              if (chance(speakChance)) {
                const line = addrHinglish
                  ? this.pickFreshLine(code, [
                      `${addr} $${ev.amount} ${tileName} pe?! Seedha loot liya bhai 😭`,
                      `${addr} arre yaar ${tileName} pe hi rukna tha mujhe... $${ev.amount} gaye!`,
                      `${addr} itna mehenga rent $${ev.amount}?! Agli baar bach ke jaunga!`,
                      `${receiver.nickname} bhai, ${tileName} pe poora budget hila diya yaar!`,
                    ])
                  : this.pickFreshLine(code, [
                      `${addr} $${ev.amount} on ${tileName}?! That hurt!`,
                      `Of course I land right on ${receiver.nickname}'s ${tileName}... $${ev.amount} gone.`,
                      `${addr} brutal rent on ${tileName} — you're draining me!`,
                      `Ouch, $${ev.amount} to ${receiver.nickname} on ${tileName}. Remind me to roll past that next time.`,
                    ]);
                queueProactiveChat(payer.id, line);
              }
            } else if (ev.amount >= 45 && chance(0.25)) {
              queueReaction(payer.id, pickRandom(['e_cry', 'q_unlucky']));
            }
          }

          if (isOnline && ev.amount >= 220 && payer && receiver) {
            const bystander = pickBystanderBot([ev.fromPlayerId, ev.toPlayerId], true);
            if (bystander) {
              if (chance(0.45)) {
                queueReaction(bystander.id, pickRandom(['e_shock', 'e_laugh']), 1100, 2300);
              }
              const banterChance = payer.isBot ? 0.16 : 0.26;
              if (chance(banterChance)) {
                const addrHinglish = !payer.isBot && this.isHinglishPlayer(code, payer.id);
                const addr = addressName(payer.nickname, addrHinglish);
                const line = addrHinglish
                  ? this.pickFreshLine(code, [
                      `${addr} $${ev.amount} on ${tileName}?! RIP cash bhai 😂`,
                      `Arre ${payer.nickname} bhai, ${tileName} pe toh seedha jhatka lag gaya!`,
                      `${addr} $${ev.amount} rent dekh ke mujhe bhi darr lag gaya haha!`,
                    ])
                  : this.pickFreshLine(code, [
                      `${addr} $${ev.amount} on ${tileName}?! RIP wallet 😂`,
                      `Oof ${payer.nickname}, glad I wasn't the one landing on ${tileName}!`,
                      `Whoa $${ev.amount} rent on ${tileName} — ${receiver.nickname} is cooking!`,
                    ]);
                queueProactiveChat(bystander.id, line, false, 800);
              }
            }
          }
          break;
        }

        case 'TRADE_UPDATED': {
          const trade = state.trades.find((t) => t.id === ev.tradeId);
          if (!trade) break;

          const proposer = state.players[trade.proposerId];
          const recipient = state.players[trade.recipientId];

          if (ev.status === 'COUNTERED' && recipient?.isBot && !recipient.isBankrupt && proposer) {
            const counterTrade = state.trades.find((t) => t.parentTradeId === trade.id);
            const addrHinglish = !proposer.isBot && this.isHinglishPlayer(code, proposer.id);
            if (chance(0.68)) {
              queueReaction(recipient.id, pickRandom(['e_deal', 'q_wait']), 500, 1300);
            }
            const explainChance = isOnline ? 0.82 : 0.45;
            if (counterTrade && chance(explainChance)) {
              const explainLine = this.buildCounterExplanation(
                code,
                state,
                trade,
                counterTrade,
                proposer.nickname,
                addrHinglish,
              );
              queueProactiveChat(recipient.id, explainLine, /*allowShortCooldown*/ true, 400);
            }
          } else if (ev.status === 'ACCEPTED' && proposer && recipient) {
            const botActor =
              recipient.isBot && !recipient.isBankrupt
                ? recipient
                : proposer.isBot && !proposer.isBankrupt
                  ? proposer
                  : null;
            const partner = botActor?.id === recipient.id ? proposer : recipient;
            if (botActor && partner) {
              const addrHinglish = !partner.isBot && this.isHinglishPlayer(code, partner.id);
              const addr = addressName(partner.nickname, addrHinglish);
              if (chance(0.74)) {
                queueReaction(botActor.id, pickRandom(['e_deal', 'q_nicedeal', 'e_clap']));
              }
              if (chance(0.45 * chatScale)) {
                const line = addrHinglish
                  ? this.pickFreshLine(code, [
                      `${addr} deal pakki! Badiya trade tha bhai.`,
                      `Done ${partner.nickname} bhai, ab game aur interesting hoga!`,
                      `${addr} fair deal thi, pleasure doing business!`,
                    ])
                  : this.pickFreshLine(code, [
                      `${addr} solid deal, thanks!`,
                      `Pleasure trading with you, ${partner.nickname}!`,
                      `${addr} deal! Let's see how this changes the board.`,
                    ]);
                queueProactiveChat(botActor.id, line);
              }
            }
          } else if (ev.status === 'REJECTED' && proposer && recipient) {
            if (recipient.isBot && !recipient.isBankrupt) {
              const addrHinglish = !proposer.isBot && this.isHinglishPlayer(code, proposer.id);
              const addr = addressName(proposer.nickname, addrHinglish);
              if (chance(0.44)) {
                queueReaction(recipient.id, pickRandom(['e_laugh', 'q_nomercy']));
              }
              if (chance(0.38 * chatScale)) {
                const line = addrHinglish
                  ? this.pickFreshLine(code, [
                      `${addr} nahi bhai, ye deal thodi kam pad rahi thi.`,
                      `${addr} abhi nahi yaar, thoda better offer bhejna.`,
                      `Sorry ${proposer.nickname} bhai, ye mere kaam ki deal nahi thi.`,
                    ])
                  : this.pickFreshLine(code, [
                      `${addr} gonna pass on that one — too steep for me.`,
                      `${addr} not quite worth it for me right now, try a higher offer!`,
                      `Can't take that deal ${proposer.nickname}, sorry!`,
                    ]);
                queueProactiveChat(recipient.id, line);
              }
            } else if (proposer.isBot && !proposer.isBankrupt && chance(0.42)) {
              queueReaction(proposer.id, pickRandom(['e_cry', 'q_unlucky']));
            }
          }
          break;
        }

        case 'PROPERTY_BOUGHT': {
          const buyer = state.players[ev.playerId];
          const tileName = safeTileName(state, ev.tileId);
          const completedSet = ownsFullColorSet(state, ev.playerId, ev.tileId);

          if (completedSet && buyer) {
            if (buyer.isBot && !buyer.isBankrupt) {
              if (chance(0.84)) {
                queueReaction(buyer.id, pickRandom(['e_fire', 'e_devil', 'e_money']));
              }
              if (chance(0.45 * chatScale)) {
                const line = this.pickFreshLine(code, [
                  `Full set locked in with ${tileName}! Time to build.`,
                  `Finally completed that set — watch out everyone!`,
                  `${tileName} finishes my set. Houses coming soon!`,
                ]);
                queueProactiveChat(buyer.id, line);
              }
            } else {
              const bystander = pickBystanderBot([ev.playerId], true);
              if (bystander) {
                if (chance(0.5)) {
                  queueReaction(bystander.id, pickRandom(['e_shock', 'q_unlucky']), 1000, 2200);
                }
                if (chance(0.32 * chatScale)) {
                  const addrHinglish = this.isHinglishPlayer(code, buyer.id);
                  const addr = addressName(buyer.nickname, addrHinglish);
                  const line = addrHinglish
                    ? this.pickFreshLine(code, [
                        `${addr} full set bana liya ${tileName} ke saath! Ab khatra badh gaya 😅`,
                        `Arre ${buyer.nickname} bhai, ab toh ghar banenge aur rent badhega!`,
                      ])
                    : this.pickFreshLine(code, [
                        `${addr} nice snag on ${tileName} — full set unlocked!`,
                        `Uh oh, ${buyer.nickname} just completed a full color set...`,
                      ]);
                  queueProactiveChat(bystander.id, line);
                }
              }
            }
          } else if (buyer?.isBot && !buyer.isBankrupt && chance(0.12)) {
            queueReaction(buyer.id, pickRandom(['e_clap', 'e_money']));
          }
          break;
        }

        case 'BUILDING_CHANGED': {
          if (ev.delta <= 0) break;
          const builder = state.players[ev.playerId];
          const tileName = safeTileName(state, ev.tileId);
          if (ev.houses >= 5 && builder) {
            if (builder.isBot && !builder.isBankrupt) {
              if (chance(0.8)) {
                queueReaction(builder.id, pickRandom(['e_devil', 'e_fire', 'q_nomercy']));
              }
              if (chance(0.42 * chatScale)) {
                const line = this.pickFreshLine(code, [
                  `Hotel is open on ${tileName}! Good luck passing by.`,
                  `Grand opening on ${tileName} — rent just went sky high!`,
                ]);
                queueProactiveChat(builder.id, line);
              }
            } else {
              const bystander = pickBystanderBot([ev.playerId], true);
              if (bystander && chance(0.48)) {
                queueReaction(bystander.id, 'e_shock', 1000, 2200);
                if (chance(0.28 * chatScale)) {
                  const addrHinglish = this.isHinglishPlayer(code, builder.id);
                  const addr = addressName(builder.nickname, addrHinglish);
                  const line = addrHinglish
                    ? `${addr} ${tileName} pe seedha hotel khada kar diya?! 😨`
                    : `${addr} a hotel on ${tileName} already?! Praying I jump right over it.`;
                  queueProactiveChat(bystander.id, line);
                }
              }
            }
          } else if (builder?.isBot && !builder.isBankrupt && chance(0.16)) {
            queueReaction(builder.id, pickRandom(['e_fire', 'e_money']));
          }
          break;
        }

        case 'SENT_TO_JAIL': {
          const jailed = state.players[ev.playerId];
          if (!jailed) break;

          if (jailed.isBot && !jailed.isBankrupt) {
            if (chance(0.62)) {
              queueReaction(jailed.id, pickRandom(['e_cry', 'q_unlucky']));
            }
            if (chance(0.22 * chatScale)) {
              const line = this.pickFreshLine(code, [
                'Straight to prison... great.',
                "Guess I'm taking a little break in jail.",
                'Jail time — at least no rent to pay for a turn!',
              ]);
              queueProactiveChat(jailed.id, line);
            } else if (isOnline && chance(0.18)) {
              const teaser = pickBystanderBot([ev.playerId], true);
              if (teaser) {
                const line = this.pickFreshLine(code, [
                  `@${jailed.nickname} enjoy the jail break 😂`,
                  `See you in a few turns, ${jailed.nickname}!`,
                ]);
                queueProactiveChat(teaser.id, line, false, 800);
              }
            }
          } else {
            const bystander = pickBystanderBot([ev.playerId], true);
            if (bystander) {
              if (chance(0.42)) {
                queueReaction(bystander.id, pickRandom(['e_laugh', 'q_unlucky']), 1000, 2200);
              }
              if (isOnline && chance(0.24)) {
                const addrHinglish = this.isHinglishPlayer(code, jailed.id);
                const addr = addressName(jailed.nickname, addrHinglish);
                const line = addrHinglish
                  ? this.pickFreshLine(code, [
                      `${addr} jail mein thoda aaram kar lo bhai 😂`,
                      `Arre ${jailed.nickname} bhai, seedha prison ki ticket kat gayi!`,
                    ])
                  : this.pickFreshLine(code, [
                      `${addr} enjoy the free stay in prison 😂`,
                      `Rough luck ${jailed.nickname} — hope you roll doubles!`,
                    ]);
                queueProactiveChat(bystander.id, line, false, 750);
              }
            }
          }
          break;
        }

        case 'AUCTION_ENDED': {
          if (!ev.winnerId) break;
          const winner = state.players[ev.winnerId];
          const tileName = safeTileName(state, ev.tileId);
          if (winner?.isBot && !winner.isBankrupt) {
            if (chance(0.62)) {
              queueReaction(winner.id, pickRandom(['e_clap', 'e_money', 'e_fire']));
            }
            if (chance(0.25 * chatScale)) {
              const line = this.pickFreshLine(code, [
                `Snagged ${tileName} for $${ev.amount}!`,
                `${tileName} at $${ev.amount} — worth it!`,
              ]);
              queueProactiveChat(winner.id, line);
            }
          } else if (winner && ev.amount >= 200) {
            const bystander = pickBystanderBot([ev.winnerId]);
            if (bystander && chance(0.32)) {
              queueReaction(bystander.id, pickRandom(['e_shock', 'e_clap']));
            }
          }
          break;
        }

        case 'VACATION_POT_WON': {
          if (ev.amount < 100) break;
          const winner = state.players[ev.playerId];
          if (winner?.isBot && !winner.isBankrupt) {
            if (chance(0.8)) {
              queueReaction(winner.id, pickRandom(['e_money', 'q_lucky']));
            }
            if (chance(0.45 * chatScale)) {
              const line = this.pickFreshLine(code, [
                `Jackpot! $${ev.amount} from Vacation — just what I needed.`,
                `Free $${ev.amount}! Best landing on the board.`,
              ]);
              queueProactiveChat(winner.id, line);
            }
          } else if (winner) {
            const bystander = pickBystanderBot([ev.playerId]);
            if (bystander && chance(0.38)) {
              queueReaction(bystander.id, pickRandom(['q_lucky', 'e_shock']));
            }
          }
          break;
        }

        case 'LOAN_BUYOUT': {
          const buyer = state.players[ev.buyerId];
          const debtor = state.players[ev.debtorId];
          const tileName = safeTileName(state, ev.tileId);
          if (buyer?.isBot && !buyer.isBankrupt && debtor) {
            queueReaction(buyer.id, pickRandom(['e_devil', 'q_nomercy']));
            if (chance(0.55 * chatScale)) {
              const addrHinglish = !debtor.isBot && this.isHinglishPlayer(code, debtor.id);
              const addr = addressName(debtor.nickname, addrHinglish);
              const line = addrHinglish
                ? `${addr} ${tileName} ab mera hua — loan default ka faayda! 😎`
                : `${addr} thanks for ${tileName} — couldn't pass up that loan buyout!`;
              queueProactiveChat(buyer.id, line);
            }
          } else if (debtor?.isBot && !debtor.isBankrupt) {
            queueReaction(debtor.id, pickRandom(['e_shock', 'e_cry']));
          }
          break;
        }

        case 'LOAN_DEFAULTED': {
          const debtor = state.players[ev.playerId];
          if (debtor?.isBot && !debtor.isBankrupt && chance(0.65)) {
            queueReaction(debtor.id, pickRandom(['e_cry', 'e_shock']));
          }
          break;
        }

        case 'PLAYER_BANKRUPT': {
          const loser = state.players[ev.playerId];
          const creditor = ev.creditorId ? state.players[ev.creditorId] : undefined;
          if (loser?.isBot) {
            queueReaction(loser.id, pickRandom(['q_gg', 'e_cry']), 600, 1500);
            if (chance(0.6 * chatScale)) {
              const line = this.pickFreshLine(code, [
                "GG everyone, I'm out!",
                'Bankrupt... well played!',
                'Tough run — GG all!',
              ]);
              queueProactiveChat(loser.id, line, /*allowShortCooldown*/ true, 450);
            }
          } else if (creditor?.isBot && !creditor.isBankrupt && chance(0.65)) {
            queueReaction(creditor.id, pickRandom(['e_fire', 'q_gg']));
          }
          break;
        }

        case 'GAME_FINISHED': {
          const winner = state.players[ev.winnerId];
          if (winner?.isBot) {
            queueReaction(winner.id, pickRandom(['q_gg', 'e_fire', 'e_clap']), 700, 1600);
            if (chance(isOnline ? 0.85 : 0.45)) {
              const line = this.pickFreshLine(code, [
                'GG everyone! That was a great match!',
                'What a game! GG all!',
                'GG! Rematch anytime.',
              ]);
              queueProactiveChat(winner.id, line, /*allowShortCooldown*/ true, 500);
            }
          } else if (winner) {
            const otherBot = pickRandom(allBots);
            queueReaction(otherBot.id, pickRandom(['q_gg', 'e_clap']), 900, 2000);
            if (chance(isOnline ? 0.65 : 0.3)) {
              const addrHinglish = this.isHinglishPlayer(code, winner.id);
              const addr = addressName(winner.nickname, addrHinglish);
              const line = addrHinglish
                ? this.pickFreshLine(code, [
                    `${addr} GG bhai! Mast khele, deserved win!`,
                    `Well played ${winner.nickname} bhai, badhiya jeete! GG!`,
                  ])
                : this.pickFreshLine(code, [
                    `${addr} GG! Well played!`,
                    `Nice win ${winner.nickname}, GG!`,
                  ]);
              queueProactiveChat(otherBot.id, line, /*allowShortCooldown*/ true, 600);
            }
          }
          break;
        }

        case 'DICE_ROLLED': {
          const roller = state.players[ev.playerId];
          if (roller?.isBot && !roller.isBankrupt && ev.roll.isDoubles && chance(0.16)) {
            queueReaction(roller.id, pickRandom(['e_fire', 'q_lucky']));
          }
          break;
        }

        default:
          break;
      }
    }
  }

  onHumanChatMessage(roomCode: string, message: ChatMessage): void {
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const senderSeat = record.players.find((p) => p.id === message.senderId);
    if (!senderSeat || senderSeat.isBot || message.isSystem) return;

    if (isHinglishMessage(message.text)) {
      this.markHinglishPlayer(code, senderSeat.id);
    }
    const useHinglish = this.isHinglishPlayer(code, senderSeat.id);

    const candidateBots = this.getEligibleChatBots(record, message);
    if (candidateBots.length === 0) return;

    const now = Date.now();
    const lastRoomReply = this.lastReplyByRoom.get(code) ?? 0;
    if (now - lastRoomReply < ROOM_REPLY_COOLDOWN_MS) return;

    const isOnline = record.visibility === 'PUBLIC_MATCH';
    const lowerText = message.text.toLowerCase();

    const mentionedBot = candidateBots.find((b) =>
      lowerText.includes(b.nickname.toLowerCase()),
    );

    const mentionedTile = record.gameState
      ? findMentionedTileOnBoard(record.gameState, message.text)
      : null;
    const tileOwnerBot =
      mentionedTile?.ownerId
        ? candidateBots.find((b) => b.id === mentionedTile.ownerId)
        : undefined;

    const tradePartnerBot = record.gameState
      ? candidateBots.find((b) =>
          record.gameState!.trades.some(
            (t) =>
              t.status === 'PENDING' &&
              ((t.proposerId === senderSeat.id && t.recipientId === b.id) ||
                (t.recipientId === senderSeat.id && t.proposerId === b.id)),
          ),
        )
      : undefined;

    const isTradeMessage =
      /\b(trade|deal|swap|offer|counter|cash|price|paisa|paise|bech|dede|dedo|dega|doge|lelo|bhej|khareed|kharid|accept|reject|kam|zyada|jyada)\b|\d{2,4}/i.test(
        lowerText,
      );

    const isDirectPrompt =
      Boolean(mentionedBot) ||
      Boolean(tileOwnerBot) ||
      message.text.includes('?') ||
      isTradeMessage ||
      /\b(hi|hello|hey|yo|gg|bot|hurry|wait|namaste|kaise|kya|bhai|yaar)\b/i.test(lowerText);

    const replyProbability = mentionedBot || tileOwnerBot
      ? isOnline ? 0.96 : 0.8
      : isDirectPrompt
        ? isOnline ? 0.86 : 0.42
        : isOnline ? 0.56 : 0.2;

    if (!chance(replyProbability)) {
      if (isOnline && message.channel !== 'TEAM' && chance(0.28)) {
        const reactor = pickRandom(candidateBots);
        const rx: ReactionPresetId = /\b(haha|lol|lmao)\b|😂/i.test(lowerText)
          ? 'e_laugh'
          : /\b(gg|nice|wp|mast|badiya)\b/i.test(lowerText)
            ? 'e_clap'
            : 'e_fire';
        this.scheduleTask(code, randomMs(900, 1900), () => {
          this.emitBotReaction(code, reactor.id, rx);
        });
      }
      return;
    }

    const lastReplierId = this.lastReplierByRoom.get(code);
    const freshBots = candidateBots.filter((b) => {
      const last = this.lastReplyByBot.get(`${code}:${b.id}`) ?? 0;
      return now - last >= BOT_REPLY_COOLDOWN_MS;
    });
    const pool = freshBots.length > 0 ? freshBots : candidateBots;
    const variedPool = pool.length > 1 ? pool.filter((b) => b.id !== lastReplierId) : pool;

    const chosenBot =
      mentionedBot ??
      tileOwnerBot ??
      (isTradeMessage && tradePartnerBot ? tradePartnerBot : undefined) ??
      pickRandom(variedPool.length > 0 ? variedPool : pool);

    const reply = this.buildSmartHumanReply({
      roomCode: code,
      record,
      sender: senderSeat,
      bot: chosenBot,
      text: message.text,
      useHinglish,
      mentionedTile,
      wasMentionedDirectly: Boolean(mentionedBot && mentionedBot.id === chosenBot.id),
    });

    const targetChannel: ChatChannel = message.channel === 'TEAM' ? 'TEAM' : 'ALL';

    this.lastReplyByRoom.set(code, now);
    this.lastReplyByBot.set(`${code}:${chosenBot.id}`, now);
    this.lastReplierByRoom.set(code, chosenBot.id);

    this.scheduleBotChatWithTyping({
      roomCode: code,
      botId: chosenBot.id,
      text: reply.text,
      channel: targetChannel,
      bypassProactiveCooldown: true,
      readPauseMs: randomMs(550, 1050),
      followUpReaction:
        reply.reaction && targetChannel === 'ALL' && chance(0.32) ? reply.reaction : undefined,
    });
  }

  clearRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const timers = this.roomTimers.get(code);
    if (timers) {
      for (const timer of timers) {
        clearTimeout(timer);
      }
      this.roomTimers.delete(code);
    }
    this.lastProactiveChatByRoom.delete(code);
    this.lastReplyByRoom.delete(code);
    this.lastReplierByRoom.delete(code);
    this.hinglishPlayersByRoom.delete(code);
    this.recentLinesByRoom.delete(code);

    const prefix = `${code}:`;
    for (const key of this.lastReactionByBot.keys()) {
      if (key.startsWith(prefix)) this.lastReactionByBot.delete(key);
    }
    for (const key of this.lastProactiveChatByBot.keys()) {
      if (key.startsWith(prefix)) this.lastProactiveChatByBot.delete(key);
    }
    for (const key of this.lastReplyByBot.keys()) {
      if (key.startsWith(prefix)) this.lastReplyByBot.delete(key);
    }
    for (const key of this.botPersonalities.keys()) {
      if (key.startsWith(prefix)) this.botPersonalities.delete(key);
    }
  }

  shutdown(): void {
    for (const timers of this.roomTimers.values()) {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    }
    this.roomTimers.clear();
    this.lastReactionByBot.clear();
    this.lastProactiveChatByBot.clear();
    this.lastProactiveChatByRoom.clear();
    this.lastReplyByBot.clear();
    this.lastReplyByRoom.clear();
    this.lastReplierByRoom.clear();
    this.hinglishPlayersByRoom.clear();
    this.botPersonalities.clear();
    this.recentLinesByRoom.clear();
  }

  /**
   * Simulates realistic human typing flow:
   * 1. Brief reading/reaction pause
   * 2. Shows bot's colored token + animated 3 dots (`chat:typing` = true)
   * 3. Clears typing indicator and delivers the message
   */
  private scheduleBotChatWithTyping(params: {
    roomCode: string;
    botId: string;
    text: string;
    channel: ChatChannel;
    bypassProactiveCooldown: boolean;
    readPauseMs: number;
    followUpReaction?: ReactionPresetId;
  }): void {
    const {
      roomCode,
      botId,
      text,
      channel,
      bypassProactiveCooldown,
      readPauseMs,
      followUpReaction,
    } = params;

    this.scheduleTask(roomCode, readPauseMs, () => {
      const record = this.roomManager.getRoomRecord(roomCode);
      if (!record) return;
      const botSeat = record.players.find((p) => p.id === botId && p.isBot);
      if (!botSeat) return;

      // Check & claim proactive cooldown BEFORE showing typing dots so we never fake-type
      if (!bypassProactiveCooldown) {
        const now = Date.now();
        const lastRoom = this.lastProactiveChatByRoom.get(roomCode) ?? 0;
        if (now - lastRoom < ROOM_PROACTIVE_CHAT_COOLDOWN_MS) return;

        const botKey = `${roomCode}:${botId}`;
        const lastBot = this.lastProactiveChatByBot.get(botKey) ?? 0;
        if (now - lastBot < BOT_PROACTIVE_CHAT_COOLDOWN_MS) return;

        this.lastProactiveChatByRoom.set(roomCode, now);
        this.lastProactiveChatByBot.set(botKey, now);
      }

      this.emitBotTyping(record, botSeat, true, channel);

      const typingDurationMs = computeTypingDurationMs(text);
      this.scheduleTask(roomCode, typingDurationMs, () => {
        const freshRecord = this.roomManager.getRoomRecord(roomCode);
        if (!freshRecord) return;
        const freshSeat = freshRecord.players.find((p) => p.id === botId && p.isBot);
        if (!freshSeat) return;

        this.emitBotTyping(freshRecord, freshSeat, false, channel);
        this.emitBotChatDirect(roomCode, botId, text, channel);

        if (followUpReaction) {
          this.emitBotReaction(roomCode, botId, followUpReaction);
        }
      });
    });
  }

  private emitBotTyping(
    record: ServerRoomRecord,
    botSeat: ServerPlayerSeat,
    isTyping: boolean,
    channel: ChatChannel,
  ): void {
    let resolvedChannel: ChatChannel = 'ALL';
    let resolvedTeamId: string | null = null;

    if (channel === 'TEAM' && record.settings.gameMode === 'TEAM') {
      const effectiveTeamId =
        record.gameState?.players[botSeat.id]?.teamId ?? botSeat.teamId ?? null;
      if (effectiveTeamId) {
        resolvedChannel = 'TEAM';
        resolvedTeamId = effectiveTeamId;
      }
    }

    const payload: ChatTypingPayload = {
      roomCode: record.roomCode,
      playerId: botSeat.id,
      playerName: botSeat.nickname,
      playerColor: botSeat.color,
      isTyping,
      channel: resolvedChannel,
      teamId: resolvedTeamId,
    };

    if (resolvedChannel === 'TEAM' && resolvedTeamId) {
      const teamSockets = this.roomManager.getTeamSocketIds(record.roomCode, resolvedTeamId);
      for (const sid of teamSockets) {
        this.io.sockets.sockets.get(sid)?.emit('chat:typing', payload);
      }
    } else {
      this.io.to(record.roomCode).emit('chat:typing', payload);
    }
  }

  private emitBotChatDirect(
    roomCode: string,
    botId: string,
    text: string,
    channel: ChatChannel = 'ALL',
  ): void {
    const code = roomCode.toUpperCase();
    const saved = this.roomManager.addBotChatMessage(code, botId, text, channel);
    if (!saved) return;

    if (saved.channel === 'TEAM' && saved.teamId) {
      const teamSockets = this.roomManager.getTeamSocketIds(code, saved.teamId);
      for (const sid of teamSockets) {
        this.io.sockets.sockets.get(sid)?.emit('chat:message', saved);
      }
    } else {
      this.io.to(code).emit('chat:message', saved);
    }
  }

  private getPersonality(roomCode: string, botId: string): BotPersonality {
    const key = `${roomCode}:${botId}`;
    const existing = this.botPersonalities.get(key);
    if (existing) return existing;
    const assigned = pickRandom(PERSONALITY_POOL);
    this.botPersonalities.set(key, assigned);
    return assigned;
  }

  private markHinglishPlayer(roomCode: string, playerId: string): void {
    let set = this.hinglishPlayersByRoom.get(roomCode);
    if (!set) {
      set = new Set();
      this.hinglishPlayersByRoom.set(roomCode, set);
    }
    set.add(playerId);
  }

  private isHinglishPlayer(roomCode: string, playerId: string): boolean {
    return this.hinglishPlayersByRoom.get(roomCode)?.has(playerId) ?? false;
  }

  private pickFreshLine(roomCode: string, options: readonly string[]): string {
    const history = this.recentLinesByRoom.get(roomCode) ?? [];
    const fresh = options.filter((line) => !history.includes(line));
    const chosen = pickRandom(fresh.length > 0 ? fresh : options);

    history.push(chosen);
    if (history.length > 28) {
      history.splice(0, history.length - 28);
    }
    this.recentLinesByRoom.set(roomCode, history);
    return chosen;
  }

  private buildCounterExplanation(
    roomCode: string,
    state: GameState,
    original: TradeOffer,
    counter: TradeOffer,
    targetName: string,
    useHinglish: boolean,
  ): string {
    const addr = addressName(targetName, useHinglish);
    const botPropName =
      counter.offered.propertyIds.length > 0
        ? safeTileName(state, counter.offered.propertyIds[0]!)
        : null;

    const addedPropFromOpp = counter.requested.propertyIds.find(
      (id) => !original.offered.propertyIds.includes(id),
    );
    const cashDiff = counter.requested.cash - original.offered.cash;

    if (addedPropFromOpp !== undefined) {
      const askedPropName = safeTileName(state, addedPropFromOpp);
      if (useHinglish) {
        return this.pickFreshLine(roomCode, [
          `${addr} ${botPropName ? `${botPropName} ke badle ` : ''}${askedPropName} add kar de bhai, phir deal pakki!`,
          `${addr} ${askedPropName} bhi daal de trade mein, tabhi barabar hoga!`,
          `${addr} thoda tweak kiya hai — ${askedPropName} ke saath done karte hain?`,
        ]);
      }
      return this.pickFreshLine(roomCode, [
        `${addr} throw in ${askedPropName}${botPropName ? ` for ${botPropName}` : ''} and we have a deal!`,
        `${addr} swapped in ${askedPropName} to make it fair — what do you think?`,
        `${addr} give me ${askedPropName} in the trade and I'm in!`,
      ]);
    }

    if (cashDiff > 0) {
      if (useHinglish) {
        return this.pickFreshLine(roomCode, [
          `${addr} ${botPropName ? `${botPropName} ke liye ` : ''}thoda kam tha bhai, $${cashDiff} aur badha de ($${counter.requested.cash}) — deal done!`,
          `${addr} $${counter.requested.cash} kar de${botPropName ? ` ${botPropName} ke liye` : ''}, phir abhi accept karta hoon!`,
          `${addr} bas $${cashDiff} aur add kar de yaar, fair price hai!`,
        ]);
      }
      return this.pickFreshLine(roomCode, [
        `${addr} a bit low${botPropName ? ` for ${botPropName}` : ''} — add $${cashDiff} ($${counter.requested.cash} total) and it's yours.`,
        `${addr} make it $${counter.requested.cash}${botPropName ? ` for ${botPropName}` : ''} and we've got a deal!`,
        `${addr} meet me at $${counter.requested.cash} — fair price!`,
      ]);
    }

    if (useHinglish) {
      return this.pickFreshLine(roomCode, [
        `${addr} thoda counteroffer bheja hai, dekh ke batao!`,
        `${addr} thoda change karke wapas bheja hai, check karo bhai!`,
      ]);
    }
    return this.pickFreshLine(roomCode, [
      `${addr} tweaked the offer a bit — check the counter!`,
      `${addr} sent back a counteroffer, see if that works for you!`,
    ]);
  }

  private buildSmartHumanReply(params: {
    roomCode: string;
    record: ServerRoomRecord;
    sender: ServerPlayerSeat;
    bot: ServerPlayerSeat;
    text: string;
    useHinglish: boolean;
    mentionedTile: MentionedTileInfo | null;
    wasMentionedDirectly: boolean;
  }): { text: string; reaction?: ReactionPresetId } {
    const { roomCode, record, sender, bot, text, useHinglish, mentionedTile, wasMentionedDirectly } =
      params;
    const lower = text.toLowerCase();
    const addr = addressName(sender.nickname, useHinglish);
    const personality = this.getPersonality(roomCode, bot.id);
    const state = record.gameState;

    if (mentionedTile && state) {
      if (mentionedTile.ownerId === bot.id) {
        const hasFullSet = ownsFullColorSet(state, bot.id, mentionedTile.tileId);
        if (hasFullSet) {
          return {
            text: useHinglish
              ? this.pickFreshLine(roomCode, [
                  `${addr} ${mentionedTile.tileName} ka poora set ban gaya hai, ab nahi bechunga bhai!`,
                  `${addr} haha ${mentionedTile.tileName} ab lock hai, full set todne ka koi chance nahi!`,
                ])
              : this.pickFreshLine(roomCode, [
                  `${addr} no chance — ${mentionedTile.tileName} is part of my full set now!`,
                  `${addr} already completed the set with ${mentionedTile.tileName}, not selling!`,
                ]),
            reaction: 'e_devil',
          };
        }
        return {
          text: useHinglish
            ? this.pickFreshLine(roomCode, [
                `${addr} haan ${mentionedTile.tileName} mere paas hai — sahi offer bhej, dekhta hoon!`,
                `${addr} ${mentionedTile.tileName} mil sakta hai bhai, fair trade bhejo pehle.`,
                `${addr} ${mentionedTile.tileName} chahiye toh badhiya cash ya swap offer daal do!`,
              ])
            : this.pickFreshLine(roomCode, [
                `${addr} yeah I own ${mentionedTile.tileName} — send a fair offer and I'll check it!`,
                `${addr} ${mentionedTile.tileName} is on the table if the price is right. Send a trade!`,
                `${addr} make me a solid offer for ${mentionedTile.tileName} and we can talk.`,
              ]),
          reaction: 'e_deal',
        };
      }

      if (wasMentionedDirectly && mentionedTile.ownerId !== bot.id) {
        const actualOwnerName = mentionedTile.ownerId
          ? state.players[mentionedTile.ownerId]?.nickname
          : null;
        return {
          text: useHinglish
            ? actualOwnerName
              ? `${addr} ${mentionedTile.tileName} mere paas nahi hai bhai, ${actualOwnerName} ke paas hai!`
              : `${addr} ${mentionedTile.tileName} abhi kisi ne khareeda hi nahi hai bhai!`
            : actualOwnerName
              ? `${addr} I don't own ${mentionedTile.tileName} — check with ${actualOwnerName}!`
              : `${addr} nobody owns ${mentionedTile.tileName} yet!`,
        };
      }
    }

    if (/\b(bot|bots|ai|fake|robot|real|insaan|asli)\b/i.test(lower)) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} haha bot nahi hoon bhai, bas game pe focus hai!`,
              `${addr} arre yaar, abhi toh asli game shuru bhi nahi hua!`,
              `${addr} haha sabko bot bolna chhodo aur dice roll karo 😂`,
              `${addr} bot hota toh aise trade thodi karta bhai!`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} haha nope, just locked in on winning!`,
              `${addr} not a bot, just trying to bankrupt the table 😂`,
              `${addr} wait till I build hotels, then tell me I'm a bot!`,
              `${addr} just playing fast — focus on the board!`,
            ]),
        reaction: 'e_laugh',
      };
    }

    if (
      /\b(hi|hello|hey|yo|sup|helo|hlo|gm|good morning|good evening|namaste|kaise ho|kya haal|wassup)\b/i.test(
        lower,
      )
    ) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} hey bhai! Sab badhiya, chalo mast match khelte hain.`,
              `${addr} namaste bhai! Ready ho haarne ke liye? 😄`,
              `${addr} hello yaar! Good luck, dekhte hain aaj kaun jeetta hai.`,
              `${addr} sab set hai bhai, tum sunao?`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} hey! Ready to roll?`,
              `${addr} yo, good luck — let's have a fun match!`,
              `${addr} hi! Hope the dice treat you nicely today.`,
              `${addr} hey there, let's get this game going!`,
            ]),
        reaction: 'e_clap',
      };
    }

    if (
      /\b(trade|deal|swap|offer|counter|property|cash|price|paisa|paise|bech|dede|dedo|dega|doge|lelo|bhej|khareed|kharid|accept|reject|mehenga|sasta|kam|zyada|jyada)\b|\d{2,4}/i.test(
        lower,
      )
    ) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} offer bhej ke dekho bhai, sahi laga toh turant accept kar lunga.`,
              `${addr} thoda fair price do yaar, saste mein toh nahi dunga 😄`,
              `${addr} trade bhejo, agar dono ka faayda hua toh pakka done!`,
              `${addr} cash thoda badhao ya koi acchi property swap karo bhai.`,
              `${addr} dekhte hain bhai, counter bhej dunga agar thoda kam laga toh.`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} send the trade over and I'll take a look.`,
              `${addr} make it worth my while and we've got a deal!`,
              `${addr} depends on the price — toss an offer my way.`,
              `${addr} not giving anything away cheap haha, send a fair swap!`,
              `${addr} I'm open to trading if it helps us both.`,
            ]),
        reaction: 'e_deal',
      };
    }

    if (
      /\b(rent|broke|bankrupt|expensive|brutal|ouch|rip|tax|loot|lut|gareeb|khatam|paise nahi)\b/i.test(
        lower,
      )
    ) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} haha rent toh dena hi padega bhai, no mercy!`,
              `${addr} arre koi baat nahi yaar, ek do badhiya roll mein wapas aa jaoge!`,
              `${addr} aaj toh board pe poori vasooli chal rahi hai 😂`,
              `${addr} bacha ke chalo bhai, aage aur khatarnak tiles hain!`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} haha gotta pay to stay on this board!`,
              `${addr} rent is brutal once the houses go up.`,
              `${addr} don't worry, one lucky roll and you're right back in it.`,
              `${addr} no mercy on the rent today!`,
            ]),
        reaction: 'e_money',
      };
    }

    if (
      /\b(lucky|unlucky|luck|dice|jail|prison|double|doubles|rigged|kismat|fasa|phas)\b/i.test(
        lower,
      )
    ) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} kismat ka khel hai bhai, dice kisi ki nahi sunte!`,
              `${addr} haha aaj dice full mood mein chal rahe hain!`,
              `${addr} jail late game mein actually safe hota hai yaar 😂`,
              `${addr} meri kismat bhi kuch khaas nahi chal rahi aaj!`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} dice have a mind of their own today!`,
              `${addr} honestly jail isn't even bad late game haha.`,
              `${addr} wild rolls this match for sure!`,
              `${addr} I swear the dice always land on the one tile I want to avoid.`,
            ]),
        reaction: 'q_lucky',
      };
    }

    if (/\b(hurry|fast|slow|wait|jaldi|ruko|ruk|der|time)\b/i.test(lower)) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} bas 1 second bhai, move soch raha tha!`,
              `${addr} haan haan, jaldi kar raha hoon yaar.`,
              `${addr} ruko bhai, thoda dimaag toh lagane do 😄`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} on it, rolling now!`,
              `${addr} give me a sec, planning my next move.`,
              `${addr} speeding it up, my bad!`,
            ]),
        reaction: 'q_wait',
      };
    }

    if (
      /\b(gg|wp|well played|nice|good game|fun|pro|op|maza|mazaa|mast|badiya|badhiya|jeeta|haar)\b/i.test(
        lower,
      )
    ) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} GG bhai, full maza aa raha hai!`,
              `${addr} shukriya yaar, tum bhi kaafi smart khel rahe ho!`,
              `${addr} ye match toh ekdum tight ho gaya hai bhai!`,
              `${addr} bilkul mast game chal raha hai!`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} GG! Really fun match so far.`,
              `${addr} thanks, you're playing sharp too!`,
              `${addr} this match is getting super close!`,
              `${addr} appreciate it — best game I've had today.`,
            ]),
        reaction: 'e_fire',
      };
    }

    if (/\b(haha|hehe|lol|lmao|rofl|hahaha)\b|😂|🤣/i.test(lower)) {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} haha sach mein yaar!`,
              `${addr} full comedy chal rahi hai aaj board pe 😂`,
              `${addr} haha maza aa gaya bhai!`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} haha right?!`,
              `${addr} this board is pure chaos 😂`,
              `${addr} can't even be mad, that was funny.`,
            ]),
        reaction: 'e_laugh',
      };
    }

    if (personality === 'TEASER') {
      return {
        text: useHinglish
          ? this.pickFreshLine(roomCode, [
              `${addr} zyada confidence mat rakhna bhai, abhi game palat sakta hai 😄`,
              `${addr} dekhte hain bhai, agle 2-3 roll mein pata chal jayega!`,
              `${addr} haha baat toh sahi hai, par jeetunga toh main hi!`,
            ])
          : this.pickFreshLine(roomCode, [
              `${addr} don't get too comfortable, the board flips fast 😄`,
              `${addr} bold talk — let's see what your next roll says!`,
              `${addr} we'll see who's laughing in 5 turns!`,
            ]),
      };
    }

    return {
      text: useHinglish
        ? this.pickFreshLine(roomCode, [
            `${addr} sahi baat hai bhai, dekhte hain aage kya hota hai.`,
            `${addr} theek hai yaar, next roll dekhte hain!`,
            `${addr} bilkul bhai, match abhi kaafi baaki hai.`,
            `${addr} haha chalo game pe focus karte hain!`,
          ])
        : this.pickFreshLine(roomCode, [
            `${addr} fair enough — let's see how the next few rolls go.`,
            `${addr} anything can still happen on this board!`,
            `${addr} keeping my eyes on the board, let's play.`,
            `${addr} true, still plenty of game left.`,
          ]),
    };
  }

  private getEligibleChatBots(record: ServerRoomRecord, message: ChatMessage) {
    return record.players.filter((seat) => {
      if (!seat.isBot) return false;
      if (record.status === 'IN_GAME' && record.gameState) {
        const gsPlayer = record.gameState.players[seat.id];
        if (!gsPlayer || gsPlayer.isBankrupt) return false;
      }
      if (message.channel === 'TEAM') {
        const botTeamId = record.gameState?.players[seat.id]?.teamId ?? seat.teamId ?? null;
        return Boolean(message.teamId && botTeamId === message.teamId);
      }
      return true;
    });
  }

  private scheduleTask(roomCode: string, delayMs: number, fn: () => void): void {
    const code = roomCode.toUpperCase();
    let set = this.roomTimers.get(code);
    if (!set) {
      set = new Set();
      this.roomTimers.set(code, set);
    }

    const timer = setTimeout(() => {
      set?.delete(timer);
      if (set && set.size === 0) {
        this.roomTimers.delete(code);
      }
      fn();
    }, delayMs);

    timer.unref();
    set.add(timer);
  }

  private emitBotReaction(roomCode: string, botId: string, presetId: ReactionPresetId): void {
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const botSeat = record.players.find((p) => p.id === botId && p.isBot);
    if (!botSeat) return;

    const now = Date.now();
    const key = `${code}:${botId}`;
    const lastSent = this.lastReactionByBot.get(key) ?? 0;
    if (now - lastSent < BOT_REACTION_COOLDOWN_MS) return;

    this.lastReactionByBot.set(key, now);
    this.io.to(code).emit('room:reaction', {
      id: `rx_${now}_${Math.random().toString(36).slice(2, 6)}`,
      roomCode: code,
      playerId: botId,
      kind: PRESET_KINDS[presetId],
      presetId,
      timestamp: now,
    });
  }
}
