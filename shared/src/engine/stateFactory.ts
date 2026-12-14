import { CHANCE_CARDS } from '../cards/chanceCards';
import { COMMUNITY_CARDS } from '../cards/communityCards';
import {
  BANK_HOTEL_SUPPLY,
  BANK_HOUSE_SUPPLY,
  MAX_LOG_ENTRIES,
  START_TILE_ID,
} from '../constants/limits';
import { getBoardMap, normalizeMapId } from '../maps/mapRegistry';
import { reconcileBankSupply } from '../rules/buildingRules';
import { isPurchasableTile } from '../types/board';
import type {
  GameLogEntry,
  GameLogType,
  GameState,
  PlayerGameState,
  PropertyState,
} from '../types/game';
import type { BotDifficulty } from '../types/room';
import {
  getTeamPreset,
  TEAM_PRESETS,
  type GameSettings,
  type TeamDefinition,
} from '../types/settings';
import { createDefaultRng, type RngProvider, shuffleArray } from './rng';

export interface InitialPlayerSeed {
  id: string;
  nickname: string;
  color: string;
  tokenEmoji: string;
  isConnected: boolean;
  isBot?: boolean;
  botDifficulty?: BotDifficulty | null;
  /** Section 17: team id when gameMode === 'TEAM'. */
  teamId?: string | null;
}

export interface CreateGameStateInput {
  roomCode: string;
  settings: GameSettings;
  players: InitialPlayerSeed[];
  rng?: RngProvider;
}

export function appendLog(
  state: GameState,
  rng: RngProvider,
  type: GameLogType,
  message: string,
  extra?: { actorId?: string; tileId?: number; amount?: number },
): void {
  const entry: GameLogEntry = {
    id: rng.nextId('log'),
    timestamp: rng.now(),
    type,
    message,
    ...extra,
  };
  state.log.push(entry);
  if (state.log.length > MAX_LOG_ENTRIES) {
    state.log.splice(0, state.log.length - MAX_LOG_ENTRIES);
  }
}

export function computeTurnDeadline(settings: GameSettings, now: number): number | null {
  if (settings.turnTimerSeconds <= 0) {
    return null;
  }
  const effectiveSeconds =
    settings.gameSpeed === 'FAST'
      ? Math.max(15, Math.round(settings.turnTimerSeconds * 0.7))
      : settings.turnTimerSeconds;
  return now + effectiveSeconds * 1000;
}

/**
 * Resolves final team assignments & builds the authoritative TeamDefinition roster.
 * - Preserves host assignments in TEAM mode.
 * - Auto-balances any unassigned players into Team Alpha / Team Bravo.
 * - Guarantees at least 2 distinct teams whenever >= 2 players start in TEAM mode.
 */
function buildInitialTeams(
  seeds: InitialPlayerSeed[],
  gameMode: GameSettings['gameMode'],
): { teamByPlayerId: Record<string, string | null>; teams: TeamDefinition[] } {
  const teamByPlayerId: Record<string, string | null> = {};
  if (gameMode !== 'TEAM') {
    for (const s of seeds) teamByPlayerId[s.id] = null;
    return { teamByPlayerId, teams: [] };
  }

  const defaultTeamIds = [TEAM_PRESETS[0]!.id, TEAM_PRESETS[1]!.id];
  const counts = new Map<string, number>();

  for (const s of seeds) {
    if (s.teamId) {
      teamByPlayerId[s.id] = s.teamId;
      counts.set(s.teamId, (counts.get(s.teamId) ?? 0) + 1);
    } else {
      teamByPlayerId[s.id] = null;
    }
  }

  // Candidate pool for auto-assigning unassigned players
  const pool =
    counts.size >= 2
      ? Array.from(counts.keys())
      : Array.from(new Set([...counts.keys(), ...defaultTeamIds])).slice(0, 2);

  for (const s of seeds) {
    if (!teamByPlayerId[s.id]) {
      let bestTeam = pool[0]!;
      let bestCount = counts.get(bestTeam) ?? 0;
      for (const candidate of pool) {
        const c = counts.get(candidate) ?? 0;
        if (c < bestCount) {
          bestTeam = candidate;
          bestCount = c;
        }
      }
      teamByPlayerId[s.id] = bestTeam;
      counts.set(bestTeam, bestCount + 1);
    }
  }

  // Safeguard: never start a TEAM match with everyone on a single team
  const distinctTeams = new Set(Object.values(teamByPlayerId).filter(Boolean));
  if (distinctTeams.size < 2 && seeds.length >= 2) {
    seeds.forEach((s, idx) => {
      teamByPlayerId[s.id] = defaultTeamIds[idx % 2]!;
    });
  }

  const membersByTeam = new Map<string, string[]>();
  for (const s of seeds) {
    const tid = teamByPlayerId[s.id];
    if (!tid) continue;
    const list = membersByTeam.get(tid) ?? [];
    list.push(s.id);
    membersByTeam.set(tid, list);
  }

  const orderedTeamIds: string[] = [];
  for (const preset of TEAM_PRESETS) {
    if (membersByTeam.has(preset.id)) orderedTeamIds.push(preset.id);
  }
  for (const tid of membersByTeam.keys()) {
    if (!orderedTeamIds.includes(tid)) orderedTeamIds.push(tid);
  }

  const teams: TeamDefinition[] = orderedTeamIds.map((tid) => {
    const preset = getTeamPreset(tid);
    return {
      id: tid,
      name: preset.name,
      color: preset.color,
      memberIds: membersByTeam.get(tid) ?? [],
    };
  });

  return { teamByPlayerId, teams };
}

