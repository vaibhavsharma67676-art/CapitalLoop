import {
  areTeammates,
  canLiquidateInPhase,
  getBoardMap,
  getColorGroupTiles,
  getDirectHotelUpgradeCost,
  getTileById,
  getUnmortgageCost,
  HOTEL_LEVEL,
  isPurchasableTile,
  MAX_HOUSES_BEFORE_HOTEL,
  ownsFullColorSet,
  TRANSIT_RENT_SCHEDULE,
  UTILITY_MULTIPLIERS,
  type ClientGameState,
  type GameAction,
} from '@capitalloop/shared';
import { useEffect, useState } from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CountryFlag } from '../assets/countryFlags';
import { PlaneIcon, SolarSunIcon, TileCategoryIcon, WaterDropIcon } from '../assets/icons';
import { HouseIndicators } from '../board/HouseIndicators';
import { ModalShell } from './ModalShell';

interface PropertyDeedModalProps {
  tileId: number;
  gameState: ClientGameState;
  myPlayerId: string;
  onAction: (action: GameAction) => Promise<boolean>;
  onClose: () => void;
}

export function PropertyDeedModal({
  tileId,
  gameState,
  myPlayerId,
  onAction,
  onClose,
}: PropertyDeedModalProps) {
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  const map = getBoardMap(gameState.settings.mapId);
  const tile = getTileById(gameState.settings.mapId, tileId);
  const prop = gameState.properties[tileId];
  const owner = prop?.ownerId ? gameState.players[prop.ownerId] : undefined;
  const me = gameState.players[myPlayerId];
  const isTeamMode = gameState.settings.gameMode === 'TEAM';
  const isTeammateProp = Boolean(owner && areTeammates(gameState, myPlayerId, owner.id));

  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex];
  const isMyTurn = currentPlayerId === myPlayerId;
  const isMyProp = Boolean(prop && prop.ownerId === myPlayerId);
  const isDebtorRaisingFunds =
    gameState.phase === 'DEBT_RESOLUTION' && gameState.pendingDebt?.debtorId === myPlayerId;
  const canBuildPhase =
    isMyTurn && (gameState.phase === 'WAITING_FOR_ROLL' || gameState.phase === 'POST_ROLL_ACTIONS');
  const canLiquidatePhase = canLiquidateInPhase(gameState.phase, isMyTurn, isDebtorRaisingFunds);
  const canUnmortgagePhase = canBuildPhase;

  const runAction = async (action: GameAction): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      return await onAction(action);
    } finally {
      setBusy(false);
    }
  };

  let ownsFullSet = false;
  let groupHasMortgaged = false;
  let groupHasBuildings = false;
  let canBuildEvenly = true;
  let canSellEvenly = true;

  if (tile.type === 'STREET' && prop && isMyProp) {
    const groupTiles = getColorGroupTiles(gameState.settings.mapId, tile.colorGroup);
    ownsFullSet = ownsFullColorSet(gameState, myPlayerId, tile.colorGroup);
    groupHasMortgaged = groupTiles.some((t) => gameState.properties[t.id]?.mortgaged === true);
    groupHasBuildings = groupTiles.some((t) => (gameState.properties[t.id]?.houses ?? 0) > 0);
    if (gameState.settings.evenBuilding) {
      const evenBuildingTiles = isTeamMode
        ? groupTiles.filter((t) => gameState.properties[t.id]?.ownerId === myPlayerId)
        : groupTiles;
      const minH = Math.min(...evenBuildingTiles.map((t) => gameState.properties[t.id]?.houses ?? 0));
      const maxH = Math.max(...evenBuildingTiles.map((t) => gameState.properties[t.id]?.houses ?? 0));
      canBuildEvenly = prop.houses <= minH;
      canSellEvenly = prop.houses >= maxH;
    }
  }

  const isNextStepHotel = Boolean(prop && prop.houses === MAX_HOUSES_BEFORE_HOTEL);
  const nextBuildCost =
    tile.type === 'STREET' && prop
      ? isNextStepHotel
        ? tile.hotelCost
        : tile.houseCost
      : 0;

  const directHotelCost =
    tile.type === 'STREET' && prop ? getDirectHotelUpgradeCost(tile, prop.houses) : 0;

  const sellRefund =
    tile.type === 'STREET' && prop
      ? Math.floor((prop.houses === HOTEL_LEVEL ? tile.hotelCost : tile.houseCost) / 2)
      : 0;

  const hasStepSupply =
    !gameState.settings.limitedSupply ||
    (isNextStepHotel ? gameState.bankHotelsRemaining > 0 : gameState.bankHousesRemaining > 0);
  const hasHotelSupply =
    !gameState.settings.limitedSupply || gameState.bankHotelsRemaining > 0;

  const canBuildSet = ownsFullSet && !groupHasMortgaged && !prop?.mortgaged;
  const passesHouseRules = gameState.settings.evenBuilding
    ? canBuildSet && canBuildEvenly
    : canBuildSet;

  const canBuildHouse =
    tile.type === 'STREET' &&
    Boolean(prop && me) &&
    isMyProp &&
    canBuildPhase &&
    passesHouseRules &&
    (prop?.houses ?? 0) < HOTEL_LEVEL &&
    hasStepSupply &&
    (me?.cash ?? 0) >= nextBuildCost;

  const canBuildDirectHotel =
    tile.type === 'STREET' &&
    Boolean(prop && me) &&
    isMyProp &&
    canBuildPhase &&
    canBuildSet &&
    (prop?.houses ?? 0) < MAX_HOUSES_BEFORE_HOTEL &&
    hasHotelSupply &&
    (me?.cash ?? 0) >= directHotelCost;

  const canSell =
    tile.type === 'STREET' &&
    Boolean(prop) &&
    isMyProp &&
    canLiquidatePhase &&
    (prop?.houses ?? 0) > 0 &&
    canSellEvenly;

  const canMortgage =
    isPurchasableTile(tile) &&
    gameState.settings.mortgageEnabled &&
    Boolean(prop) &&
    isMyProp &&
    canLiquidatePhase &&
    !prop?.mortgaged &&
    !groupHasBuildings;

  const unmortgageCost = isPurchasableTile(tile)
    ? getUnmortgageCost(tile, gameState.settings.mortgageInterestPercent)
    : 0;

  const canUnmortgage =
    isPurchasableTile(tile) &&
    gameState.settings.mortgageEnabled &&
    Boolean(prop && me) &&
    isMyProp &&
    canUnmortgagePhase &&
    Boolean(prop?.mortgaged) &&
    (me?.cash ?? 0) >= unmortgageCost;

  const deleteRefund =
    isPurchasableTile(tile) && prop
      ? prop.mortgaged
        ? Math.max(0, tile.price - tile.mortgageValue)
        : tile.price
      : 0;

  const canDeleteProperty =
    isPurchasableTile(tile) &&
    Boolean(prop) &&
    isMyProp &&
    canLiquidatePhase &&
    (prop?.houses ?? 0) === 0 &&
    !groupHasBuildings;

  const handleDeleteClick = async () => {
    if (!canDeleteProperty || busy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setConfirmDelete(false);
    const ok = await runAction({ type: 'SELL_PROPERTY', tileId: tile.id });
    if (ok) {
      onClose();
    }
  };

  const groupLabel =
    tile.type === 'STREET' ? (map.groupLabels[tile.colorGroup] ?? tile.country) : '';

  const subtitle =
    tile.type === 'STREET'
      ? `${groupLabel} • Tile #${tile.id}`
      : tile.type === 'TRANSIT'
        ? `${map.transitLabel} • Tile #${tile.id}`
        : tile.type === 'UTILITY'
          ? `Utility Infrastructure • Tile #${tile.id}`
          : `Tile #${tile.id}`;

  return (
    <ModalShell title="Property Deed" subtitle={subtitle} onClose={onClose}>
      <div
        className="deed-banner deed-banner-glass"
        style={
          owner
            ? { borderBottom: `5px solid ${owner.color}` }
            : tile.type === 'STREET'
              ? { borderBottom: `4px solid var(--group-${tile.colorGroup})` }
              : undefined
        }
      >
        {tile.brandKey ? (
          <BrandLogo
            brandKey={tile.brandKey}
            brandColor={tile.brandColor}
            badgeCode={tile.badgeCode}
            size={28}
          />
        ) : (tile.type === 'STREET' || tile.type === 'TRANSIT') && tile.countryCode ? (
          <CountryFlag code={tile.countryCode} countryName={tile.country} size={26} />
        ) : tile.type === 'UTILITY' ? (
          tile.utilityKind === 'ELECTRIC' ? (
            <SolarSunIcon size={20} style={{ color: '#fbbf24' }} />
          ) : (
            <WaterDropIcon size={20} style={{ color: '#38bdf8' }} />
          )
        ) : (
          <TileCategoryIcon kind={tile.iconKind} size={22} />
        )}
        {tile.type === 'TRANSIT' && !tile.brandKey && tile.countryCode && <PlaneIcon size={18} />}
        <span>{tile.name}</span>
      </div>

      {!isPurchasableTile(tile) ? (
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {tile.type === 'TAX'
            ? `Landing here assesses ${tile.name} ($${tile.flatAmount} flat or configured rule).`
            : tile.type === 'CHANCE'
              ? 'Draw a Surprise card and follow its instructions.'
              : tile.type === 'COMMUNITY'
                ? 'Draw a Treasury card and follow its instructions.'
                : `Special corner tile: ${tile.name}.`}
        </p>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.86rem',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span>
              Purchase Price: <strong>${tile.price}</strong>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>Owner:</span>
              {owner ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '2px 9px',
                    borderRadius: 999,
                    border: `1.5px solid ${owner.color}`,
                    background: 'var(--bg-surface-elevated)',
                    fontWeight: 700,
                    color: owner.color,
                  }}
                >
                  <span className="color-dot" style={{ background: owner.color, width: 9, height: 9 }} />
                  {owner.nickname}
                </span>
              ) : (
                <strong style={{ color: 'var(--text-muted)' }}>Bank (Unowned)</strong>
              )}
            </span>
          </div>

          {isTeammateProp && (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 8,
                background: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#10b981',
                fontSize: '0.8rem',
                fontWeight: 700,
                textAlign: 'center',
              }}
            >
              Teammate Property — $0 rent when you land here &amp; counts toward shared team color sets
            </div>
          )}

          {tile.type === 'STREET' && prop && prop.houses > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.82rem',
                padding: '6px 10px',
                borderRadius: 8,
                background: 'var(--bg-surface-elevated)',
              }}
            >
              <span>Current Development</span>
              <HouseIndicators houses={prop.houses} />
            </div>
          )}

          {tile.type === 'STREET' && gameState.settings.limitedSupply && isMyProp && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.76rem',
                color: 'var(--text-secondary)',
                padding: '4px 10px',
                borderRadius: 8,
                background: 'var(--glass-meta-bg)',
              }}
            >
              <span>Bank Supply Remaining</span>
              <strong>
                {gameState.bankHousesRemaining} Houses • {gameState.bankHotelsRemaining} Hotels
              </strong>
            </div>
          )}

          {prop?.mortgaged && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(225, 29, 72, 0.16)',
                color: '#fda4af',
                fontSize: '0.82rem',
                fontWeight: 700,
                textAlign: 'center',
              }}
            >
              MORTGAGED — Collects $0 rent until redeemed for ${unmortgageCost} (or delete for +$
              {deleteRefund} remaining 50%)
            </div>
          )}

          {tile.type === 'STREET' && (
            <table className="deed-rent-table">
              <tbody>
                <tr>
                  <td>Property Set</td>
                  <td>{groupLabel}</td>
                </tr>
                <tr>
                  <td>Base Rent</td>
                  <td>${tile.baseRent}</td>
                </tr>
                {gameState.settings.doubleRentOnColorSet && (
                  <tr>
                    <td>Full Set (Unimproved)</td>
                    <td>${tile.baseRent * 2}</td>
                  </tr>
                )}
                <tr>
                  <td>With 1 House</td>
                  <td>${tile.rent1House}</td>
                </tr>
                <tr>
                  <td>With 2 Houses</td>
                  <td>${tile.rent2Houses}</td>
                </tr>
                <tr>
                  <td>With 3 Houses</td>
                  <td>${tile.rent3Houses}</td>
                </tr>
                <tr>
                  <td>With 4 Houses</td>
                  <td>${tile.rent4Houses}</td>
                </tr>
                <tr>
                  <td>With Hotel</td>
                  <td>${tile.rentHotel}</td>
                </tr>
                <tr>
                  <td>House / Hotel Cost</td>
                  <td>
                    ${tile.houseCost} / ${tile.hotelCost}
                  </td>
                </tr>
                <tr>
                  <td>Mortgage Value</td>
                  <td>${tile.mortgageValue}</td>
                </tr>
                <tr>
                  <td>Return to Bank Refund</td>
                  <td>
                    ${tile.price} (or ${Math.max(0, tile.price - tile.mortgageValue)} if mortgaged)
                  </td>
                </tr>
              </tbody>
            </table>
          )}

          {tile.type === 'TRANSIT' && (
            <table className="deed-rent-table">
              <tbody>
                {TRANSIT_RENT_SCHEDULE.map((rent, idx) => (
                  <tr key={idx}>
                    <td>
                      {idx + 1} {map.transitLabel}
                      {idx > 0 ? 's' : ''} Owned
                    </td>
                    <td>${rent}</td>
                  </tr>
                ))}
                <tr>
                  <td>Mortgage Value</td>
                  <td>${tile.mortgageValue}</td>
                </tr>
                <tr>
                  <td>Return to Bank Refund</td>
                  <td>
                    ${tile.price} (or ${Math.max(0, tile.price - tile.mortgageValue)} if mortgaged)
                  </td>
                </tr>
              </tbody>
            </table>
          )}

          {tile.type === 'UTILITY' && (
            <table className="deed-rent-table">
              <tbody>
                <tr>
                  <td>1 Utility Owned</td>
                  <td>{UTILITY_MULTIPLIERS[0]}x Dice Roll</td>
                </tr>
                <tr>
                  <td>2 Utilities Owned</td>
                  <td>{UTILITY_MULTIPLIERS[1]}x Dice Roll</td>
                </tr>
                <tr>
                  <td>Mortgage Value</td>
                  <td>${tile.mortgageValue}</td>
                </tr>
                <tr>
                  <td>Return to Bank Refund</td>
                  <td>
                    ${tile.price} (or ${Math.max(0, tile.price - tile.mortgageValue)} if mortgaged)
                  </td>
                </tr>
              </tbody>
            </table>
          )}

          {isMyProp && (
            <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {tile.type === 'STREET' && (
                  <>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={!canBuildHouse || busy}
                      onClick={() => void runAction({ type: 'BUILD_HOUSE', tileId: tile.id })}
                    >
                      {isNextStepHotel
                        ? `Build Hotel ($${tile.hotelCost})`
                        : `+1 House ($${tile.houseCost})`}
                    </button>

                    {(prop?.houses ?? 0) < MAX_HOUSES_BEFORE_HOTEL && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!canBuildDirectHotel || busy}
                        onClick={() => void runAction({ type: 'BUILD_HOTEL', tileId: tile.id })}
                      >
                        {'Direct Hotel ($' + directHotelCost + ')'}
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!canSell || busy}
                      onClick={() => void runAction({ type: 'SELL_HOUSE', tileId: tile.id })}
                    >
                      Sell Building (+${sellRefund})
                    </button>
                  </>
                )}
                {gameState.settings.mortgageEnabled && !prop?.mortgaged && (
                  <button
                    type="button"
                    className="btn btn-warning btn-sm"
                    disabled={!canMortgage || busy}
                    onClick={() => void runAction({ type: 'MORTGAGE_PROPERTY', tileId: tile.id })}
                  >
                    Mortgage (+${tile.mortgageValue})
                  </button>
                )}
                {gameState.settings.mortgageEnabled && prop?.mortgaged && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!canUnmortgage || busy}
                    onClick={() => void runAction({ type: 'UNMORTGAGE_PROPERTY', tileId: tile.id })}
                  >
                    Unmortgage (-${unmortgageCost})
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!canDeleteProperty || busy}
                  onClick={() => void handleDeleteClick()}
                  title={
                    groupHasBuildings
                      ? 'Sell all buildings in this color group before deleting'
                      : prop?.mortgaged
                        ? `Return mortgaged property to Bank for remaining $${deleteRefund} (50%)`
                        : `Return property to Bank for full $${deleteRefund} refund`
                  }
                  style={
                    confirmDelete
                      ? {
                          background: '#dc2626',
                          color: '#ffffff',
                          border: '1px solid #ef4444',
                        }
                      : {
                          background: 'rgba(225, 29, 72, 0.16)',
                          color: '#f43f5e',
                          border: '1px solid rgba(244, 63, 94, 0.45)',
                        }
                  }
                >
                  {confirmDelete
                    ? `Confirm Delete (+$${deleteRefund})`
                    : `Delete (+$${deleteRefund})`}
                </button>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Close
              </button>
            </div>
          )}
        </>
      )}
    </ModalShell>
  );
}
