import {
  BANK_LOAN_CONFIG,
  getColorGroupTiles,
  getDirectHotelUpgradeCost,
  getEligibleMortgageOptions,
  getLoanPayoffInfo,
  getTileById,
  getTransitTiles,
  getUnmortgageCost,
  HOTEL_LEVEL,
  isPurchasableTile,
  JAIL_BAIL_AMOUNT,
  MAX_HOUSES_BEFORE_HOTEL,
  type BotDifficulty,
  type ClientGameState,
  type ColorGroup,
  type CreditRating,
  type GameAction,
  type PlayerGameState,
  type TradeOffer,
  type TradeOfferItem,
} from '@capitalloop/shared';

interface DifficultyProfile {
  minCashReserve: number;
  buyThresholdRatio: number;
  allowMortgageForPurchase: boolean;
  auctionMaxMultiplier: number;
  buildReserve: number;
  unmortgageReserve: number;
  tradeAcceptMargin: number;
  proposeTradeEnabled: boolean;
  payBailEarly: boolean;
}

const DIFFICULTY_PROFILES: Record<BotDifficulty, DifficultyProfile> = {
  EASY: {
    minCashReserve: 260,
    buyThresholdRatio: 0.72,
    allowMortgageForPurchase: false,
    auctionMaxMultiplier: 0.75,
    buildReserve: 450,
    unmortgageReserve: 500,
    tradeAcceptMargin: 0.85,
    proposeTradeEnabled: false,
    payBailEarly: false,
  },
  MEDIUM: {
    minCashReserve: 160,
    buyThresholdRatio: 0.9,
    allowMortgageForPurchase: true,
    auctionMaxMultiplier: 0.95,
    buildReserve: 260,
    unmortgageReserve: 300,
    tradeAcceptMargin: 1.0,
    proposeTradeEnabled: false,
    payBailEarly: true,
  },
  HARD: {
    minCashReserve: 110,
    buyThresholdRatio: 1.05,
    allowMortgageForPurchase: true,
    auctionMaxMultiplier: 1.15,
    buildReserve: 180,
    unmortgageReserve: 220,
    tradeAcceptMargin: 1.08,
    proposeTradeEnabled: true,
    payBailEarly: true,
  },
  EXPERT: {
    minCashReserve: 80,
    buyThresholdRatio: 1.2,
    allowMortgageForPurchase: true,
    auctionMaxMultiplier: 1.28,
    buildReserve: 130,
    unmortgageReserve: 170,
    tradeAcceptMargin: 1.14,
    proposeTradeEnabled: true,
    payBailEarly: true,
  },
};

const ALL_COLOR_GROUPS: readonly ColorGroup[] = [
  'orange',
  'red',
  'yellow',
  'lightBlue',
  'pink',
  'green',
  'darkBlue',
  'brown',
];

const COLOR_GROUP_PRIORITY: Record<ColorGroup, number> = {
  orange: 1.25,
  red: 1.22,
  yellow: 1.16,
  pink: 1.14,
  lightBlue: 1.12,
  darkBlue: 1.12,
  green: 1.08,
  brown: 0.92,
};

const BOT_MAX_PENDING_OUTGOING_TRADES = 2;

function roundToTen(value: number): number {
  return Math.max(0, Math.round(value / 10) * 10);
}

function roundUpToTen(value: number): number {
  return Math.max(0, Math.ceil(value / 10) * 10);
}

function roundUpToFifty(value: number): number {
  return Math.max(
    BANK_LOAN_CONFIG.minAmount,
    Math.ceil(value / BANK_LOAN_CONFIG.amountStep) * BANK_LOAN_CONFIG.amountStep,
  );
}

function getProfile(player: PlayerGameState): DifficultyProfile {
  return DIFFICULTY_PROFILES[player.botDifficulty ?? 'MEDIUM'];
}

function isPropertyCollateral(state: ClientGameState, tileId: number): boolean {
  for (const p of Object.values(state.players)) {
    if (!p.isBankrupt && p.activeLoan?.collateralTileId === tileId) return true;
  }
  return false;
}

function ownsFullSet(state: ClientGameState, playerId: string, group: ColorGroup): boolean {
  const tiles = getColorGroupTiles(state.settings.mapId, group);
  return tiles.length > 0 && tiles.every((t) => state.properties[t.id]?.ownerId === playerId);
}

function groupHasMortgaged(state: ClientGameState, group: ColorGroup): boolean {
  const tiles = getColorGroupTiles(state.settings.mapId, group);
  return tiles.some((t) => state.properties[t.id]?.mortgaged === true);
}

function groupHasBuildings(state: ClientGameState, group: ColorGroup): boolean {
  const tiles = getColorGroupTiles(state.settings.mapId, group);
  return tiles.some((t) => (state.properties[t.id]?.houses ?? 0) > 0);
}

function countOwnedInGroup(state: ClientGameState, playerId: string, group: ColorGroup): number {
  const tiles = getColorGroupTiles(state.settings.mapId, group);
  return tiles.filter((t) => state.properties[t.id]?.ownerId === playerId).length;
}

function countBuiltStreetsOnBoard(state: ClientGameState): number {
  let built = 0;
  for (const prop of Object.values(state.properties)) {
    if (prop.houses > 0) built += 1;
  }
  return built;
}

function getNetTileBaseValue(state: ClientGameState, tileId: number): number {
  const tile = getTileById(state.settings.mapId, tileId);
  if (!isPurchasableTile(tile)) return 0;
  const prop = state.properties[tileId];
  if (prop?.mortgaged) {
    const unmortgageCost = getUnmortgageCost(tile, state.settings.mortgageInterestPercent);
    return Math.max(25, tile.price - unmortgageCost);
  }
  return tile.price;
}

function getSimulatedOwner(
  state: ClientGameState,
  tileId: number,
  overrides?: ReadonlyMap<number, string>,
): string | null {
  if (overrides?.has(tileId)) {
    return overrides.get(tileId) ?? null;
  }
  return state.properties[tileId]?.ownerId ?? null;
}

function evaluatePlayerPortfolio(
  state: ClientGameState,
  playerId: string,
  overrides?: ReadonlyMap<number, string>,
): { score: number; monopolies: number } {
  let score = 0;
  let monopolies = 0;

  for (const group of ALL_COLOR_GROUPS) {
    const tiles = getColorGroupTiles(state.settings.mapId, group);
    if (tiles.length === 0) continue;

    let ownedCount = 0;
    let groupBase = 0;
    for (const tile of tiles) {
      if (getSimulatedOwner(state, tile.id, overrides) === playerId) {
        ownedCount += 1;
        groupBase += getNetTileBaseValue(state, tile.id);
      }
    }

    if (ownedCount === 0) continue;

    const priority = COLOR_GROUP_PRIORITY[group];
    if (ownedCount === tiles.length) {
      monopolies += 1;
      score += groupBase * 2.1 * priority;
    } else if (ownedCount === tiles.length - 1 && tiles.length > 1) {
      score += groupBase * 1.25 * priority;
    } else {
      score += groupBase;
    }
  }

  const transits = getTransitTiles(state.settings.mapId);
  const transitOwned = transits.filter(
    (t) => getSimulatedOwner(state, t.id, overrides) === playerId,
  );
  if (transitOwned.length > 0) {
    const transitMultiplier =
      transitOwned.length >= 4
        ? 1.6
        : transitOwned.length === 3
          ? 1.35
          : transitOwned.length === 2
            ? 1.15
            : 1.0;
    const transitBase = transitOwned.reduce(
      (sum, t) => sum + getNetTileBaseValue(state, t.id),
      0,
    );
    score += transitBase * transitMultiplier;
  }

  let utilityCount = 0;
  let utilityBase = 0;
  for (const prop of Object.values(state.properties)) {
    if (getSimulatedOwner(state, prop.tileId, overrides) !== playerId) continue;
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (isPurchasableTile(tile) && tile.type !== 'STREET' && tile.type !== 'TRANSIT') {
      utilityCount += 1;
      utilityBase += getNetTileBaseValue(state, prop.tileId);
    }
  }
  if (utilityCount > 0) {
    score += utilityBase * (utilityCount >= 2 ? 1.2 : 0.92);
  }

  return { score: Math.round(score), monopolies };
}