export function createInitialGameState(input: CreateGameStateInput): GameState {
  const rng = input.rng ?? createDefaultRng();
  const now = rng.now();
  const normalizedSettings: GameSettings = {
    ...input.settings,
    mapId: normalizeMapId(input.settings.mapId),
    vacationBaseReward: Math.max(0, Math.floor(input.settings.vacationBaseReward ?? 200)),
    bankLoansEnabled: Boolean(input.settings.bankLoansEnabled),
  };
  const map = getBoardMap(normalizedSettings.mapId);

  const { teamByPlayerId, teams } = buildInitialTeams(input.players, normalizedSettings.gameMode);

  const shuffledOrder = shuffleArray(
    input.players.map((p) => p.id),
    rng,
  );
  const startOffset = shuffledOrder.length > 1 ? rng.nextInt(0, shuffledOrder.length) : 0;
  const turnOrder =
    startOffset > 0
      ? [...shuffledOrder.slice(startOffset), ...shuffledOrder.slice(0, startOffset)]
      : shuffledOrder;

  const players: Record<string, PlayerGameState> = {};
  for (const seed of input.players) {
    players[seed.id] = {
      id: seed.id,
      nickname: seed.nickname,
      color: seed.color,
      tokenEmoji: seed.tokenEmoji,
      position: START_TILE_ID,
      cash: normalizedSettings.startingCash,
      inJail: false,
      jailTurns: 0,
      jailFreeCards: 0,
      consecutiveDoubles: 0,
      isBankrupt: false,
      bankruptOrder: null,
      isConnected: seed.isConnected,
      isBot: Boolean(seed.isBot),
      botDifficulty: seed.isBot ? (seed.botDifficulty ?? 'MEDIUM') : null,
      stats: {
        rentCollected: 0,
        rentPaid: 0,
        propertiesBought: 0,
        tradesCompleted: 0,
        timesJailed: 0,
      },
      activeLoan: null,
      creditRating: 'STANDARD',
      loansTakenCount: 0,
      loansRepaidOnTime: 0,
      consecutiveMissedTurns: 0,
      autoRemoved: false,
      teamId: teamByPlayerId[seed.id] ?? null,
    };
  }

  const properties: Record<number, PropertyState> = {};
  for (const tile of map.tiles) {
    if (isPurchasableTile(tile)) {
      properties[tile.id] = {
        tileId: tile.id,
        ownerId: null,
        houses: 0,
        mortgaged: false,
      };
    }
  }

  const chanceOrder = shuffleArray(
    CHANCE_CARDS.map((c) => c.id),
    rng,
  );
  const communityOrder = shuffleArray(
    COMMUNITY_CARDS.map((c) => c.id),
    rng,
  );

  const firstPlayerId = turnOrder[0];
  const firstPlayer = firstPlayerId ? players[firstPlayerId] : undefined;

  const initialVacationPot = normalizedSettings.vacationPotEnabled
    ? normalizedSettings.vacationBaseReward
    : 0;

  const state: GameState = {
    roomCode: input.roomCode,
    settings: normalizedSettings,
    phase: 'WAITING_FOR_ROLL',
    turnNumber: 1,
    currentPlayerIndex: 0,
    turnOrder,
    players,
    properties,
    lastDiceRoll: null,
    hasRolledThisTurn: false,
    extraTurnPending: false,
    vacationPot: initialVacationPot,
    bankHousesRemaining: BANK_HOUSE_SUPPLY,
    bankHotelsRemaining: BANK_HOTEL_SUPPLY,
    pendingPurchaseTileId: null,
    pendingTax: null,
    pendingCard: null,
    pendingDebt: null,
    activeAuction: null,
    trades: [],
    decks: {
      chanceOrder,
      communityOrder,
      chanceJailCardHolderId: null,
      communityJailCardHolderId: null,
    },
    log: [],
    winnerId: null,
    winnerTeamId: null,
    rankings: [],
    turnStartedAt: now,
    turnDeadlineAt: computeTurnDeadline(normalizedSettings, now),
    turnTimeExtensions: { grantedBy: [], totalSeconds: 0 },
    startedAt: now,
    finishedAt: null,
    version: 1,
    teams,
  };

  reconcileBankSupply(state);

  const teamSummary =
    teams.length > 0
      ? ` Team Mode: ${teams
          .map(
            (t) =>
              `${t.name} (${t.memberIds.map((id) => players[id]?.nickname ?? 'Player').join(', ')})`,
          )
          .join(' vs ')}.`
      : '';

  appendLog(
    state,
    rng,
    'SYSTEM',
    `Game started on ${map.name}.${teamSummary} ${firstPlayer?.nickname ?? 'Player 1'} rolls first.`,
    firstPlayer ? { actorId: firstPlayer.id } : undefined,
  );

  return state;
}
