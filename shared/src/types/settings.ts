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

export interface TeamPreset {
  id: string;
  name: string;
  color: string;
}

export const TEAM_PRESETS: readonly TeamPreset[] = [
  { id: 'team-a', name: 'Team Alpha', color: '#EF4444' },
  { id: 'team-b', name: 'Team Bravo', color: '#3B82F6' },
  { id: 'team-c', name: 'Team Charlie', color: '#10B981' },
  { id: 'team-d', name: 'Team Delta', color: '#F59E0B' },
] as const;

export function getTeamPreset(teamId: string): TeamPreset {
  const found = TEAM_PRESETS.find((t) => t.id === teamId);
  if (found) return found;
  const label = teamId
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { id: teamId, name: label || 'Team', color: '#6366F1' };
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
  /** Optional Bank Loan & Credit System (default OFF in room settings). */
  bankLoansEnabled?: boolean;
  /** Section 17: optional team-based mode (default INDIVIDUAL). */
  gameMode: GameMode;
  /**
   * Section 15: auto-remove a player after N consecutive missed turns.
   * Default 2 per master spec. 0 disables the rule.
   */
  autoRemoveMissedTurns: number;
}

export type PartialGameSettings = Partial<GameSettings>;