function isPropertyStrategic(state: ClientGameState, botId: string, tileId: number): boolean {
  const tile = getTileById(state.settings.mapId, tileId);
  if (tile.type === 'STREET') {
    const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
    const myCount = countOwnedInGroup(state, botId, tile.colorGroup);
    if (myCount >= groupTiles.length - 1) return true;
    for (const otherId of state.turnOrder) {
      if (otherId === botId) continue;
      const other = state.players[otherId];
      if (!other || other.isBankrupt) continue;
      if (countOwnedInGroup(state, otherId, tile.colorGroup) >= groupTiles.length - 1) {
        return true;
      }
    }
  }
  if (tile.type === 'TRANSIT') {
    const airports = getTransitTiles(state.settings.mapId);
    const owned = airports.filter((a) => state.properties[a.id]?.ownerId === botId).length;
    if (owned >= 2) return true;
  }
  return false;
}

function evaluatePropertyValue(
  state: ClientGameState,
  botId: string,
  tileId: number,
  profile: DifficultyProfile,
): number {
  const tile = getTileById(state.settings.mapId, tileId);
  if (!isPurchasableTile(tile)) return 0;

  let multiplier = profile.buyThresholdRatio;
  if (tile.type === 'STREET') {
    const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
    const myCount = countOwnedInGroup(state, botId, tile.colorGroup);
    if (myCount >= groupTiles.length - 1) {
      multiplier += 0.35;
    } else if (myCount > 0) {
      multiplier += 0.12;
    }
    for (const otherId of state.turnOrder) {
      if (otherId === botId) continue;
      const other = state.players[otherId];
      if (
        other &&
        !other.isBankrupt &&
        countOwnedInGroup(state, otherId, tile.colorGroup) >= groupTiles.length - 1
      ) {
        multiplier += 0.22;
        break;
      }
    }
  } else if (tile.type === 'TRANSIT') {
    const airports = getTransitTiles(state.settings.mapId);
    const owned = airports.filter((a) => state.properties[a.id]?.ownerId === botId).length;
    multiplier += owned * 0.14;
  }

  return Math.round(tile.price * multiplier);
}

function pickBestBuildingToSell(state: ClientGameState, botId: string): number | null {
  let bestTileId: number | null = null;
  let lowestCost = Number.POSITIVE_INFINITY;

  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== botId || prop.houses <= 0) continue;
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (tile.type !== 'STREET') continue;

    if (state.settings.evenBuilding) {
      const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
      const maxH = Math.max(...groupTiles.map((t) => state.properties[t.id]?.houses ?? 0));
      if (prop.houses < maxH) continue;
    }
    if (
      prop.houses === HOTEL_LEVEL &&
      state.settings.limitedSupply &&
      state.bankHousesRemaining < MAX_HOUSES_BEFORE_HOTEL
    ) {
      continue;
    }

    if (tile.houseCost < lowestCost) {
      lowestCost = tile.houseCost;
      bestTileId = prop.tileId;
    }
  }
  return bestTileId;
}

function pickBestMortgageCandidate(
  state: ClientGameState,
  botId: string,
  excludeColorGroup?: ColorGroup,
): number | null {
  const options = getEligibleMortgageOptions(state, botId).filter(
    (opt) => !isPropertyCollateral(state, opt.tileId),
  );
  if (options.length === 0) return null;

  const scored = options
    .filter(
      (opt) =>
        !(excludeColorGroup && opt.tile.type === 'STREET' && opt.tile.colorGroup === excludeColorGroup),
    )
    .map((opt) => {
      let penalty = 0;
      if (opt.tile.type === 'STREET') {
        if (ownsFullSet(state, botId, opt.tile.colorGroup)) penalty += 1000;
        penalty += countOwnedInGroup(state, botId, opt.tile.colorGroup) * 100;
      } else if (opt.tile.type === 'TRANSIT') {
        penalty += 150;
      }
      return { tileId: opt.tileId, score: penalty + opt.mortgageValue };
    })
    .sort((a, b) => a.score - b.score);

  return scored[0]?.tileId ?? options[0]?.tileId ?? null;
}

function pickBestCollateralCandidate(
  state: ClientGameState,
  botId: string,
  excludeColorGroup?: ColorGroup,
): number | null {
  const candidates: Array<{ tileId: number; score: number }> = [];

  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== botId || prop.mortgaged || prop.houses > 0) continue;
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (!isPurchasableTile(tile)) continue;
    if (tile.type === 'STREET') {
      if (excludeColorGroup && tile.colorGroup === excludeColorGroup) continue;
      if (groupHasBuildings(state, tile.colorGroup)) continue;
    }

    let penalty = tile.price;
    if (tile.type === 'STREET') {
      if (ownsFullSet(state, botId, tile.colorGroup)) penalty += 1200;
      penalty += countOwnedInGroup(state, botId, tile.colorGroup) * 150;
    }
    candidates.push({ tileId: tile.id, score: penalty });
  }

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.tileId ?? null;
}

function maybeTakeSurvivalOrStrategicLoan(
  state: ClientGameState,
  bot: PlayerGameState,
  neededCash: number,
  excludeColorGroup?: ColorGroup,
): GameAction | null {
  if (!state.settings.bankLoansEnabled) return null;
  if (bot.activeLoan) return null;
  if ((bot.loansTakenCount ?? 0) >= BANK_LOAN_CONFIG.maxLoansPerMatch) return null;

  const rating: CreditRating = bot.creditRating ?? 'STANDARD';
  const amountNeeded = roundUpToFifty(neededCash);

  const collateralId = pickBestCollateralCandidate(state, bot.id, excludeColorGroup);
  const maxStandard = BANK_LOAN_CONFIG.maxAmountByCredit[rating].STANDARD;
  if (collateralId !== null && amountNeeded <= maxStandard) {
    return {
      type: 'TAKE_LOAN',
      tier: 'STANDARD',
      amount: Math.min(maxStandard, amountNeeded),
      collateralTileId: collateralId,
    };
  }

  const maxExpress = BANK_LOAN_CONFIG.maxAmountByCredit[rating].EXPRESS;
  if (amountNeeded <= maxExpress) {
    return {
      type: 'TAKE_LOAN',
      tier: 'EXPRESS',
      amount: Math.min(maxExpress, amountNeeded),
      collateralTileId: null,
    };
  }

  return null;
}

