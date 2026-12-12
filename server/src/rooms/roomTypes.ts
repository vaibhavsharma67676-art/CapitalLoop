import type {
  BotDifficulty,
  ChatMessage,
  GameSettings,
  GameState,
  KickVoteState,
  RoomStatus,
  RoomVisibility,
} from '@capitalloop/shared';

export interface ServerPlayerSeat {
  id: string;
  nickname: string;
  color: string;
  /** Player-selected emoji used as the board token. */
  tokenEmoji: string;
  /** Linked player-account id (null for guests & bots). Stats update on match end. */
  userId: string | null;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  joinedAt: number;
  lastSeenAt: number;
  /** SHA-256 hash of the player's secret session token (empty for bots) */
  tokenHash: string;
  /** Current live Socket.IO connection ID (null while disconnected or for bots) */
  socketId: string | null;
  /** Client IP captured on create/join for kick enforcement */
  clientIp: string;
  /** True for AI-controlled seats */
  isBot?: boolean;
  /** AI difficulty level when isBot is true */
  botDifficulty?: BotDifficulty | null;
  /** Section 17: team assignment when room settings.gameMode === 'TEAM'. */
  teamId?: string | null;
}

export interface ServerRoomRecord {
  roomCode: string;
  status: RoomStatus;
  /** Private rooms are strictly invite-only and never exposed to matchmaking */
  visibility?: RoomVisibility;
  isLocked: boolean;
  hostId: string;
  settings: GameSettings;
  players: ServerPlayerSeat[];
  kickedIps: string[];
  chat: ChatMessage[];
  gameState: GameState | null;
  /** Active in-game / online vote-to-kick ballot, if any */
  activeKickVote?: KickVoteState | null;
  /** Cooldown timestamps (ms) keyed by `target:<id>` and `initiator:<id>` */
  kickVoteCooldowns?: Record<string, number>;
  /** Authoritative deadline for Quick Match pre-game settings confirmation stage */
  setupDeadlineAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export type PersistedRoomRecord = ServerRoomRecord;
