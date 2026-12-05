import {
  BANK_HOTEL_SUPPLY,
  BANK_HOUSE_SUPPLY,
  HOTEL_LEVEL,
  MAX_HOUSES_BEFORE_HOTEL,
} from '../constants/limits';
import { getColorGroupTiles, getTileById } from '../maps/mapRegistry';
import type { ActionErrorCode } from '../types/actions';
import type { StreetTile } from '../types/board';
import type { GameState } from '../types/game';
import { groupHasMortgagedProperty, ownsFullColorSet } from './rentRules';

export type BuildValidationResult =
  | { valid: true; cost: number; isHotelUpgrade: boolean }
  | { valid: false; code: ActionErrorCode; error: string };

export type SellValidationResult =
  | { valid: true; refund: number; isHotelDowngrade: boolean }
  | { valid: false; code: ActionErrorCode; error: string };

/**
 * Calculates the fair, economy-balanced cost to upgrade a property directly to a Hotel
 * from its current house level (0..4).
 * - At 4 houses: pays standard hotelCost.
 * - Below 4 houses: pays remaining house upgrades + hotelCost (1-click convenience with zero exploit).
 */
export function getDirectHotelUpgradeCost(tile: StreetTile, currentHouses: number): number {
  const clamped = Math.max(0, Math.min(MAX_HOUSES_BEFORE_HOTEL, Math.floor(currentHouses)));
  const remainingHouseSteps = MAX_HOUSES_BEFORE_HOTEL - clamped;
  return remainingHouseSteps * tile.houseCost + tile.hotelCost;
}

/**
 * Deterministically recalculates bank house & hotel remaining supply from the actual board state.
 * Guarantees bank supply can never drift negative, exceed caps, or get stuck.
 */
export function reconcileBankSupply(state: GameState): void {
  let housesOnBoard = 0;
  let hotelsOnBoard = 0;

  for (const prop of Object.values(state.properties)) {
    if (!prop.ownerId) {
      prop.houses = 0;
      continue;
    }
    if (prop.houses >= HOTEL_LEVEL) {
      prop.houses = HOTEL_LEVEL;
      hotelsOnBoard += 1;
    } else if (prop.houses > 0) {
      housesOnBoard += prop.houses;
    } else if (prop.houses < 0) {
      prop.houses = 0;
    }
  }

  state.bankHousesRemaining = Math.max(0, BANK_HOUSE_SUPPLY - housesOnBoard);
  state.bankHotelsRemaining = Math.max(0, BANK_HOTEL_SUPPLY - hotelsOnBoard);
}

function getLiveSupply(state: GameState): { housesRemaining: number; hotelsRemaining: number } {
  let housesOnBoard = 0;
  let hotelsOnBoard = 0;
  for (const p of Object.values(state.properties)) {
    if (!p.ownerId) continue;
    if (p.houses >= HOTEL_LEVEL) hotelsOnBoard += 1;
    else if (p.houses > 0) housesOnBoard += p.houses;
  }
  return {
    housesRemaining: Math.max(0, BANK_HOUSE_SUPPLY - housesOnBoard),
    hotelsRemaining: Math.max(0, BANK_HOTEL_SUPPLY - hotelsOnBoard),
  };
}

export function validateBuildHouse(
  state: GameState,
  playerId: string,
  tileId: number,
): BuildValidationResult {
  const player = state.players[playerId];
  if (!player || player.isBankrupt) {
    return { valid: false, code: 'PLAYER_BANKRUPT', error: 'Player cannot build.' };
  }

  const tile = getTileById(state.settings.mapId, tileId);
  if (tile.type !== 'STREET') {
    return { valid: false, code: 'INVALID_TARGET', error: 'Only property tiles support buildings.' };
  }

  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== playerId) {
    return { valid: false, code: 'INVALID_TARGET', error: 'You do not own this property.' };
  }

  if (prop.mortgaged) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error: 'Unmortgage this property before building.',
    };
  }

  if (prop.houses >= HOTEL_LEVEL) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error: 'This property already has a hotel.',
    };
  }

  // Strict classic rules apply ONLY when host enables Even Building mode.
  // In simplified default mode, players can build directly on any unmortgaged owned property
  // without needing 4 houses on every tile in the group first.
  if (state.settings.evenBuilding) {
    if (!ownsFullColorSet(state, playerId, tile.colorGroup)) {
      return {
        valid: false,
        code: 'RULE_VIOLATION',
        error: 'Classic Even-Building mode requires owning the entire set before building.',
      };
    }
    if (groupHasMortgagedProperty(state, tile.colorGroup)) {
      return {
        valid: false,
        code: 'RULE_VIOLATION',
        error: 'Unmortgage all properties in this set before building.',
      };
    }
    const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
    const minLevel = Math.min(...groupTiles.map((t) => state.properties[t.id]?.houses ?? 0));
    if (prop.houses > minLevel) {
      return {
        valid: false,
        code: 'RULE_VIOLATION',
        error: 'Even-building rule requires upgrading lower-level properties in this set first.',
      };
    }
  }

  const isHotelUpgrade = prop.houses === MAX_HOUSES_BEFORE_HOTEL;
  const cost = isHotelUpgrade ? tile.hotelCost : tile.houseCost;

  if (state.settings.limitedSupply) {
    const { housesRemaining, hotelsRemaining } = getLiveSupply(state);
    if (isHotelUpgrade && hotelsRemaining < 1) {
      return {
        valid: false,
        code: 'SUPPLY_EXHAUSTED',
        error: 'No hotels remain in the bank supply (0/12 available).',
      };
    }
    if (!isHotelUpgrade && housesRemaining < 1) {
      return {
        valid: false,
        code: 'SUPPLY_EXHAUSTED',
        error: 'No houses remain in the bank supply (0/32 available).',
      };
    }
  }

  if (player.cash < cost) {
    return {
      valid: false,
      code: 'INSUFFICIENT_FUNDS',
      error: `Need $${cost} to build on ${tile.name}.`,
    };
  }

  return { valid: true, cost, isHotelUpgrade };
}