function pickBestBuildCandidate(
  state: ClientGameState,
  bot: PlayerGameState,
  profile: DifficultyProfile,
): { type: 'BUILD_HOUSE' | 'BUILD_HOTEL'; tileId: number } | null {
  let bestAction: { type: 'BUILD_HOUSE' | 'BUILD_HOTEL'; tileId: number } | null = null;
  let bestScore = -1;

  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== bot.id || prop.mortgaged || prop.houses >= HOTEL_LEVEL) continue;
    if (isPropertyCollateral(state, prop.tileId)) continue;
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (tile.type !== 'STREET') continue;

    const fullSet = ownsFullSet(state, bot.id, tile.colorGroup);
    if (!fullSet || groupHasMortgaged(state, tile.colorGroup)) continue;

    if (state.settings.evenBuilding) {
      const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
      const minH = Math.min(...groupTiles.map((t) => state.properties[t.id]?.houses ?? 0));
      if (prop.houses > minH) continue;
    }

    const isStepHotel = prop.houses === MAX_HOUSES_BEFORE_HOTEL;
    const stepCost = isStepHotel ? tile.hotelCost : tile.houseCost;

    const canStepSupply =
      !state.settings.limitedSupply ||
      (isStepHotel ? state.bankHotelsRemaining >= 1 : state.bankHousesRemaining >= 1);

    if (canStepSupply && bot.cash - stepCost >= profile.buildReserve) {
      const rentJump =
        prop.houses === 0
          ? tile.rent1House - tile.baseRent
          : prop.houses === 1
            ? tile.rent2Houses - tile.rent1House
            : prop.houses === 2
              ? tile.rent3Houses - tile.rent2Houses
              : prop.houses === 3
                ? tile.rent4Houses - tile.rent3Houses
                : tile.rentHotel - tile.rent4Houses;

      const setBonus = fullSet ? 1.25 : 1.0;
      const score = (rentJump / Math.max(1, stepCost)) * setBonus;
      if (score > bestScore) {
        bestScore = score;
        bestAction = { type: 'BUILD_HOUSE', tileId: tile.id };
      }
    }

    if (
      !state.settings.evenBuilding &&
      prop.houses < MAX_HOUSES_BEFORE_HOTEL &&
      (bot.botDifficulty === 'HARD' || bot.botDifficulty === 'EXPERT')
    ) {
      const directHotelCost = getDirectHotelUpgradeCost(tile, prop.houses);
      const canHotelSupply = !state.settings.limitedSupply || state.bankHotelsRemaining >= 1;
      if (canHotelSupply && bot.cash - directHotelCost >= profile.buildReserve + 220) {
        const currentRent =
          prop.houses === 0
            ? tile.baseRent
            : prop.houses === 1
              ? tile.rent1House
              : prop.houses === 2
                ? tile.rent2Houses
                : tile.rent3Houses;
        const hotelScore =
          ((tile.rentHotel - currentRent) / Math.max(1, directHotelCost)) * 1.15;
        if (hotelScore > bestScore) {
          bestScore = hotelScore;
          bestAction = { type: 'BUILD_HOTEL', tileId: tile.id };
        }
      }
    }
  }

  return bestAction;
}

function pickBestUnmortgageCandidate(
  state: ClientGameState,
  bot: PlayerGameState,
  profile: DifficultyProfile,
): number | null {
  if (!state.settings.mortgageEnabled) return null;

  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== bot.id || !prop.mortgaged) continue;
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (!isPurchasableTile(tile)) continue;
    const cost = getUnmortgageCost(tile, state.settings.mortgageInterestPercent);
    if (bot.cash - cost >= profile.unmortgageReserve) {
      return tile.id;
    }
  }
  return null;
}

interface TradeEvaluationMetrics {
  accepted: boolean;
  isTeammate: boolean;
  botGainsMonopoly: boolean;
  botLosesMonopoly: boolean;
  oppGainsMonopoly: boolean;
  botNetGain: number;
  requiredGain: number;
  shortfall: number;
}

function evaluateTradeMetricsForBot(
  state: ClientGameState,
  bot: PlayerGameState,
  proposer: PlayerGameState,
  offeredToBot: TradeOfferItem,
  requestedFromBot: TradeOfferItem,
  profile: DifficultyProfile,
): TradeEvaluationMetrics {
  const isTeammate =
    state.settings.gameMode === 'TEAM' &&
    Boolean(bot.teamId && proposer.teamId && bot.teamId === proposer.teamId);

  const netCashToBot = offeredToBot.cash - requestedFromBot.cash;
  const offersNothing =
    offeredToBot.cash === 0 &&
    offeredToBot.propertyIds.length === 0 &&
    offeredToBot.jailFreeCards === 0;
  const requestsSomething =
    requestedFromBot.cash > 0 ||
    requestedFromBot.propertyIds.length > 0 ||
    requestedFromBot.jailFreeCards > 0;

  const overrides = new Map<number, string>();
  for (const tid of offeredToBot.propertyIds) {
    overrides.set(tid, bot.id);
  }
  for (const tid of requestedFromBot.propertyIds) {
    overrides.set(tid, proposer.id);
  }

  const botBefore = evaluatePlayerPortfolio(state, bot.id);
  const botAfter = evaluatePlayerPortfolio(state, bot.id, overrides);
  const oppBefore = evaluatePlayerPortfolio(state, proposer.id);
  const oppAfter = evaluatePlayerPortfolio(state, proposer.id, overrides);

  const botGainsMonopoly = botAfter.monopolies > botBefore.monopolies;
  const botLosesMonopoly = botAfter.monopolies < botBefore.monopolies;
  const oppGainsMonopoly = oppAfter.monopolies > oppBefore.monopolies;

  const jailCardVal = countBuiltStreetsOnBoard(state) >= 4 ? 65 : 50;
  const netJailValueToBot =
    (offeredToBot.jailFreeCards - requestedFromBot.jailFreeCards) * jailCardVal;

  const cashWeight =
    netCashToBot > 0 && bot.cash < profile.minCashReserve * 1.4
      ? 1.18
      : netCashToBot > 0 && bot.cash > 950
        ? 0.95
        : 1.0;

  const botPropDelta = botAfter.score - botBefore.score;
  const oppPropDelta = oppAfter.score - oppBefore.score;

  const botNetGain = Math.round(botPropDelta + netCashToBot * cashWeight + netJailValueToBot);
  const oppNetGain = Math.round(oppPropDelta - netCashToBot - netJailValueToBot);

  if (!isTeammate && offersNothing && requestsSomething) {
    return {
      accepted: false,
      isTeammate,
      botGainsMonopoly,
      botLosesMonopoly,
      oppGainsMonopoly,
      botNetGain,
      requiredGain: Math.max(80, Math.abs(botNetGain)),
      shortfall: Math.max(80, Math.abs(botNetGain) + 40),
    };
  }

  if (requestedFromBot.cash > 0) {
    const minRemaining = botGainsMonopoly
      ? Math.min(60, profile.minCashReserve)
      : Math.min(90, profile.minCashReserve);
    if (bot.cash + netCashToBot < minRemaining) {
      const cashDeficit = minRemaining - (bot.cash + netCashToBot);
      return {
        accepted: false,
        isTeammate,
        botGainsMonopoly,
        botLosesMonopoly,
        oppGainsMonopoly,
        botNetGain,
        requiredGain: Math.max(0, botNetGain + cashDeficit),
        shortfall: Math.max(20, cashDeficit),
      };
    }
  }

  if (isTeammate) {
    const accepted = !(botLosesMonopoly && !oppGainsMonopoly);
    return {
      accepted,
      isTeammate,
      botGainsMonopoly,
      botLosesMonopoly,
      oppGainsMonopoly,
      botNetGain,
      requiredGain: 0,
      shortfall: accepted ? 0 : 200,
    };
  }

  let requiredGain: number;
  let accepted: boolean;

  if (botLosesMonopoly) {
    requiredGain = Math.max(340, Math.round(oppNetGain * 0.9));
    accepted = botNetGain >= requiredGain;
  } else if (oppGainsMonopoly && !botGainsMonopoly) {
    if (bot.botDifficulty === 'EASY') {
      requiredGain = 60;
    } else if (bot.botDifficulty === 'MEDIUM') {
      requiredGain = Math.max(110, Math.round(oppPropDelta * 0.24));
    } else {
      requiredGain = Math.max(160, Math.round(oppPropDelta * 0.36));
    }
    accepted = botNetGain >= requiredGain;
  } else if (botGainsMonopoly && oppGainsMonopoly) {
    if (bot.botDifficulty === 'EASY') {
      requiredGain = -40;
      accepted = botNetGain >= requiredGain;
    } else {
      requiredGain = Math.max(30, Math.round((oppNetGain - 140) / 1.45));
      accepted = botNetGain >= 30 && oppNetGain <= botNetGain * 1.45 + 140;
    }
  } else {
    const tradeScale = Math.max(
      100,
      Math.abs(botPropDelta) +
        offeredToBot.cash +
        requestedFromBot.cash +
        (offeredToBot.jailFreeCards + requestedFromBot.jailFreeCards) * jailCardVal,
    );
    const baseProfit = Math.round(tradeScale * (profile.tradeAcceptMargin - 1));
    requiredGain = botGainsMonopoly ? Math.max(0, Math.round(baseProfit * 0.5)) : baseProfit;
    accepted = botNetGain >= requiredGain;
  }

  return {
    accepted,
    isTeammate,
    botGainsMonopoly,
    botLosesMonopoly,
    oppGainsMonopoly,
    botNetGain,
    requiredGain,
    shortfall: Math.max(0, requiredGain - botNetGain),
  };
}

