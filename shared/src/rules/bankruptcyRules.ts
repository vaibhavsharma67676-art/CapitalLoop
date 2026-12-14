import { HOTEL_LEVEL, MAX_HOUSES_BEFORE_HOTEL } from '../constants/limits';
import { getTileById } from '../maps/mapRegistry';
import { isPurchasableTile } from '../types/board';
import type { GameState, PlayerRanking } from '../types/game';
import { reconcileBankSupply } from './buildingRules';
import { calculatePlayerNetWorth } from './taxRules';

export function getActivePlayerIds(state: GameState): string[] {
  return state.turnOrder.filter((id) => {
    const p = state.players[id];
    return Boolean(p && !p.isBankrupt);
  });
}

export interface VictoryCheckResult {
  isGameOver: boolean;
  winnerId: string | null;
  winnerTeamId: string | null;
}

/**
 * Evaluates win condition for both INDIVIDUAL and TEAM modes.
 * - INDIVIDUAL: last surviving player wins.
 * - TEAM: entire team wins once all remaining active players belong to the same team
 *   (even if a teammate went bankrupt earlier in the match).
 */
export function checkVictoryCondition(state: GameState): VictoryCheckResult {
  const activeIds = getActivePlayerIds(state);

  if (state.settings.gameMode === 'TEAM') {
    if (activeIds.length === 0) {
      const fallbackId = state.turnOrder[0] ?? null;
      const fallbackTeam = fallbackId ? (state.players[fallbackId]?.teamId ?? null) : null;
      return { isGameOver: true, winnerId: fallbackId, winnerTeamId: fallbackTeam };
    }

    const factions = new Set<string>();
    for (const id of activeIds) {
      const player = state.players[id];
      factions.add(player?.teamId ? `team:${player.teamId}` : `solo:${id}`);
    }

    if (factions.size > 1) {
      return { isGameOver: false, winnerId: null, winnerTeamId: null };
    }

    const soleFaction = Array.from(factions)[0] ?? '';
    const winnerTeamId = soleFaction.startsWith('team:') ? soleFaction.slice(5) : null;
    const sortedActive = [...activeIds].sort(
      (a, b) => calculatePlayerNetWorth(state, b) - calculatePlayerNetWorth(state, a),
    );
    return {
      isGameOver: true,
      winnerId: sortedActive[0] ?? activeIds[0] ?? null,
      winnerTeamId,
    };
  }

  if (activeIds.length <= 1) {
    return {
      isGameOver: true,
      winnerId: activeIds[0] ?? state.turnOrder[0] ?? null,
      winnerTeamId: null,
    };
  }

  return { isGameOver: false, winnerId: null, winnerTeamId: null };
}

export function calculateMaxLiquidatableCash(state: GameState, playerId: string): number {
  const player = state.players[playerId];
  if (!player) return 0;

  const collateralTileId = player.activeLoan?.collateralTileId ?? null;
  let total = Math.max(0, player.cash);
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== playerId) continue;
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (!isPurchasableTile(tile)) continue;

    if (tile.type === 'STREET' && prop.houses > 0) {
      if (prop.houses === HOTEL_LEVEL) {
        total += Math.floor((MAX_HOUSES_BEFORE_HOTEL * tile.houseCost + tile.hotelCost) / 2);
      } else {
        total += Math.floor((prop.houses * tile.houseCost) / 2);
      }
    }

    if (!prop.mortgaged && prop.tileId !== collateralTileId) {
      total += tile.mortgageValue;
    }
  }
  return total;
}

export interface BankruptcyTransferSummary {
  transferredToCreditor: boolean;
  transferredCash: number;
  transferredPropertyIds: number[];
}

