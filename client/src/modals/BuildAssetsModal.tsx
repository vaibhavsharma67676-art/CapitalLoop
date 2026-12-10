import {
  areTeammates,
  getBoardMap,
  getColorGroupTiles,
  getDirectHotelUpgradeCost,
  getStreetRentForLevel,
  getTileById,
  HOTEL_LEVEL,
  MAX_HOUSES_BEFORE_HOTEL,
  ownsFullColorSet,
  type ClientGameState,
  type GameAction,
  type StreetTile,
} from '@capitalloop/shared';
import { useState } from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CountryFlag } from '../assets/countryFlags';
import { TileCategoryIcon } from '../assets/icons';
import { HouseIndicators } from '../board/HouseIndicators';
import { ModalShell } from './ModalShell';

interface BuildAssetsModalProps {
  gameState: ClientGameState;
  myPlayerId: string;
  onAction: (action: GameAction) => Promise<boolean>;
  onClose: () => void;
}

export function BuildAssetsModal({
  gameState,
  myPlayerId,
  onAction,
  onClose,
}: BuildAssetsModalProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const map = getBoardMap(gameState.settings.mapId);
  const me = gameState.players[myPlayerId];
  const isTeamMode = gameState.settings.gameMode === 'TEAM';
  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex] ?? '';
  const isMyTurn = currentPlayerId === myPlayerId;
  const canBuildPhase =
    isMyTurn && (gameState.phase === 'WAITING_FOR_ROLL' || gameState.phase === 'POST_ROLL_ACTIONS');
  // Debtors may sell buildings while resolving a debt (matches server rules)
  const isDebtorSelf =
    gameState.phase === 'DEBT_RESOLUTION' && gameState.pendingDebt?.debtorId === myPlayerId;
  const canSellPhase = canBuildPhase || isDebtorSelf;

  const ownedStreets = Object.values(gameState.properties)
    .filter((p) => p.ownerId === myPlayerId)
    .map((prop) => {
      const tile = getTileById(gameState.settings.mapId, prop.tileId);
      return tile.type === 'STREET' ? { prop, tile } : null;
    })
    .filter((entry): entry is { prop: ClientGameState['properties'][number]; tile: StreetTile } =>
      Boolean(entry),
    )
    .sort((a, b) => a.tile.id - b.tile.id);

  const runAction = async (key: string, action: GameAction) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await onAction(action);
    } finally {
      setBusyKey(null);
    }
  };

  const subtitle = gameState.settings.evenBuilding
    ? `Cash: $${(me?.cash ?? 0).toLocaleString()} • Classic Even-Building Mode`
    : `Cash: $${(me?.cash ?? 0).toLocaleString()} • Direct House & Hotel Building Enabled`;

  return (
    <ModalShell title="Build Houses & Hotels" subtitle={subtitle} wide onClose={onClose}>
      {/* Live Bank Supply Summary */}
      <div className="build-supply-bar">
        <span>
          Bank Houses: <strong>{gameState.bankHousesRemaining}/32</strong>
        </span>
        <span>
          Bank Hotels: <strong>{gameState.bankHotelsRemaining}/12</strong>
        </span>
        {!canBuildPhase && !isDebtorSelf && (
          <span style={{ color: '#f59e0b', fontWeight: 700 }}>
            Build available on your turn
          </span>
        )}
        {isDebtorSelf && (
          <span style={{ color: '#f59e0b', fontWeight: 700 }}>
            Debt resolution — selling buildings is available
          </span>
        )}
      </div>

      {ownedStreets.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 20 }}>
          Purchase any city or brand property first to build houses and hotels.
        </div>
      ) : (
        <div className="build-assets-list">
          {ownedStreets.map(({ prop, tile }) => {
            const isMaxHotel = prop.houses >= HOTEL_LEVEL;
            const currentRent = getStreetRentForLevel(tile, prop.houses);
            const nextHouseRent = getStreetRentForLevel(tile, Math.min(HOTEL_LEVEL, prop.houses + 1));
            const hotelRent = tile.rentHotel;

            const isNextStepHotel = prop.houses === MAX_HOUSES_BEFORE_HOTEL;
            const stepCost = isNextStepHotel ? tile.hotelCost : tile.houseCost;
            const directHotelCost = getDirectHotelUpgradeCost(tile, prop.houses);

            const groupTiles = getColorGroupTiles(gameState.settings.mapId, tile.colorGroup);
            const ownedInSet = groupTiles.filter((t) => {
              const ownerId = gameState.properties[t.id]?.ownerId;
              return ownerId === myPlayerId || areTeammates(gameState, myPlayerId, ownerId);
            }).length;
            const ownsAll = ownsFullColorSet(gameState, myPlayerId, tile.colorGroup);
            const isSharedTeamSet =
              isTeamMode &&
              ownsAll &&
              groupTiles.some((t) => gameState.properties[t.id]?.ownerId !== myPlayerId);
            const anyMort = groupTiles.some((t) => gameState.properties[t.id]?.mortgaged === true);

            const evenBuildingTiles = isTeamMode
              ? groupTiles.filter((t) => gameState.properties[t.id]?.ownerId === myPlayerId)
              : groupTiles;
            const minH = Math.min(
              ...evenBuildingTiles.map((t) => gameState.properties[t.id]?.houses ?? 0),
            );
            const maxH = Math.max(
              ...evenBuildingTiles.map((t) => gameState.properties[t.id]?.houses ?? 0),
            );

            let blockedHouse = false;
            let blockedHotel = false;
            let blockedReason = '';

            if (prop.mortgaged) {
              blockedHouse = true;
              blockedHotel = true;
              blockedReason = 'Mortgaged — unmortgage to build';
            } else if (!ownsAll) {
              blockedHouse = true;
              blockedHotel = true;
              blockedReason = isTeamMode
                ? `Your team needs full set (${ownedInSet}/${groupTiles.length}) to build houses & hotels`
                : `Own full set (${ownedInSet}/${groupTiles.length}) to build houses & hotels`;
            } else if (anyMort) {
              blockedHouse = true;
              blockedHotel = true;
              blockedReason = 'Unmortgage all properties in this set first';
            } else if (gameState.settings.evenBuilding && prop.houses > minH) {
              blockedHouse = true;
              blockedReason = 'Upgrade lower-level tile in set first (or build Direct Hotel)';
            }

            const hasStepSupply =
              !gameState.settings.limitedSupply ||
              (isNextStepHotel ? gameState.bankHotelsRemaining > 0 : gameState.bankHousesRemaining > 0);
            const hasHotelSupply =
              !gameState.settings.limitedSupply || gameState.bankHotelsRemaining > 0;

            const canBuildHouse =
              canBuildPhase &&
              !isMaxHotel &&
              !blockedHouse &&
              hasStepSupply &&
              (me?.cash ?? 0) >= stepCost;

            const canBuildDirectHotel =
              canBuildPhase &&
              !isMaxHotel &&
              !isNextStepHotel &&
              !blockedHotel &&
              hasHotelSupply &&
              (me?.cash ?? 0) >= directHotelCost;

            let canSell = canSellPhase && prop.houses > 0;
            if (canSell && gameState.settings.evenBuilding && prop.houses < maxH) {
              canSell = false;
            }
            if (
              canSell &&
              prop.houses === HOTEL_LEVEL &&
              gameState.settings.limitedSupply &&
              gameState.bankHousesRemaining < MAX_HOUSES_BEFORE_HOTEL
            ) {
              canSell = false;
            }

            const groupName = map.groupLabels[tile.colorGroup] ?? tile.country;

            return (
              <div key={tile.id} className={`build-asset-row ${prop.mortgaged ? 'is-mortgaged' : ''}`}>
                <div className="build-asset-info">
                  <span
                    className="color-dot"
                    style={{ background: `var(--group-${tile.colorGroup})`, width: 9, height: 9 }}
                  />
                  {tile.brandKey ? (
                    <BrandLogo
                      brandKey={tile.brandKey}
                      brandColor={tile.brandColor}
                      badgeCode={tile.badgeCode}
                      size={22}
                    />
                  ) : tile.countryCode ? (
                    <CountryFlag code={tile.countryCode} countryName={tile.country} size={18} />
                  ) : (
                    <TileCategoryIcon kind={tile.iconKind} size={16} />
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div className="build-asset-title">
                      <span>{tile.name}</span>
                      {isSharedTeamSet && (
                        <span
                          style={{
                            fontSize: '0.62rem',
                            fontWeight: 800,
                            padding: '1px 5px',
                            borderRadius: 4,
                            background: 'rgba(16, 185, 129, 0.16)',
                            color: '#10b981',
                          }}
                        >
                          Team Set
                        </span>
                      )}
                      {prop.houses > 0 && <HouseIndicators houses={prop.houses} />}
                    </div>
                    <div className="build-asset-meta">
                      <span>{groupName}</span>
                      <span>• Rent: {'$'}{currentRent}</span>
                      {!isMaxHotel && <span>→ Next: {'$'}{nextHouseRent}</span>}
                      {!isMaxHotel && !isNextStepHotel && <span>• Hotel: {'$'}{hotelRent}</span>}
                    </div>
                    {blockedReason && (
                      <div style={{ fontSize: '0.7rem', color: '#f59e0b', marginTop: 2 }}>
                        {blockedReason}
                      </div>
                    )}
                  </div>
                </div>

                <div className="build-asset-actions">
                  {!isMaxHotel && (
                    <button
                      type="button"
                      className="btn btn-success btn-xs"
                      disabled={!canBuildHouse || busyKey !== null}
                      onClick={() =>
                        void runAction(`h_${tile.id}`, { type: 'BUILD_HOUSE', tileId: tile.id })
                      }
                    >
                      {isNextStepHotel ? 'Hotel ($' + stepCost + ')' : '+1 House ($' + stepCost + ')'}
                    </button>
                  )}

                  {!isMaxHotel && !isNextStepHotel && (
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      disabled={!canBuildDirectHotel || busyKey !== null}
                      title={'Upgrade directly to a Hotel for $' + directHotelCost + ' (Rent jumps to $' + hotelRent + ')'}
                      onClick={() =>
                        void runAction(`ht_${tile.id}`, { type: 'BUILD_HOTEL', tileId: tile.id })
                      }
                    >
                      {'Direct Hotel ($' + directHotelCost + ')'}
                    </button>
                  )}

                  {prop.houses > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      disabled={!canSell || busyKey !== null}
                      onClick={() =>
                        void runAction(`s_${tile.id}`, { type: 'SELL_HOUSE', tileId: tile.id })
                      }
                    >
                      {'Sell (+$' + Math.floor((prop.houses === HOTEL_LEVEL ? tile.hotelCost : tile.houseCost) / 2) + ')'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Done
        </button>
      </div>
    </ModalShell>
  );
}