function getTradeCounterDepth(state: ClientGameState, trade: TradeOffer): number {
  let depth = 0;
  let current: TradeOffer | undefined = trade;
  const visited = new Set<string>();
  while (current?.parentTradeId && !visited.has(current.id)) {
    visited.add(current.id);
    depth += 1;
    current = state.trades.find((t) => t.id === current!.parentTradeId);
  }
  return depth;
}

function computeRawBundleValue(state: ClientGameState, item: TradeOfferItem): number {
  let total = item.cash + item.jailFreeCards * 50;
  for (const tid of item.propertyIds) {
    total += getNetTileBaseValue(state, tid);
  }
  return total;
}

function isTileTradableByOwner(state: ClientGameState, ownerId: string, tileId: number): boolean {
  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== ownerId || prop.houses > 0) return false;
  if (isPropertyCollateral(state, tileId)) return false;
  const tile = getTileById(state.settings.mapId, tileId);
  if (!isPurchasableTile(tile)) return false;
  if (tile.type === 'STREET' && groupHasBuildings(state, tile.colorGroup)) return false;
  return true;
}

function isSameTradeItem(a: TradeOfferItem, b: TradeOfferItem): boolean {
  if (a.cash !== b.cash || a.jailFreeCards !== b.jailFreeCards) return false;
  if (a.propertyIds.length !== b.propertyIds.length) return false;
  const sortedA = [...a.propertyIds].sort((x, y) => x - y);
  const sortedB = [...b.propertyIds].sort((x, y) => x - y);
  return sortedA.every((val, idx) => val === sortedB[idx]);
}

function collectStreetColorGroups(state: ClientGameState, tileIds: readonly number[]): Set<ColorGroup> {
  const groups = new Set<ColorGroup>();
  for (const tid of tileIds) {
    const tile = getTileById(state.settings.mapId, tid);
    if (tile.type === 'STREET') {
      groups.add(tile.colorGroup);
    }
  }
  return groups;
}

function isCounterPayloadValid(
  state: ClientGameState,
  bot: PlayerGameState,
  opponent: PlayerGameState,
  botOffers: TradeOfferItem,
  botRequests: TradeOfferItem,
  original: TradeOffer,
): boolean {
  const botEmpty =
    botOffers.cash === 0 &&
    botOffers.propertyIds.length === 0 &&
    botOffers.jailFreeCards === 0;
  const oppEmpty =
    botRequests.cash === 0 &&
    botRequests.propertyIds.length === 0 &&
    botRequests.jailFreeCards === 0;
  if (botEmpty && oppEmpty) return false;

  // Must actually differ from the incoming trade
  if (
    isSameTradeItem(botOffers, original.requested) &&
    isSameTradeItem(botRequests, original.offered)
  ) {
    return false;
  }

  // Same-Set Lock: never trade one street of a color group for another street of the exact same color group
  const botOfferGroups = collectStreetColorGroups(state, botOffers.propertyIds);
  const botRequestGroups = collectStreetColorGroups(state, botRequests.propertyIds);
  for (const g of botOfferGroups) {
    if (botRequestGroups.has(g)) return false;
  }

  if (
    !Number.isInteger(botOffers.cash) ||
    botOffers.cash < 0 ||
    botOffers.cash > bot.cash ||
    !Number.isInteger(botRequests.cash) ||
    botRequests.cash < 0 ||
    botRequests.cash > opponent.cash
  ) {
    return false;
  }

  if (
    botOffers.jailFreeCards < 0 ||
    botOffers.jailFreeCards > bot.jailFreeCards ||
    botRequests.jailFreeCards < 0 ||
    botRequests.jailFreeCards > opponent.jailFreeCards
  ) {
    return false;
  }

  const isTeammate =
    state.settings.gameMode === 'TEAM' &&
    Boolean(bot.teamId && opponent.teamId && bot.teamId === opponent.teamId);
  if (isTeammate && botOffers.cash > 0 && bot.activeLoan) {
    return false;
  }

  if (new Set(botOffers.propertyIds).size !== botOffers.propertyIds.length) return false;
  if (new Set(botRequests.propertyIds).size !== botRequests.propertyIds.length) return false;

  for (const tid of botOffers.propertyIds) {
    if (!isTileTradableByOwner(state, bot.id, tid)) return false;
  }
  for (const tid of botRequests.propertyIds) {
    if (!isTileTradableByOwner(state, opponent.id, tid)) return false;
  }

  return true;
}

