import type { DrawnCardState } from './cards';
import type { BotDifficulty } from './room';
import type { GameSettings, TeamDefinition } from './settings';

export type GamePhase =
  | 'WAITING_FOR_ROLL'
  | 'AWAITING_BUY_DECISION'
  | 'AUCTION_ACTIVE'
  | 'TAX_DECISION'
  | 'CARD_REVEAL'
  | 'DEBT_RESOLUTION'
  | 'POST_ROLL_ACTIONS'
  | 'GAME_OVER';

export type CreditRating = 'VIP' | 'STANDARD' | 'RISKY';
export type LoanTier = 'STANDARD' | 'EXPRESS';

export interface PlayerLoanState {
  id: string;
  tier: LoanTier;
  principal: number;
  /** Total amount originally due (principal + flat interest). */
  totalOwed: number;
  /** Remaining balance left to clear. */
  remainingBalance: number;
  /** Flat interest rate applied on issuance (%). */
  interestPercent: number;
  /** Reduced flat interest rate when paid in full within 2 of the borrower's turns (%). */
  earlyPayoffInterestPercent: number;
  /** Borrower turns elapsed since issuance (for 2-turn Early Payoff Discount). */
  turnsElapsed: number;
  /** For STANDARD: auto-EMI deducted on each Start pass. For EXPRESS: 0. */
  emiPerStartPass: number;
  /** For EXPRESS: borrower turns remaining before mandatory settlement. Null for STANDARD. */
  turnsRemaining: number | null;
  /** Property tileId pledged as collateral (STANDARD tier only). */
  collateralTileId: number | null;
  /** True when a Standard loan missed an EMI and is open for Hostile Buyout / Foreclosure. */
  isDefaulted: boolean;
  /** Grace turns left after default before Bank Foreclosure Auction triggers. */
  defaultGraceTurnsLeft: number | null;
}

export interface PropertyState {
  tileId: number;
  ownerId: string | null;
  /** 0..4 = houses, 5 = hotel */
  houses: number;
  mortgaged: boolean;
}

export interface PlayerStats {
  rentCollected: number;
  rentPaid: number;
  propertiesBought: number;
  tradesCompleted: number;
  timesJailed: number;
}

export interface PlayerGameState {
  id: string;
  nickname: string;
  color: string;
  /** Player-selected emoji used as the board token (sanitized server-side). */
  tokenEmoji: string;
  position: number;
  cash: number;
  inJail: boolean;
  jailTurns: number;
  jailFreeCards: number;
  consecutiveDoubles: number;
  isBankrupt: boolean;
  bankruptOrder: number | null;
  isConnected: boolean;
  isBot?: boolean;
  botDifficulty?: BotDifficulty | null;
  stats: PlayerStats;
  /** Active Bank Loan (max 1 active at a time). */
  activeLoan?: PlayerLoanState | null;
  /** Bank Credit Rating controlling interest rates & max borrow limits. */
  creditRating?: CreditRating;
  /** Total loans issued to this player in this match (capped at 2). */
  loansTakenCount?: number;
  /** Count of loans repaid in full without defaulting. */
  loansRepaidOnTime?: number;
  /**
   * CapitalLoop master update — Section 15: consecutive missed turns.
   * Authoritative server-side counter. Reset to 0 the moment a player
   * successfully completes any turn action (roll, end turn, pay, etc.).
   * When this reaches `settings.autoRemoveMissedTurns` the player is
   * automatically removed from the active game.
   */
  consecutiveMissedTurns: number;
  /**
   * CapitalLoop master update — Section 15: true when a player was force
   * removed by the auto-missed-turn rule. Drives spectator-only behavior.
   */
  autoRemoved?: boolean;
  /** Section 17: team id when gameMode === 'TEAM', otherwise null. */
  teamId?: string | null;
}

export interface DiceRollResult {
  die1: number;
  die2: number;
  total: number;
  isDoubles: boolean;
}

export interface PendingDebt {
  debtorId: string;
  /** null means owed to the Bank (or Vacation pot) */
  creditorId: string | null;
  amount: number;
  reason: string;
  addToVacationPot: boolean;
  resumePhase: GamePhase;
  grantExtraTurnOnResolve: boolean;
}

