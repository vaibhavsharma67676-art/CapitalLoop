import type { MapId } from './board';

export type IncomeTaxMode = 'FLAT_200' | 'PERCENT_10' | 'CHOICE_FLAT_OR_PERCENT';
export type BankruptcyTransferMode = 'CREDITOR' | 'BANK';
export type GameSpeed = 'NORMAL' | 'FAST';

/**
 * CapitalLoop — Master Update Section 17: Team-Based Multiplayer Game Mode.
 *
 * `INDIVIDUAL` is the legacy, default mode (every player for themselves).
 * `TEAM` is an opt-in mode where players form up to 4 teams; individual
 * player token identities and individual-mode game rules are preserved.
 */
export type GameMode = 'INDIVIDUAL' | 'TEAM';

export interface TeamDefinition {
  /** Stable team id (e.g. "team-a"). */
  id: string;
  /** Display name shown in lobby & game board. */
  name: string;
  /** Team accent color (hex). Distinct from individual player colors. */
  color: string;
  /** Player ids assigned to this team. */
  memberIds: string[];
}

export interface GameSettings {
  mapId: MapId;
  maxPlayers: number;
  startingCash: number;
  passStartBonus: number;
  vacationBaseReward: number;
  turnTimerSeconds: number;
  incomeTaxMode: IncomeTaxMode;
  auctionDeclinedProperties: boolean;
  doubleRentOnColorSet: boolean;
  vacationPotEnabled: boolean;
  evenBuilding: boolean;
  limitedSupply: boolean;
  tradingEnabled: boolean;
  mortgageEnabled: boolean;
  mortgageInterestPercent: number;
  doublesExtraTurn: boolean;
  threeDoublesToJail: boolean;
  bankruptcyTransferMode: BankruptcyTransferMode;
  gameSpeed: GameSpeed;
  doubleGoOnExactLand: boolean;
  collectRentInJail: boolean;
  /** Section 17: optional team-based mode (default INDIVIDUAL). */
  gameMode: GameMode;
  /**
   * Section 15: auto-remove a player after N consecutive missed turns.
   * Default 2 per master spec. 0 disables the rule.
   */
  autoRemoveMissedTurns: number;
}

export type PartialGameSettings = Partial<GameSettings>;