function buildBotCounterOffer(
  state: ClientGameState,
  bot: PlayerGameState,
  incoming: TradeOffer,
  profile: DifficultyProfile,
  initialMetrics: TradeEvaluationMetrics,
): GameAction | null {
  if (!state.settings.tradingEnabled) return null;
  if (initialMetrics.isTeammate) return null;

  const opponent = state.players[incoming.proposerId];
  if (!opponent || opponent.isBankrupt) return null;

  // Prevent infinite counteroffer loops (humans max 2 rounds, bots never counter-loop bots)
  const depth = getTradeCounterDepth(state, incoming);
  const maxCounterDepth = opponent.isBot ? 0 : 2;
  if (depth > maxCounterDepth) return null;

  const activeByBot = state.trades.filter(
    (t) => t.proposerId === bot.id && t.status === 'PENDING',
  ).length;
  if (activeByBot >= BOT_MAX_PENDING_OUTGOING_TRADES) return null;

  // Reject pure free-handout begs or insulting lowballs (<35% raw value)
  const rawOfferedToBot = computeRawBundleValue(state, incoming.offered);
  const rawRequestedFromBot = computeRawBundleValue(state, incoming.requested);
  if (rawOfferedToBot <= 0) return null;
  if (rawRequestedFromBot > 0 && rawOfferedToBot < rawRequestedFromBot * 0.35) {
    return null;
  }

  // Never negotiate away an already completed monopoly
  if (initialMetrics.botLosesMonopoly && incoming.requested.propertyIds.length <= 1) {
    return null;
  }

  const baseBotOffers: TradeOfferItem = {
    cash: incoming.requested.cash,
    propertyIds: [...incoming.requested.propertyIds],
    jailFreeCards: incoming.requested.jailFreeCards,
  };
  const baseBotRequests: TradeOfferItem = {
    cash: incoming.offered.cash,
    propertyIds: [...incoming.offered.propertyIds],
    jailFreeCards: incoming.offered.jailFreeCards,
  };

  // Same-Set Lock: track every color group the bot is giving away so we NEVER request it back
  const botOfferedColorGroups = collectStreetColorGroups(state, baseBotOffers.propertyIds);

  const evaluateCandidate = (botOffers: TradeOfferItem, botRequests: TradeOfferItem): boolean => {
    if (!isCounterPayloadValid(state, bot, opponent, botOffers, botRequests, incoming)) {
      return false;
    }
    const check = evaluateTradeMetricsForBot(
      state,
      bot,
      opponent,
      botRequests,
      botOffers,
      profile,
    );
    return check.accepted;
  };

  // Strategy 0 (Mutual Monopoly Swap): if opponent gains a monopoly from bot's property,
  // check if opponent holds a tile from a DIFFERENT color group that completes bot's monopoly!
  if (!initialMetrics.botLosesMonopoly && initialMetrics.oppGainsMonopoly) {
    for (const prop of Object.values(state.properties)) {
      if (prop.ownerId !== opponent.id) continue;
      if (baseBotRequests.propertyIds.includes(prop.tileId)) continue;
      if (!isTileTradableByOwner(state, opponent.id, prop.tileId)) continue;

      const tile = getTileById(state.settings.mapId, prop.tileId);
      if (tile.type !== 'STREET') continue;
      if (botOfferedColorGroups.has(tile.colorGroup)) continue;
      if (ownsFullSet(state, opponent.id, tile.colorGroup)) continue;

      const groupLen = getColorGroupTiles(state.settings.mapId, tile.colorGroup).length;
      const botCountAfterGive = countOwnedInGroup(state, bot.id, tile.colorGroup);
      if (botCountAfterGive !== groupLen - 1) continue;

      // Balanced cash swap for mutual monopoly completion
      const botOffers: TradeOfferItem = { ...baseBotOffers, cash: baseBotOffers.cash };
      const botRequests: TradeOfferItem = {
        ...baseBotRequests,
        propertyIds: [...baseBotRequests.propertyIds, tile.id],
        cash: 0,
      };

      const rawMetrics = evaluateTradeMetricsForBot(
        state,
        bot,
        opponent,
        botRequests,
        botOffers,
        profile,
      );

      if (rawMetrics.accepted && evaluateCandidate(botOffers, botRequests)) {
        return {
          type: 'COUNTER_TRADE',
          tradeId: incoming.id,
          offered: botOffers,
          requested: botRequests,
        };
      }

      if (!rawMetrics.accepted && rawMetrics.shortfall > 0) {
        const askCash = roundUpToTen(rawMetrics.shortfall + 10);
        if (askCash <= opponent.cash) {
          const reqWithCash: TradeOfferItem = { ...botRequests, cash: askCash };
          if (evaluateCandidate(botOffers, reqWithCash)) {
            return {
              type: 'COUNTER_TRADE',
              tradeId: incoming.id,
              offered: botOffers,
              requested: reqWithCash,
            };
          }
        }
      }
    }
  }

  // Strategy A: Clean Cash Adjustment (respects opponent's intent when buying with cash)
  if (!initialMetrics.botLosesMonopoly) {
    const needed = roundUpToTen(Math.max(20, initialMetrics.shortfall + 10));
    const cashReducedFromBot = Math.min(baseBotOffers.cash, needed);
    const remainingGap = Math.max(0, needed - cashReducedFromBot);

    const desiredOppCash = roundUpToTen(baseBotRequests.cash + remainingGap);
    // Keep counter cash realistic (not absurdly over 2.6x raw property value)
    const maxReasonableCash =
      rawRequestedFromBot > 0 ? Math.round(rawRequestedFromBot * 2.6) : opponent.cash;

    if (desiredOppCash <= opponent.cash && desiredOppCash <= maxReasonableCash) {
      const botOffers: TradeOfferItem = {
        ...baseBotOffers,
        cash: Math.max(0, baseBotOffers.cash - cashReducedFromBot),
      };
      const botRequests: TradeOfferItem = {
        ...baseBotRequests,
        cash: desiredOppCash,
      };
      if (evaluateCandidate(botOffers, botRequests)) {
        return {
          type: 'COUNTER_TRADE',
          tradeId: incoming.id,
          offered: botOffers,
          requested: botRequests,
        };
      }
    }
  }

  // Strategy B: Ask for a useful spare property from a DIFFERENT color group + rebalance cash fairly
  if (!initialMetrics.botLosesMonopoly) {
    const oppTradableTiles = Object.values(state.properties)
      .filter(
        (p) =>
          p.ownerId === opponent.id &&
          !baseBotRequests.propertyIds.includes(p.tileId) &&
          isTileTradableByOwner(state, opponent.id, p.tileId),
      )
      .map((p) => {
        const tile = getTileById(state.settings.mapId, p.tileId);
        let relevance = getNetTileBaseValue(state, p.tileId);
        if (tile.type === 'STREET') {
          // STRICT SAME-SET LOCK: never request another street from a color group bot is giving away
          if (botOfferedColorGroups.has(tile.colorGroup)) return null;
          // Never demand a tile that breaks opponent's existing completed monopoly
          if (ownsFullSet(state, opponent.id, tile.colorGroup)) return null;

          const groupLen = getColorGroupTiles(state.settings.mapId, tile.colorGroup).length;
          const botCount = countOwnedInGroup(state, bot.id, tile.colorGroup);
          const oppCount = countOwnedInGroup(state, opponent.id, tile.colorGroup);

          if (botCount >= groupLen - 1) {
            relevance += 550;
          } else if (botCount > 0) {
            relevance += 200;
          } else if (oppCount >= groupLen - 1) {
            // Avoid randomly poaching opponent's near-complete set if bot has 0 in it
            relevance -= 180;
          }
        } else if (tile.type === 'TRANSIT') {
          const botAirports = getTransitTiles(state.settings.mapId).filter(
            (t) => state.properties[t.id]?.ownerId === bot.id,
          ).length;
          relevance += botAirports >= 2 ? 160 : 75;
        }
        return { tileId: p.tileId, relevance };
      })
      .filter((entry): entry is { tileId: number; relevance: number } => entry !== null)
      .sort((a, b) => b.relevance - a.relevance);

    for (const candidate of oppTradableTiles.slice(0, 4)) {
      const botOffers: TradeOfferItem = {
        ...baseBotOffers,
        cash: baseBotOffers.cash,
      };
      const botRequests: TradeOfferItem = {
        ...baseBotRequests,
        propertyIds: [...baseBotRequests.propertyIds, candidate.tileId],
        cash: baseBotRequests.cash,
      };

      const metrics = evaluateTradeMetricsForBot(
        state,
        bot,
        opponent,
        botRequests,
        botOffers,
        profile,
      );

      // First try trimming excess cash so the property + cash counter feels fair and human
      if (metrics.accepted && botRequests.cash > 0) {
        const surplus = Math.max(0, metrics.botNetGain - metrics.requiredGain);
        const fairTrim = roundToTen(Math.min(botRequests.cash, surplus));
        if (fairTrim > 0) {
          const balancedReq: TradeOfferItem = {
            ...botRequests,
            cash: Math.max(0, botRequests.cash - fairTrim),
          };
          if (evaluateCandidate(botOffers, balancedReq)) {
            return {
              type: 'COUNTER_TRADE',
              tradeId: incoming.id,
              offered: botOffers,
              requested: balancedReq,
            };
          }
        }
      }

      if (metrics.accepted && evaluateCandidate(botOffers, botRequests)) {
        return {
          type: 'COUNTER_TRADE',
          tradeId: incoming.id,
          offered: botOffers,
          requested: botRequests,
        };
      }

      // If still slightly short, top up with affordable opponent cash
      if (!metrics.accepted && metrics.shortfall > 0) {
        const extraCash = roundUpToTen(metrics.shortfall + 10);
        if (botRequests.cash + extraCash <= opponent.cash) {
          const toppedReq: TradeOfferItem = {
            ...botRequests,
            cash: botRequests.cash + extraCash,
          };
          if (evaluateCandidate(botOffers, toppedReq)) {
            return {
              type: 'COUNTER_TRADE',
              tradeId: incoming.id,
              offered: botOffers,
              requested: toppedReq,
            };
          }
        }
      }
    }
  }

  // Strategy C: If opponent requested 2+ properties from bot, drop the most strategic one
  if (baseBotOffers.propertyIds.length >= 2) {
    const sortedByValue = [...baseBotOffers.propertyIds].sort((a, b) => {
      const aStrat = isPropertyStrategic(state, bot.id, a) ? 1000 : 0;
      const bStrat = isPropertyStrategic(state, bot.id, b) ? 1000 : 0;
      return bStrat + getNetTileBaseValue(state, b) - (aStrat + getNetTileBaseValue(state, a));
    });
    const trimmedProps = sortedByValue.slice(1);
    const botOffers: TradeOfferItem = {
      ...baseBotOffers,
      propertyIds: trimmedProps,
    };
    const botRequests: TradeOfferItem = { ...baseBotRequests };
    if (evaluateCandidate(botOffers, botRequests)) {
      return {
        type: 'COUNTER_TRADE',
        tradeId: incoming.id,
        offered: botOffers,
        requested: botRequests,
      };
    }
  }

  return null;
}

