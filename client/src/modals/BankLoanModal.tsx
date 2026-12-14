import {
  BANK_LOAN_CONFIG,
  getColorGroupTiles,
  getLoanPayoffInfo,
  getLoanTerms,
  getTileById,
  isPurchasableTile,
  type ClientGameState,
  type CreditRating,
  type GameAction,
  type LoanTier,
} from '@capitalloop/shared';
import { useEffect, useMemo, useState } from 'react';
import { ModalShell } from './ModalShell';

interface BankLoanModalProps {
  gameState: ClientGameState;
  myPlayerId: string;
  onAction: (action: GameAction) => Promise<boolean>;
  onClose: () => void;
}

function creditBadgeStyle(rating: CreditRating): { bg: string; color: string; label: string } {
  if (rating === 'VIP') {
    return { bg: 'rgba(16, 185, 129, 0.16)', color: '#10b981', label: 'VIP Credit' };
  }
  if (rating === 'RISKY') {
    return { bg: 'rgba(239, 68, 68, 0.16)', color: '#ef4444', label: 'Risky Credit' };
  }
  return { bg: 'rgba(99, 102, 241, 0.16)', color: '#818cf8', label: 'Standard Credit' };
}

export function BankLoanModal({
  gameState,
  myPlayerId,
  onAction,
  onClose,
}: BankLoanModalProps) {
  const me = gameState.players[myPlayerId];
  const rating: CreditRating = me?.creditRating ?? 'STANDARD';
  const loansTaken = me?.loansTakenCount ?? 0;
  const maxLoans = BANK_LOAN_CONFIG.maxLoansPerMatch;
  const activeLoan = me?.activeLoan ?? null;

  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex] ?? '';
  const isMyTurn = currentPlayerId === myPlayerId;
  const isDebtor =
    gameState.phase === 'DEBT_RESOLUTION' && gameState.pendingDebt?.debtorId === myPlayerId;

  const canTakeLoanPhase =
    isDebtor ||
    (isMyTurn &&
      (gameState.phase === 'WAITING_FOR_ROLL' ||
        gameState.phase === 'AWAITING_BUY_DECISION' ||
        gameState.phase === 'POST_ROLL_ACTIONS'));

  const canRepayPhase =
    isMyTurn &&
    (gameState.phase === 'WAITING_FOR_ROLL' ||
      gameState.phase === 'AWAITING_BUY_DECISION' ||
      gameState.phase === 'POST_ROLL_ACTIONS');

  const canBuyoutPhase =
    isMyTurn &&
    (gameState.phase === 'WAITING_FOR_ROLL' || gameState.phase === 'POST_ROLL_ACTIONS');

  const eligibleCollaterals = useMemo(() => {
    const list: Array<{ tileId: number; name: string; price: number }> = [];
    for (const prop of Object.values(gameState.properties)) {
      if (prop.ownerId !== myPlayerId || prop.mortgaged || prop.houses > 0) continue;
      const tile = getTileById(gameState.settings.mapId, prop.tileId);
      if (!isPurchasableTile(tile)) continue;
      if (tile.type === 'STREET') {
        const groupTiles = getColorGroupTiles(gameState.settings.mapId, tile.colorGroup);
        if (groupTiles.some((t) => (gameState.properties[t.id]?.houses ?? 0) > 0)) {
          continue;
        }
      }
      list.push({ tileId: tile.id, name: tile.name, price: tile.price });
    }
    return list.sort((a, b) => a.price - b.price);
  }, [gameState.properties, gameState.settings.mapId, myPlayerId]);

  const defaultedRivalLoans = useMemo(() => {
    return gameState.turnOrder
      .filter((id) => id !== myPlayerId)
      .map((id) => gameState.players[id])
      .filter(
        (p): p is NonNullable<typeof p> =>
          Boolean(
            p &&
              !p.isBankrupt &&
              p.activeLoan?.isDefaulted &&
              p.activeLoan.collateralTileId !== null,
          ),
      );
  }, [gameState.players, gameState.turnOrder, myPlayerId]);

  const [tier, setTier] = useState<LoanTier>(() =>
    eligibleCollaterals.length > 0 ? 'STANDARD' : 'EXPRESS',
  );
  const [amount, setAmount] = useState<number>(200);
  const [collateralTileId, setCollateralTileId] = useState<number | null>(
    () => eligibleCollaterals[0]?.tileId ?? null,
  );
  const [submitting, setSubmitting] = useState(false);

  const terms = useMemo(() => getLoanTerms(tier, rating, amount), [tier, rating, amount]);

  useEffect(() => {
    if (amount > terms.maxAmount) setAmount(terms.maxAmount);
    if (amount < terms.minAmount) setAmount(terms.minAmount);
  }, [amount, terms.maxAmount, terms.minAmount]);

  useEffect(() => {
    if (
      tier === 'STANDARD' &&
      (collateralTileId === null || !eligibleCollaterals.some((c) => c.tileId === collateralTileId))
    ) {
      setCollateralTileId(eligibleCollaterals[0]?.tileId ?? null);
    }
  }, [collateralTileId, eligibleCollaterals, tier]);

  if (!me) return null;

  const creditBadge = creditBadgeStyle(rating);
  const payoffInfo = activeLoan ? getLoanPayoffInfo(activeLoan) : null;
  const partialStep = activeLoan
    ? Math.min(activeLoan.remainingBalance, Math.max(100, activeLoan.emiPerStartPass || 100))
    : 0;

  const dispatch = async (action: GameAction, closeOnSuccess = false) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await onAction(action);
      if (ok && closeOnSuccess) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="CapitalLoop Bank & Credit"
      subtitle={`Cash: $${me.cash.toLocaleString()} • Loans Used: ${loansTaken}/${maxLoans}`}
      wide
      onClose={onClose}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Credit Rating Bar */}
        <div
          className="panel-card"
          style={{
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              className="badge-pill"
              style={{ background: creditBadge.bg, color: creditBadge.color, fontWeight: 800 }}
            >
              {creditBadge.label}
            </span>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              {rating === 'VIP'
                ? 'Lower interest & highest borrowing limit unlocked.'
                : rating === 'RISKY'
                  ? 'Higher interest after default. Repay a loan on time to restore Standard.'
                  : 'Repay a loan on time to unlock VIP rates (10% Standard / $700 Express cap).'}
            </span>
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 700 }}>
            Early Payoff (≤2 turns): Reduced Interest
          </span>
        </div>

        {/* SECTION 1: Active Loan Management */}
        {activeLoan ? (
          <div
            className="panel-card"
            style={{
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              border: activeLoan.isDefaulted
                ? '1px solid rgba(239, 68, 68, 0.6)'
                : '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                Active {activeLoan.tier === 'STANDARD' ? 'Standard Collateral' : 'Emergency Express'} Loan
              </span>
              {activeLoan.isDefaulted ? (
                <span className="badge-pill" style={{ background: 'rgba(239, 68, 68, 0.18)', color: '#ef4444', fontWeight: 800 }}>
                  IN DEFAULT — Foreclosure Risk
                </span>
              ) : payoffInfo?.isEarlyDiscount ? (
                <span className="badge-pill" style={{ background: 'rgba(16, 185, 129, 0.16)', color: '#10b981', fontWeight: 800 }}>
                  Early Discount Active (Save ${payoffInfo.discountSaved})
                </span>
              ) : null}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 8, fontSize: '0.78rem' }}>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Remaining Balance</div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#fb7185' }}>
                  ${activeLoan.remainingBalance.toLocaleString()}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Full Payoff Now</div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#10b981' }}>
                  ${(payoffInfo?.fullPayoffAmount ?? activeLoan.remainingBalance).toLocaleString()}
                </div>
              </div>
              {activeLoan.tier === 'STANDARD' ? (
                <>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Auto-EMI (Start Pass)</div>
                    <div style={{ fontWeight: 800 }}>${activeLoan.emiPerStartPass}</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Collateral Locked</div>
                    <div style={{ fontWeight: 800 }}>
                      {activeLoan.collateralTileId !== null
                        ? getTileById(gameState.settings.mapId, activeLoan.collateralTileId).name
                        : 'None'}
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Deadline</div>
                  <div style={{ fontWeight: 800, color: '#fbbf24' }}>
                    {activeLoan.turnsRemaining ?? 0} turn{(activeLoan.turnsRemaining ?? 0) === 1 ? '' : 's'} left
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={
                  submitting ||
                  !canRepayPhase ||
                  me.cash < (payoffInfo?.fullPayoffAmount ?? activeLoan.remainingBalance)
                }
                onClick={() => void dispatch({ type: 'REPAY_LOAN' }, true)}
              >
                Pay Full (${(payoffInfo?.fullPayoffAmount ?? activeLoan.remainingBalance).toLocaleString()})
              </button>

              {partialStep < (payoffInfo?.fullPayoffAmount ?? activeLoan.remainingBalance) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={submitting || !canRepayPhase || me.cash < partialStep}
                  onClick={() => void dispatch({ type: 'REPAY_LOAN', amount: partialStep })}
                >
                  Pay ${partialStep}
                </button>
              )}

              {!canRepayPhase && (
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                  Repay on your turn.
                </span>
              )}
            </div>
          </div>
        ) : loansTaken >= maxLoans ? (
          <div className="panel-card" style={{ padding: 12, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            You have used all {maxLoans} Bank Loans allowed in this match.
          </div>
        ) : (
          /* SECTION 2: Borrow New Loan */
          <div className="panel-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
              <button
                type="button"
                className={`btn btn-sm ${tier === 'STANDARD' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ justifyContent: 'flex-start', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', padding: '9px 11px', gap: 2 }}
                onClick={() => setTier('STANDARD')}
              >
                <span style={{ fontWeight: 800 }}>Standard Collateral Loan</span>
                <span style={{ fontSize: '0.7rem', opacity: 0.85 }}>
                  Up to ${BANK_LOAN_CONFIG.maxAmountByCredit[rating].STANDARD} • {BANK_LOAN_CONFIG.interestByCredit[rating].STANDARD}% interest • Auto-EMI on Start
                </span>
              </button>

              <button
                type="button"
                className={`btn btn-sm ${tier === 'EXPRESS' ? 'btn-warning' : 'btn-secondary'}`}
                style={{ justifyContent: 'flex-start', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', padding: '9px 11px', gap: 2 }}
                onClick={() => setTier('EXPRESS')}
              >
                <span style={{ fontWeight: 800 }}>Emergency Express Loan</span>
                <span style={{ fontSize: '0.7rem', opacity: 0.85 }}>
                  No collateral • Up to ${BANK_LOAN_CONFIG.maxAmountByCredit[rating].EXPRESS} • {BANK_LOAN_CONFIG.interestByCredit[rating].EXPRESS}% • 3 turns
                </span>
              </button>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                <span>Loan Amount</span>
                <span style={{ color: 'var(--accent)', fontWeight: 800 }}>${amount}</span>
              </div>
              <input
                type="range"
                className="trade-range-slider"
                min={terms.minAmount}
                max={terms.maxAmount}
                step={BANK_LOAN_CONFIG.amountStep}
                value={Math.min(terms.maxAmount, Math.max(terms.minAmount, amount))}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>

            {tier === 'STANDARD' && (
              <div>
                <label className="setting-label" htmlFor="loan-collateral-select" style={{ display: 'block', marginBottom: 4 }}>
                  Pledge Collateral Property (locked until repaid)
                </label>
                {eligibleCollaterals.length === 0 ? (
                  <div style={{ fontSize: '0.76rem', color: '#fbbf24' }}>
                    No unmortgaged, unimproved property available for collateral. Switch to Emergency Express Loan instead.
                  </div>
                ) : (
                  <select
                    id="loan-collateral-select"
                    className="select-field"
                    value={collateralTileId ?? ''}
                    onChange={(e) => setCollateralTileId(Number(e.target.value))}
                  >
                    {eligibleCollaterals.map((c) => (
                      <option key={c.tileId} value={c.tileId}>
                        {c.name} (Value ${c.price})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 10,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.76rem',
              }}
            >
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Receive Now</div>
                <div style={{ fontWeight: 800, color: '#10b981' }}>+${amount}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Total Due ({terms.interestPercent}%)</div>
                <div style={{ fontWeight: 800 }}>${terms.totalOwed}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Early Payoff (≤2t)</div>
                <div style={{ fontWeight: 800, color: '#38bdf8' }}>${terms.earlyPayoffTotal}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Repayment</div>
                <div style={{ fontWeight: 800 }}>
                  {tier === 'STANDARD' ? `$${terms.emiPerStartPass} / Start` : 'Full in 3 turns'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={
                  submitting ||
                  !canTakeLoanPhase ||
                  (tier === 'STANDARD' && collateralTileId === null)
                }
                onClick={() =>
                  void dispatch(
                    {
                      type: 'TAKE_LOAN',
                      tier,
                      amount,
                      collateralTileId: tier === 'STANDARD' ? collateralTileId : null,
                    },
                    true,
                  )
                }
              >
                Borrow ${amount}
              </button>
              {!canTakeLoanPhase && (
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Available on your turn or during Debt Resolution.
                </span>
              )}
            </div>
          </div>
        )}

        {/* SECTION 3: Hostile Debt Buyout (Defaulted Rival Loans) */}
        {defaultedRivalLoans.length > 0 && (
          <div className="panel-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#fb7185' }}>
              Hostile Debt Buyouts (Defaulted Collateral)
            </div>
            {defaultedRivalLoans.map((debtor) => {
              const loan = debtor.activeLoan!;
              const tile = getTileById(gameState.settings.mapId, loan.collateralTileId!);
              const cost = loan.remainingBalance;
              return (
                <div
                  key={debtor.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    padding: '7px 9px',
                    borderRadius: 9,
                    background: 'var(--bg-surface)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    fontSize: '0.78rem',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800 }}>
                      Seize {tile.name} from {debtor.nickname}
                    </div>
                    <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>
                      Pay off their defaulted ${cost} balance to claim ownership immediately.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger btn-xs"
                    disabled={submitting || !canBuyoutPhase || me.cash < cost}
                    onClick={() => void dispatch({ type: 'BUYOUT_LOAN', targetPlayerId: debtor.id }, true)}
                  >
                    Buy Out (${cost})
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
    </ModalShell>
  );
}
