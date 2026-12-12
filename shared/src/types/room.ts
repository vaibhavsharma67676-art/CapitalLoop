import type { MapId } from './board';
import type { ClientGameState } from './game';
import type { GameSettings, GameSpeed } from './settings';

export type RoomStatus = 'LOBBY' | 'MATCH_SETUP' | 'IN_GAME' | 'FINISHED';
export type RoomVisibility = 'PRIVATE' | 'PUBLIC_MATCH';
export type ChatChannel = 'ALL' | 'TEAM';

export const BOT_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'] as const;
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];

export interface LobbyPlayer {
  id: string;
  nickname: string;
  color: string;
  /** Player-selected emoji used as the board token (sanitized server-side). */
  tokenEmoji: string;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  joinedAt: number;
  isBot?: boolean;
  botDifficulty?: BotDifficulty | null;
  /** Section 17: team assignment when room settings.gameMode === 'TEAM'. */
  teamId?: string | null;
}

export interface ChatMessage {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
  /** 'TEAM' messages are filtered server-side and delivered only to teammates. */
  channel?: ChatChannel;
  teamId?: string | null;
}

export interface KickVoteState {
  id: string;
  targetPlayerId: string;
  targetNickname: string;
  initiatorPlayerId: string;
  initiatorNickname: string;
  eligibleVoterIds: string[];
  yesVoterIds: string[];
  noVoterIds: string[];
  requiredYesVotes: number;
  startedAt: number;
  expiresAt: number;
}

export interface PrivateRoomSnapshot {
  roomCode: string;
  status: RoomStatus;
  visibility?: RoomVisibility;
  isLocked: boolean;
  hostId: string;
  settings: GameSettings;
  players: LobbyPlayer[];
  chat: ChatMessage[];
  gameState: ClientGameState | null;
  activeKickVote?: KickVoteState | null;
  setupDeadlineAt?: number | null;
  serverNow: number;
  createdAt: number;
}

export interface RoomSessionCredentials {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  invitePath: string;
}

export interface MatchmakingPreferences {
  nickname: string;
  mapId: MapId;
  gameSpeed: GameSpeed;
  targetPlayers: number;
  preferredColor?: string;
  preferredTokenEmoji?: string;
}

export interface MatchmakingStatusPayload {
  status: 'IDLE' | 'SEARCHING' | 'MATCHED' | 'CANCELLED';
  queueSize: number;
  targetPlayers: number;
  waitedSeconds: number;
  mapId: MapId;
  gameSpeed: GameSpeed;
}