function canOfferTileInTrade(
  state: ClientGameState,
  botId: string,
  tileId: number,
  excludeGroup: ColorGroup,
): boolean {
  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== botId || prop.houses > 0) return false;
  if (isPropertyCollateral(state, tileId)) return false;

  const tile = getTileById(state.settings.mapId, tileId);
  if (!isPurchasableTile(tile)) return false;

  if (tile.type === 'STREET') {
    if (tile.colorGroup === excludeGroup) return false;
    if (groupHasBuildings(state, tile.colorGroup)) return false;
    const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
    const myCount = countOwnedInGroup(state, botId, tile.colorGroup);
    if (myCount >= groupTiles.length || myCount >= groupTiles.length - 1) return false;
  }

  return true;
}

function maybeBuildStrategicTradeProposal(
  state: ClientGameState,
  bot: PlayerGameState,
  profile: DifficultyProfile,
): GameAction | null {
  if (!state.settings.tradingEnabled || !profile.proposeTradeEnabled) return null;
  if (state.turnNumber < 6) return null;

  const hasOpenTrade = state.trades.some(
    (t) => t.status === 'PENDING' && (t.proposerId === bot.id || t.recipientId === bot.id),
  );
  if (hasOpenTrade) return null;

  const totalProposedByBot = state.trades.filter((t) => t.proposerId === bot.id).length;
  if (totalProposedByBot >= 6) return null;

  const botOwnedTileIds = Object.values(state.properties)
    .filter((p) => p.ownerId === bot.id)
    .map((p) => p.tileId);

  interface MissingTarget {
    group: ColorGroup;
    tileId: number;
    tilePrice: number;
    houseCost: number;
    mortgaged: boolean;
    ownerId: string;
    ownerCash: number;
    priority: number;
  }

  const targets: MissingTarget[] = [];
  for (const group of ALL_COLOR_GROUPS) {
    const tiles = getColorGroupTiles(state.settings.mapId, group);
    if (tiles.length === 0 || groupHasBuildings(state, group)) continue;
    const missing = tiles.filter((t) => state.properties[t.id]?.ownerId !== bot.id);
    if (missing.length !== 1) continue;

    const targetTile = missing[0]!;
    if (targetTile.type !== 'STREET') continue;
    if (isPropertyCollateral(state, targetTile.id)) continue;
    const targetProp = state.properties[targetTile.id];
    const targetOwnerId = targetProp?.ownerId;
    if (!targetOwnerId || targetOwnerId === bot.id) continue;

    const owner = state.players[targetOwnerId];
    if (!owner || owner.isBankrupt) continue;

    const alreadyTriedTile = state.trades.some(
      (t) =>
        t.proposerId === bot.id &&
        t.recipientId === targetOwnerId &&
        t.requested.propertyIds.includes(targetTile.id),
    );
    if (alreadyTriedTile) continue;

    const rejectionsFromOwner = state.trades.filter(
      (t) =>
        t.proposerId === bot.id &&
        t.recipientId === targetOwnerId &&
        t.status === 'REJECTED',
    ).length;
    if (rejectionsFromOwner >= 2) continue;

    targets.push({
      group,
      tileId: targetTile.id,
      tilePrice: targetTile.price,
      houseCost: targetTile.houseCost,
      mortgaged: Boolean(targetProp?.mortgaged),
      ownerId: targetOwnerId,
      ownerCash: owner.cash,
      priority: COLOR_GROUP_PRIORITY[group],
    });
  }

  if (targets.length === 0) return null;
  targets.sort((a, b) => b.priority - a.priority);

  // Strategy 1: Win-Win Mutual Monopoly Swap
  for (const target of targets) {
    for (const giveTileId of botOwnedTileIds) {
      if (!canOfferTileInTrade(state, bot.id, giveTileId, target.group)) continue;
      const giveTile = getTileById(state.settings.mapId, giveTileId);
      if (giveTile.type !== 'STREET') continue;

      const giveGroupTiles = getColorGroupTiles(state.settings.mapId, giveTile.colorGroup);
      const ownerCountInGiveGroup = countOwnedInGroup(state, target.ownerId, giveTile.colorGroup);
      if (ownerCountInGiveGroup !== giveGroupTiles.length - 1) continue;

      const targetVal = getNetTileBaseValue(state, target.tileId) * target.priority;
      const giveVal =
        getNetTileBaseValue(state, giveTileId) * COLOR_GROUP_PRIORITY[giveTile.colorGroup];
      const valueDiff = roundToTen(targetVal - giveVal);

      let offerCash = 0;
      let requestCash = 0;
      if (valueDiff > 10) {
        const maxAffordable = roundToTen(Math.max(0, bot.cash - profile.minCashReserve));
        if (maxAffordable < valueDiff * 0.7) continue;
        offerCash = Math.min(valueDiff, maxAffordable);
      } else if (valueDiff < -30) {
        const desiredCash = Math.abs(valueDiff);
        const ownerAffordable = roundToTen(Math.max(0, target.ownerCash - 100));
        requestCash = Math.min(desiredCash, ownerAffordable);
      }

      return {
        type: 'PROPOSE_TRADE',
        recipientId: target.ownerId,
        offered: { cash: offerCash, propertyIds: [giveTileId], jailFreeCards: 0 },
        requested: { cash: requestCash, propertyIds: [target.tileId], jailFreeCards: 0 },
      };
    }
  }

  // Strategy 2: Spare Property + Cash Package Deal
  for (const target of targets) {
    let bestGiveTileId: number | null = null;
    let bestGiveRelevance = -1;

    for (const giveTileId of botOwnedTileIds) {
      if (!canOfferTileInTrade(state, bot.id, giveTileId, target.group)) continue;
      const giveTile = getTileById(state.settings.mapId, giveTileId);
      if (!isPurchasableTile(giveTile)) continue;
      if (giveTile.price > target.tilePrice * 1.15) continue;

      let relevance = 0;
      if (giveTile.type === 'STREET') {
        const ownerCount = countOwnedInGroup(state, target.ownerId, giveTile.colorGroup);
        const groupLen = getColorGroupTiles(state.settings.mapId, giveTile.colorGroup).length;
        if (ownerCount > 0 && ownerCount < groupLen - 1) {
          relevance = 100 + giveTile.price;
        } else if (ownerCount === 0) {
          relevance = 20 + giveTile.price;
        }
      } else if (giveTile.type === 'TRANSIT') {
        relevance = 60 + giveTile.price;
      }

      if (relevance > bestGiveRelevance) {
        bestGiveRelevance = relevance;
        bestGiveTileId = giveTileId;
      }
    }

    if (bestGiveTileId !== null && bestGiveRelevance >= 60) {
      const targetFairPrice = target.mortgaged
        ? Math.round(target.tilePrice * 1.15)
        : Math.round(target.tilePrice * 1.45);
      const giveNetVal = getNetTileBaseValue(state, bestGiveTileId);
      const sweetenerCash = roundToTen(Math.max(30, targetFairPrice - giveNetVal));

      if (bot.cash - sweetenerCash >= profile.minCashReserve) {
        return {
          type: 'PROPOSE_TRADE',
          recipientId: target.ownerId,
          offered: { cash: sweetenerCash, propertyIds: [bestGiveTileId], jailFreeCards: 0 },
          requested: { cash: 0, propertyIds: [target.tileId], jailFreeCards: 0 },
        };
      }
    }
  }

  // Strategy 3: Smart Cash Buyout
  for (const target of targets) {
    const premiumMultiplier = target.mortgaged
      ? 1.25
      : target.ownerCash < 220
        ? 1.35
        : bot.botDifficulty === 'EXPERT'
          ? 1.5
          : 1.42;

    const cashOffer = roundToTen(target.tilePrice * premiumMultiplier);
    const buildBuffer = Math.round(target.houseCost * 0.5);
    if (bot.cash - cashOffer < profile.minCashReserve + buildBuffer) continue;

    return {
      type: 'PROPOSE_TRADE',
      recipientId: target.ownerId,
      offered: { cash: cashOffer, propertyIds: [], jailFreeCards: 0 },
      requested: { cash: 0, propertyIds: [target.tileId], jailFreeCards: 0 },
    };
  }

  return null;
}

