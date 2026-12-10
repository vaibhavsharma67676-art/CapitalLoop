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

export function getDirectHotelUpgradeCost(tile: StreetTile, currentHouses: number): number {
  const clamped = Math.max(0, Math.min(MAX_HOUSES_BEFORE_HOTEL, Math.floor(currentHouses)));
  const remainingHouseSteps = MAX_HOUSES_BEFORE_HOTEL - clamped;
  return remainingHouseSteps * tile.houseCost + tile.hotelCost;
}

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

  // Full property set required (individual or pooled with teammates in TEAM mode)
  if (!ownsFullColorSet(state, playerId, tile.colorGroup)) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error:
        state.settings.gameMode === 'TEAM'
          ? 'Your team must own all properties in this set before building houses or hotels.'
          : 'Own all properties in this set before building houses or hotels.',
    };
  }

  if (prop.mortgaged || groupHasMortgagedProperty(state, tile.colorGroup)) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error: 'Unmortgage all properties in this set before building.',
    };
  }

  if (prop.houses >= HOTEL_LEVEL) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error: 'This property already has a hotel.',
    };
  }

  if (state.settings.evenBuilding) {
    const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
    // In TEAM mode, apply even-building across the player's own properties in the shared set
    // so teammates never deadlock each other.
    const relevantTiles =
      state.settings.gameMode === 'TEAM'
        ? groupTiles.filter((t) => state.properties[t.id]?.ownerId === playerId)
        : groupTiles;
    const minLevel = Math.min(...relevantTiles.map((t) => state.properties[t.id]?.houses ?? 0));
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
 * Validates 1-click direct Hotel construction once the player (or their team in TEAM mode)
 * owns the complete property set.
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

  if (!ownsFullColorSet(state, playerId, tile.colorGroup)) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error:
        state.settings.gameMode === 'TEAM'
          ? 'Your team must own all properties in this set before building a hotel.'
          : 'Own all properties in this set before building a hotel.',
    };
  }

  if (prop.mortgaged || groupHasMortgagedProperty(state, tile.colorGroup)) {
    return {
      valid: false,
      code: 'RULE_VIOLATION',
      error: 'Unmortgage all properties in this set before building a hotel.',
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
    const relevantTiles =
      state.settings.gameMode === 'TEAM'
        ? groupTiles.filter((t) => state.properties[t.id]?.ownerId === playerId)
        : groupTiles;
    const maxLevel = Math.max(...relevantTiles.map((t) => state.properties[t.id]?.houses ?? 0));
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
