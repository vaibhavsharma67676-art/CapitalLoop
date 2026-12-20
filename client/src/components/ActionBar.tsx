import {
  BANK_LOAN_CONFIG,
  getTileById,
  getTotalAvailableMortgagePayout,
  isPurchasableTile,
  JAIL_BAIL_AMOUNT,
  type ClientGameState,
  type GameAction,
} from '@capitalloop/shared';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CountryFlag } from '../assets/countryFlags';
import { BrandDiceIcon, CheckIcon, TileCategoryIcon, TradeArrowsIcon } from '../assets/icons';
import { ReactionTriggerButton } from './ReactionWidgets';

interface ActionBarProps {
  gameState: ClientGameState;
  myPlayerId: string;
  hideBannerHandledActions?: boolean;
  onAction: (action: GameAction) => Promise<boolean>;
  onOpenBuild: () => void;
  onOpenTrade: () => void;
  onOpenMortgage: () => void;
  onOpenBankLoan?: () => void;
}

export const ActionBar = memo(function ActionBar({
  gameState,
  myPlayerId,
  hideBannerHandledActions = false,
  onAction,
  onOpenBuild,
  onOpenTrade,
  onOpenMortgage,
  onOpenBankLoan,
}: ActionBarProps) {
  const [submitting, setSubmitting] = useState(false);

  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex] ?? '';
  const isMyTurn = currentPlayerId === myPlayerId;
  const me = gameState.players[myPlayerId];
  const currentPlayer = gameState.players[currentPlayerId];

  const { myPropertyCount, myStreetCount } = useMemo(() => {
    let total = 0;
    let streets = 0;
    for (const p of Object.values(gameState.properties)) {
      if (p.ownerId !== myPlayerId) continue;
      total += 1;
      const tile = getTileById(gameState.settings.mapId, p.tileId);
      if (tile.type === 'STREET') streets += 1;
    }
    return { myPropertyCount: total, myStreetCount: streets };
  }, [gameState.properties, gameState.settings.mapId, myPlayerId]);

  const hasDefaultedRivalLoan = useMemo(() => {
    if (!gameState.settings.bankLoansEnabled) return false;
    return gameState.turnOrder.some((id) => {
      if (id === myPlayerId) return false;
      const p = gameState.players[id];
      return Boolean(p && !p.isBankrupt && p.activeLoan?.isDefaulted && p.activeLoan.collateralTileId !== null);
    });
  }, [gameState.players, gameState.settings.bankLoansEnabled, gameState.turnOrder, myPlayerId]);

  const dispatch = async (action: GameAction) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onAction(action);
    } finally {
      setSubmitting(false);
    }
  };

  if (gameState.phase === 'GAME_OVER') {
    const winner = gameState.winnerId ? gameState.players[gameState.winnerId] : undefined;
    return (
      <div className="action-hub">
        <div className="center-action-deck">
          <span className="badge-pill" style={{ fontSize: '0.84rem', padding: '6px 14px' }}>
            Match Complete — Winner: {winner?.nickname ?? 'Champion'}
          </span>
          {me && <ReactionTriggerButton roomCode={gameState.roomCode} myPlayerId={myPlayerId} />}
        </div>
      </div>
    );
  }

  if (!me || me.isBankrupt) {
    return (
      <div className="action-hub">
        <div className="center-action-deck">
          <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
            Spectating match
          </span>
          {me && <ReactionTriggerButton roomCode={gameState.roomCode} myPlayerId={myPlayerId} />}
        </div>
      </div>
    );
  }

  const canBuildNow =
    isMyTurn &&
    myStreetCount > 0 &&
    (gameState.phase === 'WAITING_FOR_ROLL' || gameState.phase === 'POST_ROLL_ACTIONS');

  const canTradeNow =
    gameState.settings.tradingEnabled &&
    gameState.phase !== 'AUCTION_ACTIVE';

  const canMortgageNow =
    gameState.settings.mortgageEnabled &&
    myPropertyCount > 0 &&
    ((isMyTurn &&
      (gameState.phase === 'WAITING_FOR_ROLL' ||
        gameState.phase === 'AWAITING_BUY_DECISION' ||
        gameState.phase === 'POST_ROLL_ACTIONS')) ||
      (gameState.phase === 'DEBT_RESOLUTION' && gameState.pendingDebt?.debtorId === myPlayerId));

  const bankLoansEnabled = Boolean(gameState.settings.bankLoansEnabled);
  const canOpenBankNow =
    bankLoansEnabled &&
    Boolean(onOpenBankLoan) &&
    gameState.phase !== 'AUCTION_ACTIVE';
  const canBorrowEmergency =
    canOpenBankNow &&
    !me.activeLoan &&
    (me.loansTakenCount ?? 0) < BANK_LOAN_CONFIG.maxLoansPerMatch;

  // Separate Asset-Management Controls Row (Build, Trade, Mortgage, Bank, React)
  const renderUtilityRow = () => {
    const bankAlert = Boolean(me.activeLoan?.isDefaulted || hasDefaultedRivalLoan);

    return (
      <div className="action-hub-utilities" role="toolbar" aria-label="Asset actions">
        {canBuildNow && (
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onOpenBuild}
            title="Build houses or construct a hotel directly"
          >
            Build
          </button>
        )}
        {canTradeNow && (
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onOpenTrade}
            title="Propose a player-to-player trade"
          >
            <TradeArrowsIcon size={12} />
            Trade
          </button>
        )}
        {canMortgageNow && (
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onOpenMortgage}
            title="Mortgage or redeem owned properties"
          >
            Mortgage
          </button>
        )}
        {canOpenBankNow && (
          <button
            type="button"
            className={`btn btn-xs ${bankAlert ? 'btn-warning' : 'btn-secondary'}`}
            onClick={onOpenBankLoan}
            title={
              me.activeLoan
                ? `Active Loan: $${me.activeLoan.remainingBalance} due`
                : hasDefaultedRivalLoan
                  ? 'Hostile Loan Buyout available!'
                  : 'Borrow or repay Bank Loans'
            }
          >
            {me.activeLoan
              ? `Bank ($${me.activeLoan.remainingBalance})`
              : hasDefaultedRivalLoan
                ? 'Bank • Buyout!'
                : 'Bank'}
          </button>
        )}
        <ReactionTriggerButton roomCode={gameState.roomCode} myPlayerId={myPlayerId} />
      </div>
    );
  };

  let primaryContent: ReactNode = null;

  if (gameState.phase === 'CARD_REVEAL' && gameState.pendingCard) {
    if (hideBannerHandledActions) return null;
    const isMyCard = gameState.pendingCard.drawnByPlayerId === myPlayerId;
    const drawer = gameState.players[gameState.pendingCard.drawnByPlayerId];
    primaryContent = isMyCard ? (
      <button
        type="button"
        className="btn btn-primary"
        disabled={submitting}
        onClick={() => void dispatch({ type: 'ACKNOWLEDGE_CARD' })}
      >
        Resolve Card
      </button>
    ) : (
      <span className="action-wait-text">
        {drawer?.nickname ?? 'Player'} drew a card...
      </span>
    );
  } else if (gameState.phase === 'TAX_DECISION' && gameState.pendingTax) {
    const isMyTax = gameState.pendingTax.playerId === myPlayerId;
    if (isMyTax) {
      if (hideBannerHandledActions) return null;
      primaryContent = (
        <>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={submitting}
            onClick={() => void dispatch({ type: 'CHOOSE_TAX_OPTION', choice: 'FLAT' })}
          >
            Flat Tax (${gameState.pendingTax.flatAmount})
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={submitting}
            onClick={() => void dispatch({ type: 'CHOOSE_TAX_OPTION', choice: 'PERCENT' })}
          >
            10% Worth (${gameState.pendingTax.percentAmount})
          </button>
        </>
      );
    } else {
      const taxPayer = gameState.players[gameState.pendingTax.playerId];
      primaryContent = (
        <span className="action-wait-text">
          {taxPayer?.nickname ?? 'Player'} is choosing tax...
        </span>
      );
    }
  } else if (gameState.phase === 'DEBT_RESOLUTION' && gameState.pendingDebt) {
    const isDebtor = gameState.pendingDebt.debtorId === myPlayerId;
    const canPayNow = me.cash >= gameState.pendingDebt.amount;
    if (!isDebtor) {
      const debtor = gameState.players[gameState.pendingDebt.debtorId];
      primaryContent = (
        <span className="action-wait-text">
          Waiting for {debtor?.nickname ?? 'player'} to settle ${gameState.pendingDebt.amount}...
        </span>
      );
    } else {
      primaryContent = (
        <>
          <button
            type="button"
            className="btn btn-success btn-sm"
            disabled={!canPayNow || submitting}
            onClick={() => void dispatch({ type: 'PAY_DEBT' })}
          >
            Pay ${gameState.pendingDebt.amount}
          </button>
          {!canPayNow && canBorrowEmergency && (
            <button
              type="button"
              className="btn btn-warning btn-sm"
              disabled={submitting}
              onClick={onOpenBankLoan}
            >
              Bank Loan
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={submitting}
            onClick={() => void dispatch({ type: 'DECLARE_BANKRUPTCY' })}
          >
            Bankrupt
          </button>
        </>
      );
    }
  } else if (!isMyTurn) {
    primaryContent = (
      <span className="action-wait-text">
        {currentPlayer?.isBot
          ? `${currentPlayer.nickname} (AI) is thinking...`
          : `Waiting for ${currentPlayer?.nickname ?? 'player'}...`}
      </span>
    );
  } else if (gameState.phase === 'WAITING_FOR_ROLL') {
    primaryContent = (
      <>
        <button
          type="button"
          className="btn btn-primary btn-roll-dice"
          disabled={submitting}
          onClick={() => void dispatch({ type: 'ROLL_DICE' })}
        >
          <BrandDiceIcon size={20} />
          <span>{me.inJail ? 'Roll Doubles' : 'Roll Dice'}</span>
        </button>

        {me.inJail && (
          <>
            <button
              type="button"
              className="btn btn-warning btn-sm"
              disabled={submitting || me.cash < JAIL_BAIL_AMOUNT}
              onClick={() => void dispatch({ type: 'PAY_JAIL_BAIL' })}
            >
              Bail ${JAIL_BAIL_AMOUNT}
            </button>
            {me.jailFreeCards > 0 && (
              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={submitting}
                onClick={() => void dispatch({ type: 'USE_JAIL_CARD' })}
              >
                Free Card ({me.jailFreeCards})
              </button>
            )}
          </>
        )}
      </>
    );
  } else if (gameState.phase === 'AWAITING_BUY_DECISION' && gameState.pendingPurchaseTileId !== null) {
    const tile = getTileById(gameState.settings.mapId, gameState.pendingPurchaseTileId);
    const price = isPurchasableTile(tile) ? tile.price : 0;
    const canAfford = me.cash >= price;
    const shortfall = Math.max(0, price - me.cash);
    const availableMortgage = getTotalAvailableMortgagePayout(gameState, myPlayerId);

    primaryContent = (
      <>
        <button
          type="button"
          className="btn btn-success"
          disabled={!canAfford || submitting}
          onClick={() => void dispatch({ type: 'BUY_PROPERTY' })}
          title={canAfford ? `Buy ${tile.name}` : `Need $${shortfall} more cash`}
        >
          {tile.brandKey ? (
            <BrandLogo
              brandKey={tile.brandKey}
              brandColor={tile.brandColor}
              badgeCode={tile.badgeCode}
              size={16}
            />
          ) : (tile.type === 'STREET' || tile.type === 'TRANSIT') && tile.countryCode ? (
            <CountryFlag code={tile.countryCode} countryName={tile.country} size={16} />
          ) : (
            <TileCategoryIcon kind={tile.iconKind} size={15} />
          )}
          <span>
            Buy {tile.shortLabel} (${price})
          </span>
        </button>

        {!canAfford && canMortgageNow && (
          <button
            type="button"
            className="btn btn-warning btn-sm"
            disabled={submitting}
            onClick={onOpenMortgage}
            title={
              availableMortgage > 0
                ? `Raise up to $${availableMortgage} by mortgaging`
                : 'Manage properties to raise cash'
            }
          >
            Raise +${shortfall}
          </button>
        )}

        {!canAfford && canBorrowEmergency && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={submitting}
            onClick={onOpenBankLoan}
          >
            Loan
          </button>
        )}

        <button
          type="button"
          className="btn btn-secondary"
          disabled={submitting}
          onClick={() => void dispatch({ type: 'DECLINE_PROPERTY' })}
        >
          {gameState.settings.auctionDeclinedProperties ? 'Auction' : 'Skip'}
        </button>
      </>
    );
  } else if (gameState.phase === 'POST_ROLL_ACTIONS') {
    primaryContent = (
      <button
        type="button"
        className="btn btn-end-turn"
        disabled={submitting}
        onClick={() => void dispatch({ type: 'END_TURN' })}
      >
        <CheckIcon size={16} />
        End Turn
      </button>
    );
  } else {
    primaryContent = <span className="badge-pill">Auction in progress...</span>;
  }

  return (
    <div className="action-hub">
      <div className="center-action-deck">{primaryContent}</div>
      {renderUtilityRow()}
    </div>
  );
});