export function decideBotTradeResponse(
  state: ClientGameState,
  botId: string,
): GameAction | null {
  if (state.phase === 'AUCTION_ACTIVE' || state.phase === 'GAME_OVER') return null;
  const bot = state.players[botId];
  if (!bot || !bot.isBot || bot.isBankrupt) return null;

  const incoming = state.trades.find(
    (t) => t.status === 'PENDING' && t.recipientId === botId,
  );
  if (!incoming) return null;

  const proposer = state.players[incoming.proposerId];
  if (!proposer || proposer.isBankrupt) {
    return { type: 'REJECT_TRADE', tradeId: incoming.id };
  }

  const profile = getProfile(bot);
  const metrics = evaluateTradeMetricsForBot(
    state,
    bot,
    proposer,
    incoming.offered,
    incoming.requested,
    profile,
  );

  if (metrics.accepted) {
    return { type: 'ACCEPT_TRADE', tradeId: incoming.id };
  }

  const counterAction = buildBotCounterOffer(state, bot, incoming, profile, metrics);
  if (counterAction) {
    return counterAction;
  }

  return { type: 'REJECT_TRADE', tradeId: incoming.id };
}

export function decideBotAuctionAction(
  state: ClientGameState,
  botId: string,
): GameAction | null {
  if (state.phase !== 'AUCTION_ACTIVE' || !state.activeAuction) return null;
  const auction = state.activeAuction;
  const bot = state.players[botId];
  if (!bot || !bot.isBot || bot.isBankrupt) return null;
  if (!auction.eligiblePlayerIds.includes(botId)) return null;
  if (auction.passedPlayerIds.includes(botId)) return null;
  if (auction.highestBidderId === botId) return null;

  const profile = getProfile(bot);
  const baseValuation = evaluatePropertyValue(state, botId, auction.tileId, profile);
  const maxBid = Math.min(
    Math.max(0, bot.cash - Math.floor(profile.minCashReserve * 0.6)),
    Math.round(baseValuation * profile.auctionMaxMultiplier),
  );

  const increment = auction.currentBid < 50 ? 10 : auction.currentBid < 150 ? 15 : 20;
  const nextBid = Math.min(maxBid, Math.max(auction.currentBid + 1, auction.currentBid + increment));

  if (nextBid > auction.currentBid && nextBid <= bot.cash && nextBid <= maxBid) {
    return { type: 'PLACE_BID', amount: nextBid };
  }

  return { type: 'PASS_AUCTION' };
}