export interface AuctionBidEntry {
  playerId: string;
  amount: number;
  timestamp: number;
}

export interface AuctionState {
  tileId: number;
  startedAt: number;
  endsAt: number;
  currentBid: number;
  highestBidderId: string | null;
  eligiblePlayerIds: string[];
  passedPlayerIds: string[];
  bidHistory: AuctionBidEntry[];
  resumePhase: GamePhase;
  grantExtraTurnOnResolve: boolean;
}

export interface TradeOfferItem {
  cash: number;
  propertyIds: number[];
  jailFreeCards: number;
}

export type TradeStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'COUNTERED';

export interface TradeOffer {
  id: string;
  proposerId: string;
  recipientId: string;
  offered: TradeOfferItem;
  requested: TradeOfferItem;
  status: TradeStatus;
  createdAt: number;
  parentTradeId: string | null;
}

export interface PendingTaxState {
  playerId: string;
  tileId: number;
  flatAmount: number;
  percentAmount: number;
  grantExtraTurnOnResolve: boolean;
}

export type GameLogType =
  | 'SYSTEM'
  | 'ROLL'
  | 'MOVE'
  | 'PURCHASE'
  | 'RENT'
  | 'BUILD'
  | 'MORTGAGE'
  | 'LOAN'
  | 'AUCTION'
  | 'TRADE'
  | 'CARD'
  | 'JAIL'
  | 'TAX'
  | 'BANKRUPTCY'
  | 'VICTORY';

export interface GameLogEntry {
  id: string;
  timestamp: number;
  type: GameLogType;
  message: string;
  actorId?: string;
  tileId?: number;
  amount?: number;
}

export interface DeckState {
  chanceOrder: string[];
  communityOrder: string[];
  chanceJailCardHolderId: string | null;
  communityJailCardHolderId: string | null;
}

export interface PlayerRanking {
  playerId: string;
  nickname: string;
  color: string;
  rank: number;
  netWorth: number;
  cash: number;
  isBankrupt: boolean;
  isBot?: boolean;
  propertiesOwned: number;
  /** Team ID in TEAM mode so the winning team roster can be highlighted together. */
  teamId?: string | null;
}

export interface GameState {
  roomCode: string;
  settings: GameSettings;
  phase: GamePhase;
  turnNumber: number;
  currentPlayerIndex: number;
  turnOrder: string[];
  players: Record<string, PlayerGameState>;
  properties: Record<number, PropertyState>;
  lastDiceRoll: DiceRollResult | null;
  hasRolledThisTurn: boolean;
  extraTurnPending: boolean;
  vacationPot: number;
  bankHousesRemaining: number;
  bankHotelsRemaining: number;
  pendingPurchaseTileId: number | null;
  pendingTax: PendingTaxState | null;
  pendingCard: DrawnCardState | null;
  pendingDebt: PendingDebt | null;
  activeAuction: AuctionState | null;
  trades: TradeOffer[];
  decks: DeckState;
  log: GameLogEntry[];
  winnerId: string | null;
  /** Winning team ID when gameMode === 'TEAM' (entire team wins together). */
  winnerTeamId?: string | null;
  rankings: PlayerRanking[];
  turnStartedAt: number;
  turnDeadlineAt: number | null;
  /** Extra-time request & grants applied to the current turn (reset when the turn passes). */
  turnTimeExtensions: { grantedBy: string[]; totalSeconds: number; requested?: boolean };
  startedAt: number;
  finishedAt: number | null;
  version: number;
  /**
   * CapitalLoop master update — Section 17: team roster when the room is in
   * TEAM mode. Empty array for INDIVIDUAL mode. Authoritative on the server
   * and synchronized through the existing `game:state` WebSocket event.
   */
  teams: TeamDefinition[];
}

export interface ClientGameState extends Omit<GameState, 'decks'> {
  serverNow?: number;
  deckCounts: {
    chanceRemaining: number;
    communityRemaining: number;
  };
}
