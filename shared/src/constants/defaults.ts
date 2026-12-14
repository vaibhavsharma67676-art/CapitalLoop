import type { CreditRating, LoanTier, PlayerLoanState } from '../types/game';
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
  bankruptcyTransferMode: 'BANK',
  gameSpeed: 'NORMAL',
  doubleGoOnExactLand: false,
  collectRentInJail: true,
  bankLoansEnabled: false,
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

export const BANK_LOAN_CONFIG = {
  maxLoansPerMatch: 3,
  minAmount: 100,
  amountStep: 50,
  earlyPayoffMaxTurns: 2,
  expressDurationTurns: 3,
  standardEmiRatio: 0.35,
  maxAmountByCredit: {
    VIP: { STANDARD: 1000, EXPRESS: 700 },
    STANDARD: { STANDARD: 1000, EXPRESS: 600 },
    RISKY: { STANDARD: 600, EXPRESS: 400 },
  },
  interestByCredit: {
    VIP: { STANDARD: 10, EXPRESS: 25 },
    STANDARD: { STANDARD: 15, EXPRESS: 35 },
    RISKY: { STANDARD: 25, EXPRESS: 45 },
  },
  earlyInterestByCredit: {
    VIP: { STANDARD: 5, EXPRESS: 15 },
    STANDARD: { STANDARD: 8, EXPRESS: 20 },
    RISKY: { STANDARD: 15, EXPRESS: 30 },
  },
} as const;

export interface LoanTermsQuote {
  tier: LoanTier;
  creditRating: CreditRating;
  minAmount: number;
  maxAmount: number;
  interestPercent: number;
  earlyPayoffInterestPercent: number;
  totalOwed: number;
  earlyPayoffTotal: number;
  emiPerStartPass: number;
  turnsRemaining: number | null;
}

export function getLoanTerms(
  tier: LoanTier,
  creditRating: CreditRating = 'STANDARD',
  principal = 200,
): LoanTermsQuote {
  const maxAmount = BANK_LOAN_CONFIG.maxAmountByCredit[creditRating][tier];
  const minAmount = BANK_LOAN_CONFIG.minAmount;
  const clampedPrincipal = Math.max(
    minAmount,
    Math.min(maxAmount, Math.round(principal / BANK_LOAN_CONFIG.amountStep) * BANK_LOAN_CONFIG.amountStep),
  );
  const interestPercent = BANK_LOAN_CONFIG.interestByCredit[creditRating][tier];
  const earlyPayoffInterestPercent = BANK_LOAN_CONFIG.earlyInterestByCredit[creditRating][tier];

  const totalOwed = Math.round(((clampedPrincipal * (100 + interestPercent)) / 100) / 10) * 10;
  const earlyPayoffTotal =
    Math.round(((clampedPrincipal * (100 + earlyPayoffInterestPercent)) / 100) / 10) * 10;
  const emiPerStartPass =
    tier === 'STANDARD'
      ? Math.max(50, Math.round((totalOwed * BANK_LOAN_CONFIG.standardEmiRatio) / 10) * 10)
      : 0;
  const turnsRemaining = tier === 'EXPRESS' ? BANK_LOAN_CONFIG.expressDurationTurns : null;

  return {
    tier,
    creditRating,
    minAmount,
    maxAmount,
    interestPercent,
    earlyPayoffInterestPercent,
    totalOwed,
    earlyPayoffTotal,
    emiPerStartPass,
    turnsRemaining,
  };
}

export interface LoanPayoffInfo {
  fullPayoffAmount: number;
  isEarlyDiscount: boolean;
  discountSaved: number;
}

export function getLoanPayoffInfo(loan: PlayerLoanState): LoanPayoffInfo {
  if (!loan.isDefaulted && loan.turnsElapsed <= BANK_LOAN_CONFIG.earlyPayoffMaxTurns) {
    const discountedTotal =
      Math.round(((loan.principal * (100 + loan.earlyPayoffInterestPercent)) / 100) / 10) * 10;
    const alreadyPaid = Math.max(0, loan.totalOwed - loan.remainingBalance);
    const fullPayoffAmount = Math.max(10, Math.min(loan.remainingBalance, discountedTotal - alreadyPaid));
    const discountSaved = Math.max(0, loan.remainingBalance - fullPayoffAmount);
    return {
      fullPayoffAmount,
      isEarlyDiscount: discountSaved > 0,
      discountSaved,
    };
  }

  return {
    fullPayoffAmount: loan.remainingBalance,
    isEarlyDiscount: false,
    discountSaved: 0,
  };
}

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
