import type { GameSettings } from '../types/settings';
import { MAX_PLAYERS_HARD_LIMIT, MIN_PLAYERS } from './limits';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  mapId: 'classic-metro',
  maxPlayers: 6,
  startingCash: 1500,
  passStartBonus: 200,
  vacationBaseReward: 200,
  turnTimerSeconds: 180,
  incomeTaxMode: 'CHOICE_FLAT_OR_PERCENT',
  auctionDeclinedProperties: true,
  doubleRentOnColorSet: true,
  vacationPotEnabled: false,
  evenBuilding: false,
  limitedSupply: false,
  tradingEnabled: true,
  mortgageEnabled: true,
  mortgageInterestPercent: 10,
  doublesExtraTurn: true,
  threeDoublesToJail: true,
  bankruptcyTransferMode: 'CREDITOR',
  gameSpeed: 'NORMAL',
  doubleGoOnExactLand: false,
  collectRentInJail: true,
  // CapitalLoop master update — Section 17: default individual mode.
  gameMode: 'INDIVIDUAL',
  // CapitalLoop master update — Section 15: auto-remove after 2 missed turns.
  autoRemoveMissedTurns: 2,
};

export const SETTINGS_BOUNDS = {
  maxPlayers: { min: MIN_PLAYERS, max: MAX_PLAYERS_HARD_LIMIT },
  startingCash: { min: 500, max: 10000, step: 50 },
  passStartBonus: { min: 0, max: 1000, step: 25 },
  vacationBaseReward: { min: 0, max: 1000, step: 25 },
  turnTimerOptions: [0, 30, 45, 60, 90, 120, 180, 240] as const,
  mortgageInterestOptions: [0, 10, 20] as const,
  autoRemoveMissedTurnsOptions: [0, 1, 2, 3] as const,
} as const;

/**
 * Section 17 — Team palette. Distinct from individual player colors so team
 * identity is always immediately recognizable on the board.
 */
export const TEAM_COLOR_PRESETS: readonly { id: string; name: string; color: string }[] = [
  { id: 'team-a', name: 'Crimson', color: '#dc2626' },
  { id: 'team-b', name: 'Teal', color: '#0d9488' },
  { id: 'team-c', name: 'Amber', color: '#d97706' },
  { id: 'team-d', name: 'Indigo', color: '#4f46e5' },
] as const;

export const MAX_TEAMS = 4;