/**
 * Validates 1-click direct Hotel construction on any owned unmortgaged street property.
 * Eliminates the tedious requirement of owning 4 houses on every property in a group first
 * while charging a balanced full upgrade cost to keep the economy fair.
 */
export function validateBuildHotel(
  state: GameState,
  playerId: string,
  tileId: number,
): BuildValidationResult {
  const player = state.players[playerId];
  if (!player || player.isBankrupt) {
    return { valid: false, code: 'PLAYER_BANKRUPT', error: 'Player cannot build hotels.' };
  }

  const tile = getTileById(state.settings.mapId, tileId);
  if (tile.type !== 'STREET') {
    return { valid: false, code: 'INVALID_TARGET', error: 'Only property tiles support hotels.' };
  }

  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== playerId) {
    return { valid: false, code: 'INVALID_TARGET', error: 'You do not own this property.' };
  }

  if (prop.mortgaged) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error: 'Unmortgage this property before building a hotel.',
    };
  }

  if (prop.houses >= HOTEL_LEVEL) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error: 'This property already has a hotel.',
    };
  }

  const cost = getDirectHotelUpgradeCost(tile, prop.houses);

  if (state.settings.limitedSupply) {
    const { hotelsRemaining } = getLiveSupply(state);
    if (hotelsRemaining < 1) {
      return {
        valid: false,
        code: 'SUPPLY_EXHAUSTED',
        error: 'No hotels remain in the bank supply (0/12 available).',
      };
    }
  }

  if (player.cash < cost) {
    return {
      valid: false,
      code: 'INSUFFICIENT_FUNDS',
      error: `Need $${cost} to construct a hotel on ${tile.name}.`,
    };
  }

  return { valid: true, cost, isHotelUpgrade: true };
}

export function validateSellHouse(
  state: GameState,
  playerId: string,
  tileId: number,
): SellValidationResult {
  const player = state.players[playerId];
  if (!player || player.isBankrupt) {
    return { valid: false, code: 'PLAYER_BANKRUPT', error: 'Player cannot sell buildings.' };
  }

  const tile = getTileById(state.settings.mapId, tileId);
  if (tile.type !== 'STREET') {
    return { valid: false, code: 'INVALID_TARGET', error: 'This tile has no buildings.' };
  }

  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== playerId) {
    return { valid: false, code: 'INVALID_TARGET', error: 'You do not own this property.' };
  }

  if (prop.houses <= 0) {
    return { valid: false, code: 'RULE_VIOLATION', error: 'No buildings to sell on this property.' };
  }

  if (state.settings.evenBuilding) {
    const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
    const maxLevel = Math.max(...groupTiles.map((t) => state.properties[t.id]?.houses ?? 0));
    if (prop.houses < maxLevel) {
      return {
        valid: false,
        code: 'RULE_VIOLATION',
        error: 'Even-building rule requires selling from the highest-level property in this set first.',
      };
    }
  }

  const isHotelDowngrade = prop.houses === HOTEL_LEVEL;
  if (isHotelDowngrade && state.settings.limitedSupply) {
    const { housesRemaining } = getLiveSupply(state);
    if (housesRemaining < MAX_HOUSES_BEFORE_HOTEL) {
      return {
        valid: false,
        code: 'SUPPLY_EXHAUSTED',
        error: `Bank needs 4 houses available to downgrade a hotel (currently ${housesRemaining}/32).`,
      };
    }
  }

  const baseCost = isHotelDowngrade ? tile.hotelCost : tile.houseCost;
  const refund = Math.floor(baseCost / 2);
  return { valid: true, refund, isHotelDowngrade };
}

export function getPlayerBuildingCounts(
  state: GameState,
  playerId: string,
): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== playerId) continue;
    if (prop.houses === HOTEL_LEVEL) {
      hotels += 1;
    } else if (prop.houses > 0) {
      houses += prop.houses;
    }
  }
  return { houses, hotels };
}