export function executeBankruptcyTransfer(
  state: GameState,
  debtorId: string,
  creditorId: string | null,
): BankruptcyTransferSummary {
  const debtor = state.players[debtorId];
  if (!debtor) {
    return { transferredToCreditor: false, transferredCash: 0, transferredPropertyIds: [] };
  }

  const bankruptCount = Object.values(state.players).filter((p) => p.isBankrupt).length;
  debtor.isBankrupt = true;
  debtor.bankruptOrder = bankruptCount + 1;
  debtor.inJail = false;
  debtor.jailTurns = 0;
  debtor.activeLoan = null;

  // Cancel any pending trades involving the bankrupt player
  for (const trade of state.trades) {
    if (
      trade.status === 'PENDING' &&
      (trade.proposerId === debtorId || trade.recipientId === debtorId)
    ) {
      trade.status = 'CANCELLED';
    }
  }

  // Liquidate all buildings on debtor's properties first
  let buildingCash = 0;
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== debtorId) continue;
    const tile = getTileById(state.settings.mapId, prop.tileId);
    if (tile.type === 'STREET' && prop.houses > 0) {
      if (prop.houses === HOTEL_LEVEL) {
        buildingCash += Math.floor((MAX_HOUSES_BEFORE_HOTEL * tile.houseCost + tile.hotelCost) / 2);
      } else {
        buildingCash += Math.floor((prop.houses * tile.houseCost) / 2);
      }
      prop.houses = 0;
    }
  }

  const totalCashToTransfer = Math.max(0, debtor.cash) + buildingCash;
  debtor.cash = 0;

  const creditor =
    creditorId && state.settings.bankruptcyTransferMode === 'CREDITOR'
      ? state.players[creditorId]
      : undefined;

  const transferredPropertyIds: number[] = [];

  if (creditor && !creditor.isBankrupt) {
    creditor.cash += totalCashToTransfer;

    for (const prop of Object.values(state.properties)) {
      if (prop.ownerId !== debtorId) continue;
      prop.ownerId = creditor.id;
      transferredPropertyIds.push(prop.tileId);
    }

    if (debtor.jailFreeCards > 0) {
      creditor.jailFreeCards += debtor.jailFreeCards;
      if (state.decks.chanceJailCardHolderId === debtorId) {
        state.decks.chanceJailCardHolderId = creditor.id;
      }
      if (state.decks.communityJailCardHolderId === debtorId) {
        state.decks.communityJailCardHolderId = creditor.id;
      }
      debtor.jailFreeCards = 0;
    }

    reconcileBankSupply(state);

    return {
      transferredToCreditor: true,
      transferredCash: totalCashToTransfer,
      transferredPropertyIds,
    };
  }

  // Return all assets to the Bank unmortgaged
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== debtorId) continue;
    prop.ownerId = null;
    prop.houses = 0;
    prop.mortgaged = false;
    transferredPropertyIds.push(prop.tileId);
  }

  if (debtor.jailFreeCards > 0) {
    if (state.decks.chanceJailCardHolderId === debtorId) {
      state.decks.chanceJailCardHolderId = null;
      state.decks.chanceOrder.push('chance-jail-free');
    }
    if (state.decks.communityJailCardHolderId === debtorId) {
      state.decks.communityJailCardHolderId = null;
      state.decks.communityOrder.push('community-jail-free');
    }
    debtor.jailFreeCards = 0;
  }

  reconcileBankSupply(state);

  return {
    transferredToCreditor: false,
    transferredCash: 0,
    transferredPropertyIds,
  };
}

export function computeRankings(state: GameState): PlayerRanking[] {
  const players = Object.values(state.players);
  const ownedCounts: Record<string, number> = {};
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId) {
      ownedCounts[prop.ownerId] = (ownedCounts[prop.ownerId] ?? 0) + 1;
    }
  }

  const winningTeamId =
    state.settings.gameMode === 'TEAM' ? (state.winnerTeamId ?? null) : null;

  const sorted = [...players].sort((a, b) => {
    // In TEAM mode, every member of the winning team ranks ahead of losing teams
    if (winningTeamId) {
      const aWin = a.teamId === winningTeamId;
      const bWin = b.teamId === winningTeamId;
      if (aWin !== bWin) return aWin ? -1 : 1;
    }
    if (a.isBankrupt !== b.isBankrupt) {
      return a.isBankrupt ? 1 : -1;
    }
    if (!a.isBankrupt && !b.isBankrupt) {
      return calculatePlayerNetWorth(state, b.id) - calculatePlayerNetWorth(state, a.id);
    }
    return (b.bankruptOrder ?? 0) - (a.bankruptOrder ?? 0);
  });

  return sorted.map((player, index) => ({
    playerId: player.id,
    nickname: player.nickname,
    color: player.color,
    rank: winningTeamId && player.teamId === winningTeamId ? 1 : index + 1,
    netWorth: player.isBankrupt ? 0 : calculatePlayerNetWorth(state, player.id),
    cash: player.cash,
    isBankrupt: player.isBankrupt,
    isBot: Boolean(player.isBot),
    propertiesOwned: ownedCounts[player.id] ?? 0,
    teamId: player.teamId ?? null,
  }));
}