export function decideBotAction(
  state: ClientGameState,
  botId: string,
): GameAction | null {
  if (state.phase === 'GAME_OVER') return null;

  const bot = state.players[botId];
  if (!bot || !bot.isBot || bot.isBankrupt) return null;
  const profile = getProfile(bot);

  if (state.phase === 'AUCTION_ACTIVE') {
    return decideBotAuctionAction(state, botId);
  }

  if (state.phase === 'DEBT_RESOLUTION' && state.pendingDebt) {
    if (state.pendingDebt.debtorId !== botId) return null;
    if (bot.cash >= state.pendingDebt.amount) {
      return { type: 'PAY_DEBT' };
    }
    const sellTile = pickBestBuildingToSell(state, botId);
    if (sellTile !== null) {
      return { type: 'SELL_HOUSE', tileId: sellTile };
    }
    const mortgageTile = pickBestMortgageCandidate(state, botId);
    if (mortgageTile !== null) {
      return { type: 'MORTGAGE_PROPERTY', tileId: mortgageTile };
    }
    const shortfall = state.pendingDebt.amount - bot.cash;
    const survivalLoan = maybeTakeSurvivalOrStrategicLoan(state, bot, shortfall);
    if (survivalLoan !== null) {
      return survivalLoan;
    }
    return { type: 'DECLARE_BANKRUPTCY' };
  }

  const currentPlayerId = state.turnOrder[state.currentPlayerIndex];
  if (currentPlayerId !== botId) return null;

  switch (state.phase) {
    case 'WAITING_FOR_ROLL': {
      if (bot.inJail) {
        if (bot.jailFreeCards > 0) {
          return { type: 'USE_JAIL_CARD' };
        }
        const unownedCount = Object.values(state.properties).filter(
          (p) => p.ownerId === null,
        ).length;
        const wantOutFast = unownedCount > 8 || (profile.payBailEarly && state.turnNumber < 16);
        if (wantOutFast && bot.cash >= JAIL_BAIL_AMOUNT + profile.minCashReserve) {
          return { type: 'PAY_JAIL_BAIL' };
        }
      }
      return { type: 'ROLL_DICE' };
    }

    case 'CARD_REVEAL': {
      if (state.pendingCard?.drawnByPlayerId === botId) {
        return { type: 'ACKNOWLEDGE_CARD' };
      }
      return null;
    }

    case 'TAX_DECISION': {
      if (!state.pendingTax || state.pendingTax.playerId !== botId) return null;
      if (bot.botDifficulty === 'EASY') {
        return { type: 'CHOOSE_TAX_OPTION', choice: 'FLAT' };
      }
      const choice =
        state.pendingTax.percentAmount <= state.pendingTax.flatAmount ? 'PERCENT' : 'FLAT';
      return { type: 'CHOOSE_TAX_OPTION', choice };
    }

    case 'AWAITING_BUY_DECISION': {
      if (state.pendingPurchaseTileId === null) {
        return { type: 'DECLINE_PROPERTY' };
      }
      const tile = getTileById(state.settings.mapId, state.pendingPurchaseTileId);
      if (!isPurchasableTile(tile)) {
        return { type: 'DECLINE_PROPERTY' };
      }

      const valuation = evaluatePropertyValue(state, botId, tile.id, profile);
      const strategic = isPropertyStrategic(state, botId, tile.id);

      if (bot.cash >= tile.price) {
        const remaining = bot.cash - tile.price;
        if (strategic || remaining >= profile.minCashReserve || valuation >= tile.price) {
          return { type: 'BUY_PROPERTY' };
        }
        return { type: 'DECLINE_PROPERTY' };
      }

      if (
        profile.allowMortgageForPurchase &&
        state.settings.mortgageEnabled &&
        (strategic || valuation >= tile.price)
      ) {
        const eligible = getEligibleMortgageOptions(state, botId).filter(
          (opt) => !isPropertyCollateral(state, opt.tileId),
        );
        const totalRaiseable = eligible.reduce((sum, opt) => sum + opt.mortgageValue, 0);
        if (bot.cash + totalRaiseable >= tile.price) {
          const excludeGroup = tile.type === 'STREET' ? tile.colorGroup : undefined;
          const candidate = pickBestMortgageCandidate(state, botId, excludeGroup);
          if (candidate !== null) {
            return { type: 'MORTGAGE_PROPERTY', tileId: candidate };
          }
        }
      }

      if (
        state.settings.bankLoansEnabled &&
        strategic &&
        (bot.botDifficulty === 'HARD' || bot.botDifficulty === 'EXPERT')
      ) {
        const excludeGroup = tile.type === 'STREET' ? tile.colorGroup : undefined;
        const loanAction = maybeTakeSurvivalOrStrategicLoan(
          state,
          bot,
          tile.price - bot.cash + 50,
          excludeGroup,
        );
        if (loanAction && loanAction.type === 'TAKE_LOAN' && loanAction.tier === 'STANDARD') {
          return loanAction;
        }
      }

      return { type: 'DECLINE_PROPERTY' };
    }

    case 'POST_ROLL_ACTIONS': {
      if (state.settings.bankLoansEnabled && bot.activeLoan) {
        const payoff = getLoanPayoffInfo(bot.activeLoan);
        const mustCureDefault = bot.activeLoan.isDefaulted && bot.cash >= payoff.fullPayoffAmount;
        const grabEarlyDiscount =
          payoff.isEarlyDiscount && bot.cash - payoff.fullPayoffAmount >= profile.minCashReserve;
        const clearWithSurplus = bot.cash - payoff.fullPayoffAmount >= profile.buildReserve + 220;

        if (mustCureDefault || grabEarlyDiscount || clearWithSurplus) {
          return { type: 'REPAY_LOAN' };
        }
      }

      if (
        state.settings.bankLoansEnabled &&
        (bot.botDifficulty === 'HARD' || bot.botDifficulty === 'EXPERT')
      ) {
        for (const otherId of state.turnOrder) {
          if (otherId === bot.id) continue;
          const other = state.players[otherId];
          const loan = other?.activeLoan;
          if (!other || other.isBankrupt || !loan?.isDefaulted || loan.collateralTileId === null) {
            continue;
          }
          if (bot.cash - loan.remainingBalance >= profile.minCashReserve) {
            return { type: 'BUYOUT_LOAN', targetPlayerId: otherId };
          }
        }
      }

      const buildAction = pickBestBuildCandidate(state, bot, profile);
      if (buildAction !== null) {
        return buildAction;
      }

      const unmortgageTile = pickBestUnmortgageCandidate(state, bot, profile);
      if (unmortgageTile !== null) {
        return { type: 'UNMORTGAGE_PROPERTY', tileId: unmortgageTile };
      }

      const tradeProposal = maybeBuildStrategicTradeProposal(state, bot, profile);
      if (tradeProposal !== null) {
        return tradeProposal;
      }

      return { type: 'END_TURN' };
    }

    default:
      return null;
  }
}
