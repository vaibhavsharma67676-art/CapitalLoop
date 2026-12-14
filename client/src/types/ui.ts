import type { TradeOffer } from '@capitalloop/shared';

export type ToastKind = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
}

export interface TradeAlertBannerState {
  id: string;
  trade: TradeOffer;
  status: 'PROPOSED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'COUNTERED';
}

export interface VacationRewardNotice {
  id: string;
  playerId: string;
  playerName: string;
  amount: number;
}

export type MobileDrawerTab = 'board' | 'players' | 'chat' | 'log';

export type ActiveModalState =
  | { kind: 'NONE' }
  | { kind: 'DEED'; tileId: number }
  | { kind: 'BUILD_ASSETS' }
  | { kind: 'TRADE_CREATE'; targetPlayerId?: string }
  | { kind: 'TRADE_VIEW'; tradeId: string }
  | { kind: 'MORTGAGE' }
  | { kind: 'BANK_LOAN' }
  | { kind: 'SETTINGS_VIEW' }
  | { kind: 'THEME' }
  | { kind: 'BANKRUPTCY_CONFIRM' };
