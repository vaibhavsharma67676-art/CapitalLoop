import {
  isPurchasableTile,
  type BoardMapDefinition,
  type BoardTile,
  type ColorGroup,
  type LegacyMapId,
  type MapId,
  type PurchasableTile,
  type StreetTile,
  type TransitTile,
  type UtilityTile,
} from '../types/board';
import type { ClientGameState, GameState } from '../types/game';
import { CLASSIC_METRO_MAP } from './classicMetro';
import { CORPORATE_EMPIRE_MAP } from './corporateEmpire';
import { LUXURY_EMPIRE_MAP } from './luxuryEmpire';

const MAP_REGISTRY: Record<MapId, BoardMapDefinition> = {
  'classic-metro': CLASSIC_METRO_MAP,
  'corporate-empire': CORPORATE_EMPIRE_MAP,
  'luxury-empire': LUXURY_EMPIRE_MAP,
};

export function normalizeMapId(mapId: string | undefined): MapId {
  if (mapId === 'corporate-empire' || mapId === 'luxury-empire' || mapId === 'classic-metro') {
    return mapId;
  }
  if (mapId === 'global-capitals') {
    return 'luxury-empire';
  }
  return 'classic-metro';
}

export function getBoardMap(mapId: LegacyMapId | string): BoardMapDefinition {
  return MAP_REGISTRY[normalizeMapId(mapId)];
}

export function getAllBoardMaps(): readonly BoardMapDefinition[] {
  return [CLASSIC_METRO_MAP, CORPORATE_EMPIRE_MAP, LUXURY_EMPIRE_MAP];
}

export function isValidMapId(value: string): value is MapId {
  return Object.prototype.hasOwnProperty.call(MAP_REGISTRY, value);
}

export function getTileById(mapId: LegacyMapId | string, tileId: number): BoardTile {
  const map = getBoardMap(mapId);
  const tile = map.tiles[tileId];
  if (!tile) {
    throw new Error(`Invalid tileId ${tileId} for map ${mapId}`);
  }
  return tile;
}

export function getPurchasableTiles(mapId: LegacyMapId | string): PurchasableTile[] {
  const map = getBoardMap(mapId);
  return map.tiles.filter(isPurchasableTile);
}

export function getColorGroupTiles(mapId: LegacyMapId | string, colorGroup: ColorGroup): StreetTile[] {
  const map = getBoardMap(mapId);
  return map.tiles.filter(
    (tile): tile is StreetTile => tile.type === 'STREET' && tile.colorGroup === colorGroup,
  );
}

export function getTransitTiles(mapId: LegacyMapId | string): TransitTile[] {
  const map = getBoardMap(mapId);
  return map.tiles.filter((tile): tile is TransitTile => tile.type === 'TRANSIT');
}

export function getUtilityTiles(mapId: LegacyMapId | string): UtilityTile[] {
  const map = getBoardMap(mapId);
  return map.tiles.filter((tile): tile is UtilityTile => tile.type === 'UTILITY');
}

/**
 * Resolves a property's active ownership color strictly from authoritative player state.
 * Returns null whenever a property is unowned or returned to the Bank.
 */
export function getPropertyOwnerColor(
  state: Pick<GameState | ClientGameState, 'properties' | 'players'>,
  tileId: number,
): string | null {
  const prop = state.properties[tileId];
  if (!prop || !prop.ownerId) {
    return null;
  }
  const owner = state.players[prop.ownerId];
  if (!owner || owner.isBankrupt) {
    return null;
  }
  return owner.color;
}
