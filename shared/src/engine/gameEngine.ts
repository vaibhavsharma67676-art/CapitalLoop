import { CHANCE_CARD_BY_ID } from '../cards/chanceCards';
import { COMMUNITY_CARD_BY_ID } from '../cards/communityCards';
import { BANK_LOAN_CONFIG, getLoanPayoffInfo, getLoanTerms } from '../constants/defaults';
import {
  EXTRA_TIME_GRANT_SECONDS,
  EXTRA_TIME_MAX_PER_TURN_SECONDS,
  HOTEL_LEVEL,
  JAIL_BAIL_AMOUNT,
  MAX_JAIL_TURNS,
} from '../constants/limits';
import { getTileById } from '../maps/mapRegistry';
import {
  checkVictoryCondition,
  computeRankings,
  executeBankruptcyTransfer,
  getActivePlayerIds,
} from '../rules/bankruptcyRules';
import {
  getPlayerBuildingCounts,
  reconcileBankSupply,
  validateBuildHotel,
  validateBuildHouse,
  validateSellHouse,
} from '../rules/buildingRules';
import {
  consumeAndReturnJailCard,
  releasePlayerFromJail,
  sendPlayerToJail,
  validatePayJailBail,
  validateUseJailCard,
} from '../rules/jailRules';
import { canLiquidateInPhase, validateMortgage, validateUnmortgage } from '../rules/mortgageRules';
import { areTeammates, calculateRent, type RentCalculationOverrides } from '../rules/rentRules';
import { resolveTaxAssessment } from '../rules/taxRules';
import {
  executeTradeTransfer,
  validateAcceptTrade,
  validateProposeTrade,
} from '../rules/tradeRules';
import type { ActionErrorCode, ActionResult, GameAction } from '../types/actions';
import { isPurchasableTile } from '../types/board';
import type { CardDeckType, CardDefinition } from '../types/cards';
import type { GameDomainEvent } from '../types/events';
import type {
  CreditRating,
  DiceRollResult,
  GamePhase,
  GameState,
  PlayerGameState,
  TradeOffer,
  TradeOfferItem,
} from '../types/game';
import {
  applyAuctionBid,
  applyAuctionPass,
  finalizeAuction,
  startPropertyAuction,
} from './auctionEngine';
import { advancePlayerSteps, findNearestTileOfType, movePlayerToTile } from './movementEngine';
import { createDefaultRng, type RngProvider } from './rng';
import { appendLog, computeTurnDeadline } from './stateFactory';

function describeTradeBundle(state: GameState, item: TradeOfferItem): string {
  const parts: string[] = [];
  if (item.cash > 0) {
    parts.push(`$${item.cash}`);
  }
  if (item.propertyIds.length > 0) {
    const names = item.propertyIds.map((id) => {
      try {
        return getTileById(state.settings.mapId, id).shortLabel;
      } catch {
        return `#${id}`;
      }
    });
    parts.push(names.join(', '));
  }
  if (item.jailFreeCards > 0) {
    parts.push(`${item.jailFreeCards} Prison Card${item.jailFreeCards > 1 ? 's' : ''}`);
  }
  return parts.length > 0 ? parts.join(' + ') : 'nothing';
}

function formatDurationLabel(seconds: number): string {
  if (seconds % 60 === 0) {
    const mins = seconds / 60;
    return mins === 1 ? '1m' : `${mins}m`;
  }
  return `${seconds}s`;
}

function fail(code: ActionErrorCode, error: string): ActionResult {
  return { ok: false, code, error };
}

function isPropertyPledgedCollateral(state: GameState, tileId: number): boolean {
  for (const p of Object.values(state.players)) {
    if (!p.isBankrupt && p.activeLoan?.collateralTileId === tileId) {
      return true;
    }
  }
  return false;
}

function upgradeCreditRatingOnRepay(player: PlayerGameState, hadDefault: boolean): CreditRating {
  const current: CreditRating = player.creditRating ?? 'STANDARD';
  if (hadDefault) return current;
  player.loansRepaidOnTime = (player.loansRepaidOnTime ?? 0) + 1;
  if (current === 'RISKY') {
    player.creditRating = 'STANDARD';
  } else {
    player.creditRating = 'VIP';
  }
  return player.creditRating;
}

function processStartPassLoanEmi(
  state: GameState,
  playerId: string,
  rng: RngProvider,
  events: GameDomainEvent[],
): void {
  if (!state.settings.bankLoansEnabled) return;
  const player = state.players[playerId];
  const loan = player?.activeLoan;
  if (!player || player.isBankrupt || !loan || loan.tier !== 'STANDARD') return;

  const emiDue = Math.min(loan.emiPerStartPass, loan.remainingBalance);
  if (emiDue <= 0) return;

  if (player.cash >= emiDue) {
    player.cash -= emiDue;
    loan.remainingBalance -= emiDue;
    const paidInFull = loan.remainingBalance <= 0;

    if (paidInFull) {
      const hadDefault = loan.isDefaulted;
      player.activeLoan = null;
      const newRating = upgradeCreditRatingOnRepay(player, hadDefault);
      appendLog(
        state,
        rng,
        'LOAN',
        `${player.nickname} paid final $${emiDue} Start-pass EMI and cleared their Bank Loan! Credit: ${newRating}.`,
        { actorId: player.id, amount: emiDue },
      );
      events.push({
        type: 'LOAN_REPAID',
        playerId: player.id,
        amount: emiDue,
        remainingBalance: 0,
        paidInFull: true,
      });
    } else {
      if (loan.isDefaulted) {
        loan.isDefaulted = false;
        loan.defaultGraceTurnsLeft = null;
      }
      appendLog(
        state,
        rng,
        'LOAN',
        `${player.nickname} auto-paid $${emiDue} Bank Loan EMI on Start pass ($${loan.remainingBalance} remaining).`,
        { actorId: player.id, amount: emiDue },
      );
      events.push({
        type: 'LOAN_REPAID',
        playerId: player.id,
        amount: emiDue,
        remainingBalance: loan.remainingBalance,
        paidInFull: false,
      });
    }
    return;
  }

  // Missed EMI -> loan enters Default state; rivals can execute Hostile Debt Buyout or Bank forecloses next turn
  loan.isDefaulted = true;
  if (loan.defaultGraceTurnsLeft === null) {
    loan.defaultGraceTurnsLeft = 1;
  }
  player.creditRating = 'RISKY';
  const tileName =
    loan.collateralTileId !== null
      ? getTileById(state.settings.mapId, loan.collateralTileId).name
      : 'collateral';
  appendLog(
    state,
    rng,
    'LOAN',
    `${player.nickname} missed a $${emiDue} Loan EMI! ${tileName} is in DEFAULT — rivals may buy out the loan, or clear it before next turn ends to avoid foreclosure.`,
    { actorId: player.id, tileId: loan.collateralTileId ?? undefined, amount: emiDue },
  );
  events.push({
    type: 'LOAN_DEFAULTED',
    playerId: player.id,
    collateralTileId: loan.collateralTileId,
    reason: `Missed $${emiDue} Start-pass EMI`,
  });
}

/** Human-readable label for timeout logs. */
function phaseLabel(phase: GamePhase): string {
  switch (phase) {
    case 'WAITING_FOR_ROLL':
      return 'roll';
    case 'AWAITING_BUY_DECISION':
      return 'purchase decision';
    case 'TAX_DECISION':
      return 'tax decision';
    case 'CARD_REVEAL':
      return 'card reveal';
    case 'DEBT_RESOLUTION':
      return 'debt resolution';
    case 'POST_ROLL_ACTIONS':
      return 'end of turn';
    default:
      return phase;
  }
}

/** Specific, player-friendly "not your turn" message naming the active player. */
function notYourTurnMessage(state: GameState): string {
  const currentId = getCurrentPlayerId(state);
  const current = state.players[currentId];
  return current
    ? `It's ${current.nickname}'s turn right now. Please wait for your turn.`
    : 'It is not your turn right now.';
}

function getCurrentPlayerId(state: GameState): string {
  return state.turnOrder[state.currentPlayerIndex] ?? '';
}

function finishTurnTransition(
  state: GameState,
  grantExtraTurn: boolean,
  refreshDeadlineNow?: number,
): void {
  const currentId = getCurrentPlayerId(state);
  const currentPlayer = state.players[currentId];

  if (
    grantExtraTurn &&
    currentPlayer &&
    !currentPlayer.isBankrupt &&
    !currentPlayer.inJail &&
    state.settings.doublesExtraTurn
  ) {
    state.phase = 'WAITING_FOR_ROLL';
    state.hasRolledThisTurn = false;
    state.extraTurnPending = false;
    const now = refreshDeadlineNow ?? Date.now();
    state.turnStartedAt = now;
    state.turnDeadlineAt = computeTurnDeadline(state.settings, now);
    state.turnTimeExtensions = { grantedBy: [], totalSeconds: 0, requested: false };
    return;
  }

  state.phase = 'POST_ROLL_ACTIONS';
  state.hasRolledThisTurn = true;
  state.extraTurnPending = false;
  if (typeof refreshDeadlineNow === 'number') {
    state.turnDeadlineAt = computeTurnDeadline(state.settings, refreshDeadlineNow);
  }
}

function advanceToNextPlayerTurn(
  state: GameState,
  rng: RngProvider,
  events: GameDomainEvent[],
): void {
  if (checkVictoryCondition(state).isGameOver) {
    finalizeGameOver(state, rng, events);
    return;
  }

  const totalSlots = state.turnOrder.length;
  let nextIndex = state.currentPlayerIndex;

  for (let step = 1; step <= totalSlots; step += 1) {
    const candidateIndex = (state.currentPlayerIndex + step) % totalSlots;
    const candidateId = state.turnOrder[candidateIndex];
    const candidate = candidateId ? state.players[candidateId] : undefined;
    if (candidate && !candidate.isBankrupt) {
      nextIndex = candidateIndex;
      break;
    }
  }

  const prevId = getCurrentPlayerId(state);
  const prevPlayer = state.players[prevId];
  if (prevPlayer) {
    prevPlayer.consecutiveDoubles = 0;
  }

  state.currentPlayerIndex = nextIndex;
  state.turnNumber += 1;
  state.phase = 'WAITING_FOR_ROLL';
  state.hasRolledThisTurn = false;
  state.extraTurnPending = false;
  state.pendingPurchaseTileId = null;
  state.pendingTax = null;
  state.pendingCard = null;
  state.pendingDebt = null;

  const now = rng.now();
  state.turnStartedAt = now;
  state.turnDeadlineAt = computeTurnDeadline(state.settings, now);
  state.turnTimeExtensions = { grantedBy: [], totalSeconds: 0, requested: false };

  const nextPlayerId = getCurrentPlayerId(state);
  events.push({ type: 'TURN_CHANGED', nextPlayerId, turnNumber: state.turnNumber });
}

function finalizeGameOver(
  state: GameState,
  rng: RngProvider,
  events: GameDomainEvent[],
): void {
  const victory = checkVictoryCondition(state);
  const winnerId = victory.winnerId;

  state.phase = 'GAME_OVER';
  state.winnerId = winnerId;
  state.winnerTeamId = victory.winnerTeamId;
  state.finishedAt = rng.now();
  state.turnDeadlineAt = null;
  state.pendingPurchaseTileId = null;
  state.pendingTax = null;
  state.pendingCard = null;
  state.pendingDebt = null;
  state.activeAuction = null;
  state.rankings = computeRankings(state);

  if (victory.winnerTeamId) {
    const winningTeam = state.teams.find((t) => t.id === victory.winnerTeamId);
    const memberNames = (winningTeam?.memberIds ?? [])
      .map((id) => state.players[id]?.nickname)
      .filter(Boolean)
      .join(', ');
    appendLog(
      state,
      rng,
      'VICTORY',
      `${winningTeam?.name ?? 'Winning Team'}${memberNames ? ` (${memberNames})` : ''} won the game!`,
      winnerId ? { actorId: winnerId } : undefined,
    );
    if (winnerId) {
      events.push({ type: 'GAME_FINISHED', winnerId });
    }
  } else if (winnerId) {
    const winner = state.players[winnerId];
    appendLog(state, rng, 'VICTORY', `${winner?.nickname ?? 'Player'} won the game!`, {
      actorId: winnerId,
    });
    events.push({ type: 'GAME_FINISHED', winnerId });
  }
}

function chargeOrCreateDebt(
  state: GameState,
  rng: RngProvider,
  events: GameDomainEvent[],
  params: {
    debtorId: string;
    creditorId: string | null;
    amount: number;
    reason: string;
    addToVacationPot: boolean;
    resumePhase: GamePhase;
    grantExtraTurnOnResolve: boolean;
    tileId?: number;
    isRent?: boolean;
    isTax?: boolean;
  },
): boolean {
  const debtor = state.players[params.debtorId];
  if (!debtor) return true;
  if (params.amount <= 0) return true;

  if (debtor.cash >= params.amount) {
    debtor.cash -= params.amount;
    if (params.creditorId) {
      const creditor = state.players[params.creditorId];
      if (creditor && !creditor.isBankrupt) {
        creditor.cash += params.amount;
        if (params.isRent) {
          debtor.stats.rentPaid += params.amount;
          creditor.stats.rentCollected += params.amount;
          events.push({
            type: 'RENT_PAID',
            fromPlayerId: debtor.id,
            toPlayerId: creditor.id,
            tileId: params.tileId ?? debtor.position,
            amount: params.amount,
          });
          appendLog(
            state,
            rng,
            'RENT',
            `${debtor.nickname} paid $${params.amount} rent to ${creditor.nickname} (${params.reason}).`,
            { actorId: debtor.id, tileId: params.tileId, amount: params.amount },
          );
        }
      }
    } else {
      if (params.addToVacationPot && state.settings.vacationPotEnabled) {
        state.vacationPot += params.amount;
      }
      if (params.isTax) {
        events.push({
          type: 'TAX_PAID',
          playerId: debtor.id,
          tileId: params.tileId ?? debtor.position,
          amount: params.amount,
          addedToPot: params.addToVacationPot && state.settings.vacationPotEnabled,
        });
        appendLog(state, rng, 'TAX', `${debtor.nickname} paid $${params.amount} (${params.reason}).`, {
          actorId: debtor.id,
          tileId: params.tileId,
          amount: params.amount,
        });
      }
    }
    return true;
  }

  state.pendingDebt = {
    debtorId: params.debtorId,
    creditorId: params.creditorId,
    amount: params.amount,
    reason: params.reason,
    addToVacationPot: params.addToVacationPot,
    resumePhase: params.resumePhase,
    grantExtraTurnOnResolve: params.grantExtraTurnOnResolve,
  };
  state.phase = 'DEBT_RESOLUTION';

  appendLog(
    state,
    rng,
    'SYSTEM',
    `${debtor.nickname} owes $${params.amount} for ${params.reason} and must raise funds or declare bankruptcy.`,
    { actorId: debtor.id, amount: params.amount },
  );
  events.push({
    type: 'DEBT_REQUIRED',
    debtorId: debtor.id,
    creditorId: params.creditorId,
    amount: params.amount,
    reason: params.reason,
  });
  return false;
}

function drawTopCard(state: GameState, deck: CardDeckType): CardDefinition | null {
  const order = deck === 'CHANCE' ? state.decks.chanceOrder : state.decks.communityOrder;
  const cardId = order.shift();
  if (!cardId) return null;

  const lookup = deck === 'CHANCE' ? CHANCE_CARD_BY_ID : COMMUNITY_CARD_BY_ID;
  const card = lookup[cardId];
  if (!card) return null;

  if (card.effect.kind !== 'GET_OUT_OF_JAIL_FREE') {
    order.push(cardId);
  }
  return card;
}

function resolveLanding(
  state: GameState,
  playerId: string,
  diceTotal: number,
  grantExtraTurn: boolean,
  rng: RngProvider,
  events: GameDomainEvent[],
  rentOverrides: RentCalculationOverrides = {},
): void {
  const player = state.players[playerId];
  if (!player) return;

  const tile = getTileById(state.settings.mapId, player.position);

  if (tile.type === 'START' || tile.type === 'JAIL') {
    finishTurnTransition(state, grantExtraTurn);
    return;
  }

  if (tile.type === 'VACATION') {
    const baseReward = Math.max(0, Math.floor(state.settings.vacationBaseReward ?? 0));
    let rewardAmount = 0;

    if (state.settings.vacationPotEnabled) {
      rewardAmount = state.vacationPot > 0 ? state.vacationPot : baseReward;
      state.vacationPot = baseReward;
    } else if (baseReward > 0) {
      rewardAmount = baseReward;
    }

    if (rewardAmount > 0) {
      player.cash += rewardAmount;
      appendLog(
        state,
        rng,
        'SYSTEM',
        `${player.nickname} landed on ${tile.name} and received $${rewardAmount}!`,
        {
          actorId: player.id,
          tileId: tile.id,
          amount: rewardAmount,
        },
      );
      events.push({ type: 'VACATION_POT_WON', playerId: player.id, amount: rewardAmount });
    } else {
      appendLog(state, rng, 'MOVE', `${player.nickname} rested at ${tile.name}.`, {
        actorId: player.id,
        tileId: tile.id,
      });
    }

    finishTurnTransition(state, grantExtraTurn);
    return;
  }

  if (tile.type === 'GO_TO_JAIL') {
    sendPlayerToJail(state, player.id);
    appendLog(state, rng, 'JAIL', `${player.nickname} landed on Go to Prison!`, {
      actorId: player.id,
      tileId: tile.id,
    });
    events.push({ type: 'SENT_TO_JAIL', playerId: player.id, reason: 'Landed on Go to Prison' });
    finishTurnTransition(state, false);
    return;
  }

  if (tile.type === 'TAX') {
    const assessment = resolveTaxAssessment(state, player.id, tile);
    if (assessment.requiresChoice) {
      state.pendingTax = {
        playerId: player.id,
        tileId: tile.id,
        flatAmount: assessment.flatAmount,
        percentAmount: assessment.percentAmount,
        grantExtraTurnOnResolve: grantExtraTurn,
      };
      state.phase = 'TAX_DECISION';
      return;
    }

    const paid = chargeOrCreateDebt(state, rng, events, {
      debtorId: player.id,
      creditorId: null,
      amount: assessment.immediateAmount,
      reason: tile.name,
      addToVacationPot: true,
      resumePhase: grantExtraTurn ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
      grantExtraTurnOnResolve: grantExtraTurn,
      tileId: tile.id,
      isTax: true,
    });
    if (paid) {
      finishTurnTransition(state, grantExtraTurn);
    }
    return;
  }

  if (tile.type === 'CHANCE' || tile.type === 'COMMUNITY') {
    const card = drawTopCard(state, tile.type);
    if (!card) {
      finishTurnTransition(state, grantExtraTurn);
      return;
    }
    state.pendingCard = {
      card,
      drawnByPlayerId: player.id,
      resolved: false,
    };
    state.extraTurnPending = grantExtraTurn;
    state.phase = 'CARD_REVEAL';
    appendLog(state, rng, 'CARD', `${player.nickname} drew "${card.title}": ${card.description}`, {
      actorId: player.id,
      tileId: tile.id,
    });
    events.push({ type: 'CARD_DRAWN', playerId: player.id, card });
    return;
  }

  if (isPurchasableTile(tile)) {
    const prop = state.properties[tile.id];
    if (!prop) {
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    if (!prop.ownerId) {
      state.pendingPurchaseTileId = tile.id;
      state.extraTurnPending = grantExtraTurn;
      state.phase = 'AWAITING_BUY_DECISION';
      return;
    }

    if (prop.ownerId === player.id) {
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    if (areTeammates(state, player.id, prop.ownerId)) {
      const ownerName = state.players[prop.ownerId]?.nickname ?? 'teammate';
      appendLog(
        state,
        rng,
        'RENT',
        `${player.nickname} visited teammate ${ownerName}'s ${tile.name} ($0 rent).`,
        { actorId: player.id, tileId: tile.id },
      );
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    const rent = calculateRent(state, tile.id, diceTotal, rentOverrides, player.id);
    if (rent.amount <= 0 || !rent.ownerId) {
      appendLog(state, rng, 'RENT', `${player.nickname} owes $0 on ${tile.name} (${rent.reason}).`, {
        actorId: player.id,
        tileId: tile.id,
      });
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    const paid = chargeOrCreateDebt(state, rng, events, {
      debtorId: player.id,
      creditorId: rent.ownerId,
      amount: rent.amount,
      reason: rent.reason,
      addToVacationPot: false,
      resumePhase: grantExtraTurn ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
      grantExtraTurnOnResolve: grantExtraTurn,
      tileId: tile.id,
      isRent: true,
    });
    if (paid) {
      finishTurnTransition(state, grantExtraTurn);
    }
  }
}

function resolveDrawnCard(
  state: GameState,
  rng: RngProvider,
  events: GameDomainEvent[],
): void {
  const pending = state.pendingCard;
  if (!pending) return;

  const player = state.players[pending.drawnByPlayerId];
  const card = pending.card;
  const grantExtraTurn = state.extraTurnPending;
  state.pendingCard = null;

  if (!player || player.isBankrupt) {
    finishTurnTransition(state, false);
    return;
  }

  const diceTotal = state.lastDiceRoll?.total ?? 7;

  switch (card.effect.kind) {
    case 'GAIN_CASH': {
      player.cash += card.effect.amount;
      appendLog(state, rng, 'CARD', `${player.nickname} received $${card.effect.amount}.`, {
        actorId: player.id,
        amount: card.effect.amount,
      });
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    case 'PAY_CASH': {
      const paid = chargeOrCreateDebt(state, rng, events, {
        debtorId: player.id,
        creditorId: null,
        amount: card.effect.amount,
        reason: card.title,
        addToVacationPot: true,
        resumePhase: grantExtraTurn ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
        grantExtraTurnOnResolve: grantExtraTurn,
      });
      if (paid) {
        appendLog(state, rng, 'CARD', `${player.nickname} paid $${card.effect.amount} (${card.title}).`, {
          actorId: player.id,
          amount: card.effect.amount,
        });
        finishTurnTransition(state, grantExtraTurn);
      }
      return;
    }

    case 'MOVE_TO_TILE': {
      const move = movePlayerToTile(
        state,
        player.id,
        card.effect.targetTileId,
        card.effect.collectStartIfPassed,
      );
      events.push({
        type: 'PLAYER_MOVED',
        playerId: player.id,
        from: move.from,
        to: move.to,
        passedStart: move.passedStart,
        startBonus: move.startBonus,
      });
      if (move.passedStart) {
        processStartPassLoanEmi(state, player.id, rng, events);
      }
      resolveLanding(state, player.id, diceTotal, grantExtraTurn, rng, events);
      return;
    }

    case 'MOVE_RELATIVE': {
      const move = advancePlayerSteps(state, player.id, card.effect.steps);
      events.push({
        type: 'PLAYER_MOVED',
        playerId: player.id,
        from: move.from,
        to: move.to,
        passedStart: move.passedStart,
        startBonus: move.startBonus,
      });
      if (move.passedStart) {
        processStartPassLoanEmi(state, player.id, rng, events);
      }
      resolveLanding(state, player.id, diceTotal, grantExtraTurn, rng, events);
      return;
    }

    case 'MOVE_NEAREST_TRANSIT': {
      const targetTileId = findNearestTileOfType(state.settings.mapId, player.position, 'TRANSIT');
      const move = movePlayerToTile(state, player.id, targetTileId, true);
      events.push({
        type: 'PLAYER_MOVED',
        playerId: player.id,
        from: move.from,
        to: move.to,
        passedStart: move.passedStart,
        startBonus: move.startBonus,
      });
      if (move.passedStart) {
        processStartPassLoanEmi(state, player.id, rng, events);
      }
      resolveLanding(state, player.id, diceTotal, grantExtraTurn, rng, events, {
        transitMultiplier: card.effect.rentMultiplier,
      });
      return;
    }

    case 'MOVE_NEAREST_UTILITY': {
      const targetTileId = findNearestTileOfType(state.settings.mapId, player.position, 'UTILITY');
      const move = movePlayerToTile(state, player.id, targetTileId, true);
      events.push({
        type: 'PLAYER_MOVED',
        playerId: player.id,
        from: move.from,
        to: move.to,
        passedStart: move.passedStart,
        startBonus: move.startBonus,
      });
      if (move.passedStart) {
        processStartPassLoanEmi(state, player.id, rng, events);
      }
      resolveLanding(state, player.id, diceTotal, grantExtraTurn, rng, events, {
        utilityMultiplier: card.effect.diceMultiplier,
      });
      return;
    }

    case 'GO_TO_JAIL': {
      sendPlayerToJail(state, player.id);
      appendLog(state, rng, 'JAIL', `${player.nickname} was sent to Prison by "${card.title}".`, {
        actorId: player.id,
      });
      events.push({ type: 'SENT_TO_JAIL', playerId: player.id, reason: card.title });
      finishTurnTransition(state, false);
      return;
    }

    case 'GET_OUT_OF_JAIL_FREE': {
      player.jailFreeCards += 1;
      if (card.deck === 'CHANCE') {
        state.decks.chanceJailCardHolderId = player.id;
      } else {
        state.decks.communityJailCardHolderId = player.id;
      }
      appendLog(state, rng, 'CARD', `${player.nickname} kept a Get Out of Prison Free card.`, {
        actorId: player.id,
      });
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    case 'REPAIRS': {
      const { houses, hotels } = getPlayerBuildingCounts(state, player.id);
      const repairTotal = houses * card.effect.perHouse + hotels * card.effect.perHotel;
      if (repairTotal === 0) {
        appendLog(state, rng, 'CARD', `${player.nickname} owns no buildings — $0 repair fee.`, {
          actorId: player.id,
        });
        finishTurnTransition(state, grantExtraTurn);
        return;
      }
      const paid = chargeOrCreateDebt(state, rng, events, {
        debtorId: player.id,
        creditorId: null,
        amount: repairTotal,
        reason: `${card.title} (${houses}H / ${hotels}Ht)`,
        addToVacationPot: true,
        resumePhase: grantExtraTurn ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
        grantExtraTurnOnResolve: grantExtraTurn,
      });
      if (paid) {
        appendLog(state, rng, 'CARD', `${player.nickname} paid $${repairTotal} in property repairs.`, {
          actorId: player.id,
          amount: repairTotal,
        });
        finishTurnTransition(state, grantExtraTurn);
      }
      return;
    }

    case 'COLLECT_FROM_ALL': {
      const others = getActivePlayerIds(state).filter((id) => id !== player.id);
      let collected = 0;
      for (const otherId of others) {
        const other = state.players[otherId];
        if (!other) continue;
        const paidAmount = Math.min(other.cash, card.effect.amountPerPlayer);
        other.cash -= paidAmount;
        player.cash += paidAmount;
        collected += paidAmount;
      }
      appendLog(
        state,
        rng,
        'CARD',
        `${player.nickname} collected $${collected} from other players (${card.title}).`,
        { actorId: player.id, amount: collected },
      );
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    case 'PAY_ALL_PLAYERS': {
      const others = getActivePlayerIds(state).filter((id) => id !== player.id);
      const totalOwed = others.length * card.effect.amountPerPlayer;
      if (totalOwed === 0) {
        finishTurnTransition(state, grantExtraTurn);
        return;
      }
      if (player.cash >= totalOwed) {
        player.cash -= totalOwed;
        for (const otherId of others) {
          const other = state.players[otherId];
          if (other) other.cash += card.effect.amountPerPlayer;
        }
        appendLog(
          state,
          rng,
          'CARD',
          `${player.nickname} paid $${card.effect.amountPerPlayer} to each player ($${totalOwed} total).`,
          { actorId: player.id, amount: totalOwed },
        );
        finishTurnTransition(state, grantExtraTurn);
        return;
      }
      chargeOrCreateDebt(state, rng, events, {
        debtorId: player.id,
        creditorId: null,
        amount: totalOwed,
        reason: card.title,
        addToVacationPot: false,
        resumePhase: grantExtraTurn ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
        grantExtraTurnOnResolve: grantExtraTurn,
      });
      return;
    }

    case 'BANK_RATE_CUT': {
      if (state.settings.bankLoansEnabled && player.activeLoan) {
        const loan = player.activeLoan;
        const cut = Math.min(
          loan.remainingBalance,
          Math.max(20, Math.round((loan.remainingBalance * 0.3) / 10) * 10),
        );
        loan.remainingBalance = Math.max(0, loan.remainingBalance - cut);
        const cleared = loan.remainingBalance <= 0;
        if (cleared) {
          const hadDefault = loan.isDefaulted;
          player.activeLoan = null;
          upgradeCreditRatingOnRepay(player, hadDefault);
        }
        appendLog(
          state,
          rng,
          'LOAN',
          cleared
            ? `Central Bank Rate Cut cleared ${player.nickname}'s remaining Bank Loan!`
            : `Central Bank Rate Cut slashed $${cut} off ${player.nickname}'s Bank Loan ($${loan.remainingBalance} left).`,
          { actorId: player.id, amount: cut },
        );
        events.push({
          type: 'LOAN_REPAID',
          playerId: player.id,
          amount: cut,
          remainingBalance: loan.remainingBalance,
          paidInFull: cleared,
        });
      } else {
        player.cash += 75;
        appendLog(
          state,
          rng,
          'CARD',
          `${player.nickname} is debt-free and collected a $75 Central Bank dividend!`,
          { actorId: player.id, amount: 75 },
        );
      }
      finishTurnTransition(state, grantExtraTurn);
      return;
    }

    case 'BANK_AUDIT': {
      if (state.settings.bankLoansEnabled && player.activeLoan) {
        const paid = chargeOrCreateDebt(state, rng, events, {
          debtorId: player.id,
          creditorId: null,
          amount: 100,
          reason: card.title,
          addToVacationPot: true,
          resumePhase: grantExtraTurn ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
          grantExtraTurnOnResolve: grantExtraTurn,
        });
        if (paid) {
          appendLog(
            state,
            rng,
            'LOAN',
            `${player.nickname} paid a $100 Bank Audit fee on their active loan.`,
            { actorId: player.id, amount: 100 },
          );
          finishTurnTransition(state, grantExtraTurn);
        }
        return;
      }
      player.cash += 50;
      appendLog(
        state,
        rng,
        'CARD',
        `${player.nickname} passed the Bank Audit debt-free and earned a $50 Good Credit bonus!`,
        { actorId: player.id, amount: 50 },
      );
      finishTurnTransition(state, grantExtraTurn);
      return;
    }
  }
}

function handleRollDice(
  state: GameState,
  actorId: string,
  rng: RngProvider,
  events: GameDomainEvent[],
): ActionResult {
  if (state.phase !== 'WAITING_FOR_ROLL') {
    return fail('INVALID_PHASE', 'Cannot roll dice in the current phase.');
  }
  if (getCurrentPlayerId(state) !== actorId) {
    return fail('NOT_YOUR_TURN', notYourTurnMessage(state));
  }

  const player = state.players[actorId];
  if (!player || player.isBankrupt) {
    return fail('PLAYER_BANKRUPT', 'Bankrupt players cannot roll.');
  }

  const die1 = rng.nextInt(1, 7);
  const die2 = rng.nextInt(1, 7);
  if (
    !Number.isInteger(die1) ||
    !Number.isInteger(die2) ||
    die1 < 1 ||
    die1 > 6 ||
    die2 < 1 ||
    die2 > 6
  ) {
    return fail('RULE_VIOLATION', 'Invalid server dice generation result.');
  }
  const roll: DiceRollResult = {
    die1,
    die2,
    total: die1 + die2,
    isDoubles: die1 === die2,
  };

  state.lastDiceRoll = roll;
  state.hasRolledThisTurn = true;
  events.push({ type: 'DICE_ROLLED', playerId: player.id, roll });
  appendLog(
    state,
    rng,
    'ROLL',
    `${player.nickname} rolled ${die1} + ${die2} (${roll.total})${roll.isDoubles ? ' — Doubles!' : ''}.`,
    { actorId: player.id },
  );

  // Jailed player rolling for doubles
  if (player.inJail) {
    if (roll.isDoubles) {
      releasePlayerFromJail(state, player.id);
      appendLog(state, rng, 'JAIL', `${player.nickname} rolled doubles and escaped Prison!`, {
        actorId: player.id,
      });
      events.push({ type: 'RELEASED_FROM_JAIL', playerId: player.id, method: 'DOUBLES' });
      const move = advancePlayerSteps(state, player.id, roll.total);
      events.push({
        type: 'PLAYER_MOVED',
        playerId: player.id,
        from: move.from,
        to: move.to,
        passedStart: move.passedStart,
        startBonus: move.startBonus,
      });
      if (move.passedStart) {
        processStartPassLoanEmi(state, player.id, rng, events);
      }
      // Escaping jail via doubles does NOT grant an extra roll
      resolveLanding(state, player.id, roll.total, false, rng, events);
      return { ok: true, state, events };
    }

    player.jailTurns += 1;
    if (player.jailTurns >= MAX_JAIL_TURNS) {
      releasePlayerFromJail(state, player.id);
      events.push({ type: 'RELEASED_FROM_JAIL', playerId: player.id, method: 'FORCED_BAIL' });
      const paidBail = chargeOrCreateDebt(state, rng, events, {
        debtorId: player.id,
        creditorId: null,
        amount: JAIL_BAIL_AMOUNT,
        reason: 'Mandatory 3rd-turn Prison bail',
        addToVacationPot: true,
        resumePhase: 'POST_ROLL_ACTIONS',
        grantExtraTurnOnResolve: false,
      });
      if (!paidBail) {
        return { ok: true, state, events };
      }
      appendLog(
        state,
        rng,
        'JAIL',
        `${player.nickname} paid mandatory $${JAIL_BAIL_AMOUNT} bail on turn 3 and moved ${roll.total} spaces.`,
        { actorId: player.id, amount: JAIL_BAIL_AMOUNT },
      );
      const move = advancePlayerSteps(state, player.id, roll.total);
      events.push({
        type: 'PLAYER_MOVED',
        playerId: player.id,
        from: move.from,
        to: move.to,
        passedStart: move.passedStart,
        startBonus: move.startBonus,
      });
      if (move.passedStart) {
        processStartPassLoanEmi(state, player.id, rng, events);
      }
      resolveLanding(state, player.id, roll.total, false, rng, events);
      return { ok: true, state, events };
    }

    appendLog(
      state,
      rng,
      'JAIL',
      `${player.nickname} stays in Prison (attempt ${player.jailTurns}/${MAX_JAIL_TURNS}).`,
      { actorId: player.id },
    );
    finishTurnTransition(state, false);
    return { ok: true, state, events };
  }

  // Normal turn doubles tracking
  if (roll.isDoubles) {
    player.consecutiveDoubles += 1;
    if (state.settings.threeDoublesToJail && player.consecutiveDoubles >= 3) {
      sendPlayerToJail(state, player.id);
      appendLog(
        state,
        rng,
        'JAIL',
        `${player.nickname} rolled 3 consecutive doubles and was sent to Prison!`,
        { actorId: player.id },
      );
      events.push({ type: 'SENT_TO_JAIL', playerId: player.id, reason: 'Three consecutive doubles' });
      finishTurnTransition(state, false);
      return { ok: true, state, events };
    }
  } else {
    player.consecutiveDoubles = 0;
  }

  const move = advancePlayerSteps(state, player.id, roll.total);
  events.push({
    type: 'PLAYER_MOVED',
    playerId: player.id,
    from: move.from,
    to: move.to,
    passedStart: move.passedStart,
    startBonus: move.startBonus,
  });

  if (move.passedStart && move.startBonus > 0) {
    appendLog(
      state,
      rng,
      'MOVE',
      `${player.nickname} passed Start and collected $${move.startBonus}.`,
      { actorId: player.id, tileId: 0, amount: move.startBonus },
    );
  }
  if (move.passedStart) {
    processStartPassLoanEmi(state, player.id, rng, events);
  }

  const grantExtraTurn = roll.isDoubles && state.settings.doublesExtraTurn;
  resolveLanding(state, player.id, roll.total, grantExtraTurn, rng, events);
  return { ok: true, state, events };
}

export function applyGameAction(
  currentState: GameState,
  actorId: string,
  action: GameAction,
  rng: RngProvider = createDefaultRng(),
): ActionResult {
  if (currentState.phase === 'GAME_OVER') {
    return fail('INVALID_PHASE', 'Game is already finished.');
  }

  const actor = currentState.players[actorId];
  if (!actor) {
    return fail('PLAYER_NOT_FOUND', 'Player does not exist in this game.');
  }
  if (actor.isBankrupt) {
    return fail('PLAYER_BANKRUPT', 'Bankrupt players cannot perform game actions.');
  }

  const state = structuredClone(currentState);
  const events: GameDomainEvent[] = [];
  const isCurrentTurn = getCurrentPlayerId(state) === actorId;

  switch (action.type) {
    case 'ROLL_DICE': {
      const result = handleRollDice(state, actorId, rng, events);
      if (result.ok) {
        result.state.version += 1;
      }
      return result;
    }

    case 'BUY_PROPERTY': {
      if (state.phase !== 'AWAITING_BUY_DECISION') {
        return fail('INVALID_PHASE', 'No property awaiting purchase.');
      }
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', notYourTurnMessage(state));
      }
      const tileId = state.pendingPurchaseTileId;
      if (tileId === null) {
        return fail('INVALID_TARGET', 'No pending property.');
      }
      const tile = getTileById(state.settings.mapId, tileId);
      const prop = state.properties[tileId];
      const player = state.players[actorId]!;
      if (!isPurchasableTile(tile) || !prop || prop.ownerId !== null) {
        return fail('INVALID_TARGET', 'Property is not available for purchase.');
      }
      if (player.cash < tile.price) {
        return fail('INSUFFICIENT_FUNDS', `Need $${tile.price} to buy ${tile.name}.`);
      }

      player.cash -= tile.price;
      player.stats.propertiesBought += 1;
      prop.ownerId = player.id;
      state.pendingPurchaseTileId = null;

      appendLog(state, rng, 'PURCHASE', `${player.nickname} bought ${tile.name} for $${tile.price}.`, {
        actorId: player.id,
        tileId: tile.id,
        amount: tile.price,
      });
      events.push({ type: 'PROPERTY_BOUGHT', playerId: player.id, tileId: tile.id, price: tile.price });

      finishTurnTransition(state, state.extraTurnPending);
      state.version += 1;
      return { ok: true, state, events };
    }

    case 'DECLINE_PROPERTY': {
      if (state.phase !== 'AWAITING_BUY_DECISION') {
        return fail('INVALID_PHASE', 'No property awaiting purchase decision.');
      }
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', notYourTurnMessage(state));
      }
      const tileId = state.pendingPurchaseTileId;
      if (tileId === null) {
        return fail('INVALID_TARGET', 'No pending property.');
      }

      const tile = getTileById(state.settings.mapId, tileId);
      const player = state.players[actorId]!;
      const grantExtraTurn = state.extraTurnPending;
      state.pendingPurchaseTileId = null;

      appendLog(state, rng, 'PURCHASE', `${player.nickname} declined to buy ${tile.name}.`, {
        actorId: player.id,
        tileId,
      });

      if (state.settings.auctionDeclinedProperties) {
        const auction = startPropertyAuction(
          state,
          tileId,
          grantExtraTurn ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
          grantExtraTurn,
          rng,
        );
        events.push({ type: 'AUCTION_STARTED', tileId, endsAt: auction.endsAt });
      } else {
        finishTurnTransition(state, grantExtraTurn);
      }

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'PLACE_BID': {
      const bidResult = applyAuctionBid(state, actorId, action.amount, rng);
      if (!bidResult.ok) {
        return fail(bidResult.code, bidResult.error);
      }
      const auction = state.activeAuction!;
      events.push({
        type: 'AUCTION_BID',
        playerId: actorId,
        tileId: auction.tileId,
        amount: action.amount,
        endsAt: bidResult.endsAt,
      });

      // If only 1 player remains active in the auction, finalize immediately
      const remaining = auction.eligiblePlayerIds.filter(
        (id) => !auction.passedPlayerIds.includes(id),
      );
      if (remaining.length === 1 && remaining[0] === actorId) {
        const done = finalizeAuction(state, rng);
        events.push(...done.events);
        finishTurnTransition(state, done.grantExtraTurnOnResolve, rng.now());
      }

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'PASS_AUCTION': {
      const passResult = applyAuctionPass(state, actorId, rng);
      if (!passResult.ok) {
        return fail(passResult.code, passResult.error);
      }
      if (passResult.shouldFinalize) {
        const done = finalizeAuction(state, rng);
        events.push(...done.events);
        finishTurnTransition(state, done.grantExtraTurnOnResolve, rng.now());
      }
      state.version += 1;
      return { ok: true, state, events };
    }

    case 'BUILD_HOUSE': {
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', 'You can only build on your own turn.');
      }
      if (state.phase !== 'WAITING_FOR_ROLL' && state.phase !== 'POST_ROLL_ACTIONS') {
        return fail('INVALID_PHASE', 'Resolve the current action before building.');
      }
      if (isPropertyPledgedCollateral(state, action.tileId)) {
        return fail('RULE_VIOLATION', 'Repay your Bank Loan before building on collateral property.');
      }
      const check = validateBuildHouse(state, actorId, action.tileId);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const player = state.players[actorId]!;
      const prop = state.properties[action.tileId]!;
      const tile = getTileById(state.settings.mapId, action.tileId);

      player.cash -= check.cost;
      prop.houses += 1;
      reconcileBankSupply(state);

      appendLog(
        state,
        rng,
        'BUILD',
        `${player.nickname} built a ${check.isHotelUpgrade ? 'hotel' : 'house'} on ${tile.name} for $${check.cost}.`,
        { actorId: player.id, tileId: tile.id, amount: check.cost },
      );
      events.push({
        type: 'BUILDING_CHANGED',
        playerId: player.id,
        tileId: tile.id,
        houses: prop.houses,
        delta: 1,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'BUILD_HOTEL': {
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', 'You can only build hotels on your own turn.');
      }
      if (state.phase !== 'WAITING_FOR_ROLL' && state.phase !== 'POST_ROLL_ACTIONS') {
        return fail('INVALID_PHASE', 'Resolve the current action before building a hotel.');
      }
      if (isPropertyPledgedCollateral(state, action.tileId)) {
        return fail('RULE_VIOLATION', 'Repay your Bank Loan before building on collateral property.');
      }

      const check = validateBuildHotel(state, actorId, action.tileId);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const player = state.players[actorId]!;
      const prop = state.properties[action.tileId]!;
      const tile = getTileById(state.settings.mapId, action.tileId);
      const delta = Math.max(1, HOTEL_LEVEL - prop.houses);

      player.cash -= check.cost;
      prop.houses = HOTEL_LEVEL;
      reconcileBankSupply(state);

      appendLog(
        state,
        rng,
        'BUILD',
        `${player.nickname} constructed a Hotel on ${tile.name} for $${check.cost}.`,
        { actorId: player.id, tileId: tile.id, amount: check.cost },
      );
      events.push({
        type: 'BUILDING_CHANGED',
        playerId: player.id,
        tileId: tile.id,
        houses: HOTEL_LEVEL,
        delta,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'SELL_HOUSE': {
      const isDebtorRaisingFunds =
        state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === actorId;
      if (!canLiquidateInPhase(state.phase, isCurrentTurn, isDebtorRaisingFunds)) {
        if (!isDebtorRaisingFunds && !isCurrentTurn) {
          return fail('NOT_YOUR_TURN', 'You can only sell buildings on your turn or to pay debt.');
        }
        return fail('INVALID_PHASE', 'Cannot sell buildings right now.');
      }

      const check = validateSellHouse(state, actorId, action.tileId);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const player = state.players[actorId]!;
      const prop = state.properties[action.tileId]!;
      const tile = getTileById(state.settings.mapId, action.tileId);

      player.cash += check.refund;
      prop.houses -= 1;
      reconcileBankSupply(state);

      appendLog(
        state,
        rng,
        'BUILD',
        `${player.nickname} sold a ${check.isHotelDowngrade ? 'hotel' : 'house'} on ${tile.name} for $${check.refund}.`,
        { actorId: player.id, tileId: tile.id, amount: check.refund },
      );
      events.push({
        type: 'BUILDING_CHANGED',
        playerId: player.id,
        tileId: tile.id,
        houses: prop.houses,
        delta: -1,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'MORTGAGE_PROPERTY': {
      const isDebtorRaisingFunds =
        state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === actorId;
      if (!canLiquidateInPhase(state.phase, isCurrentTurn, isDebtorRaisingFunds)) {
        if (!isDebtorRaisingFunds && !isCurrentTurn) {
          return fail('NOT_YOUR_TURN', 'You can only mortgage on your turn or to settle debt.');
        }
        return fail('INVALID_PHASE', 'Cannot mortgage right now.');
      }
      if (isPropertyPledgedCollateral(state, action.tileId)) {
        return fail('RULE_VIOLATION', 'Cannot mortgage a property pledged as Bank Loan collateral.');
      }

      const check = validateMortgage(state, actorId, action.tileId);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const player = state.players[actorId]!;
      const prop = state.properties[action.tileId]!;
      const tile = getTileById(state.settings.mapId, action.tileId);

      prop.mortgaged = true;
      player.cash += check.payout;

      appendLog(
        state,
        rng,
        'MORTGAGE',
        `${player.nickname} mortgaged ${tile.name} for $${check.payout}.`,
        { actorId: player.id, tileId: tile.id, amount: check.payout },
      );
      events.push({
        type: 'MORTGAGE_CHANGED',
        playerId: player.id,
        tileId: tile.id,
        mortgaged: true,
        amount: check.payout,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'UNMORTGAGE_PROPERTY': {
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', 'You can only unmortgage on your own turn.');
      }
      if (
        state.phase !== 'WAITING_FOR_ROLL' &&
        state.phase !== 'AWAITING_BUY_DECISION' &&
        state.phase !== 'POST_ROLL_ACTIONS'
      ) {
        return fail('INVALID_PHASE', 'Cannot unmortgage right now.');
      }

      const check = validateUnmortgage(state, actorId, action.tileId);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const player = state.players[actorId]!;
      const prop = state.properties[action.tileId]!;
      const tile = getTileById(state.settings.mapId, action.tileId);

      prop.mortgaged = false;
      player.cash -= check.cost;

      appendLog(
        state,
        rng,
        'MORTGAGE',
        `${player.nickname} unmortgaged ${tile.name} for $${check.cost}.`,
        { actorId: player.id, tileId: tile.id, amount: check.cost },
      );
      events.push({
        type: 'MORTGAGE_CHANGED',
        playerId: player.id,
        tileId: tile.id,
        mortgaged: false,
        amount: check.cost,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'SELL_PROPERTY': {
      const isDebtorRaisingFunds =
        state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === actorId;
      if (!canLiquidateInPhase(state.phase, isCurrentTurn, isDebtorRaisingFunds)) {
        if (!isDebtorRaisingFunds && !isCurrentTurn) {
          return fail('NOT_YOUR_TURN', 'You can only delete properties on your turn or to pay debt.');
        }
        return fail('INVALID_PHASE', 'Cannot delete properties right now.');
      }
      if (isPropertyPledgedCollateral(state, action.tileId)) {
        return fail('RULE_VIOLATION', 'Cannot return a property pledged as Bank Loan collateral.');
      }

      const tile = getTileById(state.settings.mapId, action.tileId);
      const prop = state.properties[action.tileId];
      if (!isPurchasableTile(tile) || !prop || prop.ownerId !== actorId) {
        return fail('INVALID_TARGET', 'You do not own this property.');
      }

      if (prop.houses > 0) {
        return fail('RULE_VIOLATION', 'Sell all buildings on this property before deleting it.');
      }

      if (tile.type === 'STREET') {
        const groupHasBuildings = Object.values(state.properties).some((otherProp) => {
          if (otherProp.houses <= 0) return false;
          const otherTile = getTileById(state.settings.mapId, otherProp.tileId);
          return otherTile.type === 'STREET' && otherTile.colorGroup === tile.colorGroup;
        });
        if (groupHasBuildings) {
          return fail(
            'RULE_VIOLATION',
            'Sell all houses and hotels in this color group before deleting this property.',
          );
        }
      }

      const player = state.players[actorId]!;
      const wasMortgaged = prop.mortgaged;
      const refund = wasMortgaged
        ? Math.max(0, tile.price - tile.mortgageValue)
        : tile.price;

      prop.ownerId = null;
      prop.mortgaged = false;
      prop.houses = 0;
      player.cash += refund;

      // Auto-cancel any pending trades referencing this returned property
      for (const trade of state.trades) {
        if (
          trade.status === 'PENDING' &&
          (trade.offered.propertyIds.includes(action.tileId) ||
            trade.requested.propertyIds.includes(action.tileId))
        ) {
          trade.status = 'CANCELLED';
          events.push({ type: 'TRADE_UPDATED', tradeId: trade.id, status: 'CANCELLED' });
        }
      }

      appendLog(
        state,
        rng,
        'PURCHASE',
        wasMortgaged
          ? `${player.nickname} returned mortgaged ${tile.name} to the Bank for $${refund} (remaining 50%).`
          : `${player.nickname} returned ${tile.name} to the Bank for a full $${refund} refund.`,
        { actorId: player.id, tileId: tile.id, amount: refund },
      );

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'TAKE_LOAN': {
      if (!state.settings.bankLoansEnabled) {
        return fail('FEATURE_DISABLED', 'Bank Loans are disabled in this room.');
      }
      const isDebtor = state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === actorId;
      const allowedPhase =
        isDebtor ||
        (isCurrentTurn &&
          (state.phase === 'WAITING_FOR_ROLL' ||
            state.phase === 'AWAITING_BUY_DECISION' ||
            state.phase === 'POST_ROLL_ACTIONS'));
      if (!allowedPhase) {
        return fail(
          isCurrentTurn ? 'INVALID_PHASE' : 'NOT_YOUR_TURN',
          isCurrentTurn
            ? 'Cannot take a Bank Loan during the current action.'
            : 'You can only take a Bank Loan on your turn or while settling debt.',
        );
      }

      const player = state.players[actorId]!;
      if (player.activeLoan) {
        return fail('RULE_VIOLATION', 'You already have an active Bank Loan. Repay it first.');
      }
      if ((player.loansTakenCount ?? 0) >= BANK_LOAN_CONFIG.maxLoansPerMatch) {
        return fail(
          'RULE_VIOLATION',
          `Match loan limit reached (${BANK_LOAN_CONFIG.maxLoansPerMatch} loans max per match).`,
        );
      }

      const rating: CreditRating = player.creditRating ?? 'STANDARD';
      const maxAllowed = BANK_LOAN_CONFIG.maxAmountByCredit[rating][action.tier];
      if (
        !Number.isInteger(action.amount) ||
        action.amount < BANK_LOAN_CONFIG.minAmount ||
        action.amount > maxAllowed ||
        action.amount % BANK_LOAN_CONFIG.amountStep !== 0
      ) {
        return fail(
          'RULE_VIOLATION',
          `Loan amount must be between $${BANK_LOAN_CONFIG.minAmount} and $${maxAllowed} (in $${BANK_LOAN_CONFIG.amountStep} steps) for your ${rating} credit rating.`,
        );
      }

      let resolvedCollateralId: number | null = null;
      if (action.tier === 'STANDARD') {
        if (action.collateralTileId === undefined || action.collateralTileId === null) {
          return fail('INVALID_TARGET', 'Select an unmortgaged property as collateral for a Standard Loan.');
        }
        const tile = getTileById(state.settings.mapId, action.collateralTileId);
        const prop = state.properties[action.collateralTileId];
        if (!isPurchasableTile(tile) || !prop || prop.ownerId !== actorId) {
          return fail('INVALID_TARGET', 'You must own the selected collateral property.');
        }
        if (prop.mortgaged) {
          return fail('RULE_VIOLATION', 'Mortgaged properties cannot be used as loan collateral.');
        }
        if (prop.houses > 0) {
          return fail('RULE_VIOLATION', 'Sell buildings on this property before pledging it as collateral.');
        }
        if (tile.type === 'STREET') {
          const groupHasBuildings = Object.values(state.properties).some((otherProp) => {
            if (otherProp.houses <= 0) return false;
            const otherTile = getTileById(state.settings.mapId, otherProp.tileId);
            return otherTile.type === 'STREET' && otherTile.colorGroup === tile.colorGroup;
          });
          if (groupHasBuildings) {
            return fail(
              'RULE_VIOLATION',
              'Cannot pledge a property from a color group that has buildings.',
            );
          }
        }
        resolvedCollateralId = tile.id;
      }

      const quote = getLoanTerms(action.tier, rating, action.amount);
      player.cash += action.amount;
      player.loansTakenCount = (player.loansTakenCount ?? 0) + 1;
      player.activeLoan = {
        id: rng.nextId('loan'),
        tier: action.tier,
        principal: action.amount,
        totalOwed: quote.totalOwed,
        remainingBalance: quote.totalOwed,
        interestPercent: quote.interestPercent,
        earlyPayoffInterestPercent: quote.earlyPayoffInterestPercent,
        turnsElapsed: 0,
        emiPerStartPass: quote.emiPerStartPass,
        turnsRemaining: quote.turnsRemaining,
        collateralTileId: resolvedCollateralId,
        isDefaulted: false,
        defaultGraceTurnsLeft: null,
      };

      // Cancel any pending trades involving the newly pledged collateral property
      if (resolvedCollateralId !== null) {
        for (const trade of state.trades) {
          if (
            trade.status === 'PENDING' &&
            (trade.offered.propertyIds.includes(resolvedCollateralId) ||
              trade.requested.propertyIds.includes(resolvedCollateralId))
          ) {
            trade.status = 'CANCELLED';
            events.push({ type: 'TRADE_UPDATED', tradeId: trade.id, status: 'CANCELLED' });
          }
        }
      }

      const collateralLabel =
        resolvedCollateralId !== null
          ? ` (Collateral: ${getTileById(state.settings.mapId, resolvedCollateralId).name}, EMI $${quote.emiPerStartPass}/Start)`
          : ` (Due in ${quote.turnsRemaining} turns)`;
      appendLog(
        state,
        rng,
        'LOAN',
        `${player.nickname} took a $${action.amount} ${action.tier === 'STANDARD' ? 'Standard' : 'Express'} Bank Loan — $${quote.totalOwed} due${collateralLabel}.`,
        { actorId: player.id, tileId: resolvedCollateralId ?? undefined, amount: action.amount },
      );
      events.push({
        type: 'LOAN_TAKEN',
        playerId: player.id,
        tier: action.tier,
        principal: action.amount,
        totalOwed: quote.totalOwed,
        collateralTileId: resolvedCollateralId,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'REPAY_LOAN': {
      if (!state.settings.bankLoansEnabled) {
        return fail('FEATURE_DISABLED', 'Bank Loans are disabled in this room.');
      }
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', 'You can only repay your Bank Loan on your turn.');
      }
      if (
        state.phase !== 'WAITING_FOR_ROLL' &&
        state.phase !== 'AWAITING_BUY_DECISION' &&
        state.phase !== 'POST_ROLL_ACTIONS'
      ) {
        return fail('INVALID_PHASE', 'Resolve the current action before repaying your loan.');
      }

      const player = state.players[actorId]!;
      const loan = player.activeLoan;
      if (!loan) {
        return fail('RULE_VIOLATION', 'You do not have an active Bank Loan.');
      }

      const payoff = getLoanPayoffInfo(loan);
      const requestedAmount = action.amount;
      const isFullPayoff =
        requestedAmount === undefined || requestedAmount >= payoff.fullPayoffAmount;

      if (isFullPayoff) {
        if (player.cash < payoff.fullPayoffAmount) {
          return fail(
            'INSUFFICIENT_FUNDS',
            `Need $${payoff.fullPayoffAmount} to pay off your loan in full.`,
          );
        }

        const hadDefault = loan.isDefaulted;
        player.cash -= payoff.fullPayoffAmount;
        player.activeLoan = null;
        const newRating = upgradeCreditRatingOnRepay(player, hadDefault);

        appendLog(
          state,
          rng,
          'LOAN',
          payoff.isEarlyDiscount
            ? `${player.nickname} repaid their Bank Loan early for $${payoff.fullPayoffAmount} (saved $${payoff.discountSaved} discount)! Credit: ${newRating}.`
            : `${player.nickname} repaid their Bank Loan in full ($${payoff.fullPayoffAmount}). Credit: ${newRating}.`,
          { actorId: player.id, amount: payoff.fullPayoffAmount },
        );
        events.push({
          type: 'LOAN_REPAID',
          playerId: player.id,
          amount: payoff.fullPayoffAmount,
          remainingBalance: 0,
          paidInFull: true,
        });

        state.version += 1;
        return { ok: true, state, events };
      }

      // Partial repayment
      if (!Number.isInteger(requestedAmount) || requestedAmount < 50) {
        return fail('RULE_VIOLATION', 'Partial loan repayment must be at least $50.');
      }
      if (player.cash < requestedAmount) {
        return fail('INSUFFICIENT_FUNDS', `Need $${requestedAmount} to make this loan payment.`);
      }

      player.cash -= requestedAmount;
      loan.remainingBalance = Math.max(0, loan.remainingBalance - requestedAmount);

      if (
        loan.isDefaulted &&
        requestedAmount >= Math.min(loan.emiPerStartPass, loan.remainingBalance + requestedAmount)
      ) {
        loan.isDefaulted = false;
        loan.defaultGraceTurnsLeft = null;
      }

      appendLog(
        state,
        rng,
        'LOAN',
        `${player.nickname} paid $${requestedAmount} toward their Bank Loan ($${loan.remainingBalance} left).`,
        { actorId: player.id, amount: requestedAmount },
      );
      events.push({
        type: 'LOAN_REPAID',
        playerId: player.id,
        amount: requestedAmount,
        remainingBalance: loan.remainingBalance,
        paidInFull: false,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'BUYOUT_LOAN': {
      if (!state.settings.bankLoansEnabled) {
        return fail('FEATURE_DISABLED', 'Bank Loans are disabled in this room.');
      }
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', 'You can only execute a Hostile Loan Buyout on your turn.');
      }
      if (state.phase !== 'WAITING_FOR_ROLL' && state.phase !== 'POST_ROLL_ACTIONS') {
        return fail('INVALID_PHASE', 'Resolve the current action before buying out a loan.');
      }
      if (action.targetPlayerId === actorId) {
        return fail('INVALID_TARGET', 'Use Repay Loan to settle your own loan.');
      }

      const buyer = state.players[actorId]!;
      const debtor = state.players[action.targetPlayerId];
      if (!debtor || debtor.isBankrupt) {
        return fail('PLAYER_NOT_FOUND', 'Target player not found.');
      }
      const loan = debtor.activeLoan;
      if (!loan || !loan.isDefaulted || loan.collateralTileId === null) {
        return fail(
          'RULE_VIOLATION',
          'Hostile Buyout is only available on defaulted collateral loans.',
        );
      }

      const buyoutCost = loan.remainingBalance;
      if (buyer.cash < buyoutCost) {
        return fail(
          'INSUFFICIENT_FUNDS',
          `Need $${buyoutCost} to buy out ${debtor.nickname}'s defaulted loan.`,
        );
      }

      const tileId = loan.collateralTileId;
      const prop = state.properties[tileId];
      const tile = getTileById(state.settings.mapId, tileId);
      if (!prop || prop.ownerId !== debtor.id) {
        return fail('INVALID_TARGET', 'Collateral property is no longer available.');
      }

      buyer.cash -= buyoutCost;
      prop.ownerId = buyer.id;
      prop.mortgaged = false;
      prop.houses = 0;
      debtor.activeLoan = null;

      for (const trade of state.trades) {
        if (
          trade.status === 'PENDING' &&
          (trade.offered.propertyIds.includes(tileId) ||
            trade.requested.propertyIds.includes(tileId))
        ) {
          trade.status = 'CANCELLED';
          events.push({ type: 'TRADE_UPDATED', tradeId: trade.id, status: 'CANCELLED' });
        }
      }

      appendLog(
        state,
        rng,
        'LOAN',
        `HOSTILE BUYOUT! ${buyer.nickname} paid $${buyoutCost} to clear ${debtor.nickname}'s defaulted loan and seized ${tile.name}!`,
        { actorId: buyer.id, tileId, amount: buyoutCost },
      );
      events.push({
        type: 'LOAN_BUYOUT',
        buyerId: buyer.id,
        debtorId: debtor.id,
        tileId,
        amount: buyoutCost,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'PAY_JAIL_BAIL': {
      if (!isCurrentTurn || state.phase !== 'WAITING_FOR_ROLL') {
        return fail('INVALID_PHASE', 'You can only pay bail at the start of your turn.');
      }
      const check = validatePayJailBail(state, actorId);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const player = state.players[actorId]!;
      player.cash -= JAIL_BAIL_AMOUNT;
      if (state.settings.vacationPotEnabled) {
        state.vacationPot += JAIL_BAIL_AMOUNT;
      }
      releasePlayerFromJail(state, player.id);

      appendLog(
        state,
        rng,
        'JAIL',
        `${player.nickname} paid $${JAIL_BAIL_AMOUNT} bail and is free to roll!`,
        { actorId: player.id, amount: JAIL_BAIL_AMOUNT },
      );
      events.push({ type: 'RELEASED_FROM_JAIL', playerId: player.id, method: 'BAIL' });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'USE_JAIL_CARD': {
      if (!isCurrentTurn || state.phase !== 'WAITING_FOR_ROLL') {
        return fail('INVALID_PHASE', 'You can only use a Prison card at the start of your turn.');
      }
      const check = validateUseJailCard(state, actorId);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const player = state.players[actorId]!;
      consumeAndReturnJailCard(state, player.id);
      releasePlayerFromJail(state, player.id);

      appendLog(
        state,
        rng,
        'JAIL',
        `${player.nickname} used a Get Out of Prison Free card and is free to roll!`,
        { actorId: player.id },
      );
      events.push({ type: 'RELEASED_FROM_JAIL', playerId: player.id, method: 'CARD' });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'CHOOSE_TAX_OPTION': {
      if (state.phase !== 'TAX_DECISION' || !state.pendingTax) {
        return fail('INVALID_PHASE', 'No tax decision pending.');
      }
      if (state.pendingTax.playerId !== actorId) {
        return fail('NOT_YOUR_TURN', 'Not your tax decision.');
      }

      const pendingTax = state.pendingTax;
      const amount =
        action.choice === 'FLAT' ? pendingTax.flatAmount : pendingTax.percentAmount;
      const reason =
        action.choice === 'FLAT' ? 'Income Tax (Flat)' : 'Income Tax (10% Net Worth)';
      state.pendingTax = null;

      const paid = chargeOrCreateDebt(state, rng, events, {
        debtorId: actorId,
        creditorId: null,
        amount,
        reason,
        addToVacationPot: true,
        resumePhase: pendingTax.grantExtraTurnOnResolve ? 'WAITING_FOR_ROLL' : 'POST_ROLL_ACTIONS',
        grantExtraTurnOnResolve: pendingTax.grantExtraTurnOnResolve,
        tileId: pendingTax.tileId,
        isTax: true,
      });

      if (paid) {
        finishTurnTransition(state, pendingTax.grantExtraTurnOnResolve);
      }

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'ACKNOWLEDGE_CARD': {
      if (state.phase !== 'CARD_REVEAL' || !state.pendingCard) {
        return fail('INVALID_PHASE', 'No card awaiting acknowledgement.');
      }
      if (state.pendingCard.drawnByPlayerId !== actorId) {
        return fail('NOT_YOUR_TURN', 'Only the player who drew the card can resolve it.');
      }

      resolveDrawnCard(state, rng, events);
      state.version += 1;
      return { ok: true, state, events };
    }

    case 'PROPOSE_TRADE': {
      if (state.phase === 'AUCTION_ACTIVE') {
        return fail('INVALID_PHASE', 'Cannot propose trades during an active auction.');
      }

      for (const tid of [...action.offered.propertyIds, ...action.requested.propertyIds]) {
        if (isPropertyPledgedCollateral(state, tid)) {
          return fail('TRADE_INVALID', 'Cannot trade a property pledged as Bank Loan collateral.');
        }
      }
      if (
        areTeammates(state, actorId, action.recipientId) &&
        action.offered.cash > 0 &&
        state.players[actorId]?.activeLoan
      ) {
        return fail(
          'TRADE_INVALID',
          'Cannot transfer cash to teammates while carrying an active Bank Loan.',
        );
      }

      const check = validateProposeTrade(
        state,
        actorId,
        action.recipientId,
        action.offered,
        action.requested,
      );
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      const trade: TradeOffer = {
        id: rng.nextId('trade'),
        proposerId: actorId,
        recipientId: action.recipientId,
        offered: {
          cash: action.offered.cash,
          propertyIds: [...action.offered.propertyIds],
          jailFreeCards: action.offered.jailFreeCards,
        },
        requested: {
          cash: action.requested.cash,
          propertyIds: [...action.requested.propertyIds],
          jailFreeCards: action.requested.jailFreeCards,
        },
        status: 'PENDING',
        createdAt: rng.now(),
        parentTradeId: null,
      };

      state.trades.push(trade);
      const proposer = state.players[actorId]!;
      const recipient = state.players[action.recipientId]!;
      appendLog(
        state,
        rng,
        'TRADE',
        `${proposer.nickname} offered ${recipient.nickname}: ${describeTradeBundle(state, trade.offered)} for ${describeTradeBundle(state, trade.requested)}.`,
        { actorId: proposer.id },
      );
      events.push({ type: 'TRADE_UPDATED', tradeId: trade.id, status: 'PROPOSED' });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'ACCEPT_TRADE': {
      if (state.phase === 'AUCTION_ACTIVE') {
        return fail('INVALID_PHASE', 'Cannot accept trades during an active auction.');
      }

      const trade = state.trades.find((t) => t.id === action.tradeId);
      if (!trade) {
        return fail('TRADE_INVALID', 'Trade offer not found.');
      }

      for (const tid of [...trade.offered.propertyIds, ...trade.requested.propertyIds]) {
        if (isPropertyPledgedCollateral(state, tid)) {
          return fail('TRADE_INVALID', 'Cannot trade a property pledged as Bank Loan collateral.');
        }
      }
      if (
        areTeammates(state, trade.proposerId, trade.recipientId) &&
        ((trade.offered.cash > 0 && state.players[trade.proposerId]?.activeLoan) ||
          (trade.requested.cash > 0 && state.players[trade.recipientId]?.activeLoan))
      ) {
        return fail(
          'TRADE_INVALID',
          'Cannot transfer cash between teammates while carrying an active Bank Loan.',
        );
      }

      const check = validateAcceptTrade(state, actorId, trade);
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      executeTradeTransfer(state, trade);
      const proposer = state.players[trade.proposerId]!;
      const recipient = state.players[trade.recipientId]!;
      appendLog(
        state,
        rng,
        'TRADE',
        `Trade completed: ${proposer.nickname} (${describeTradeBundle(state, trade.offered)}) ⇄ ${recipient.nickname} (${describeTradeBundle(state, trade.requested)}).`,
        { actorId: recipient.id },
      );
      events.push({ type: 'TRADE_UPDATED', tradeId: trade.id, status: 'ACCEPTED' });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'REJECT_TRADE': {
      const trade = state.trades.find((t) => t.id === action.tradeId);
      if (!trade || trade.status !== 'PENDING') {
        return fail('TRADE_INVALID', 'Pending trade offer not found.');
      }
      if (trade.recipientId !== actorId) {
        return fail('TRADE_INVALID', 'Only the recipient can reject a trade.');
      }

      trade.status = 'REJECTED';
      const recipient = state.players[actorId]!;
      const proposer = state.players[trade.proposerId];
      appendLog(
        state,
        rng,
        'TRADE',
        `${recipient.nickname} declined ${proposer?.nickname ?? 'player'}'s trade offer.`,
        { actorId: recipient.id },
      );
      events.push({ type: 'TRADE_UPDATED', tradeId: trade.id, status: 'REJECTED' });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'CANCEL_TRADE': {
      const trade = state.trades.find((t) => t.id === action.tradeId);
      if (!trade || trade.status !== 'PENDING') {
        return fail('TRADE_INVALID', 'Pending trade offer not found.');
      }
      if (trade.proposerId !== actorId) {
        return fail('TRADE_INVALID', 'Only the proposer can cancel a trade.');
      }

      trade.status = 'CANCELLED';
      const canceller = state.players[actorId];
      const cancelTarget = state.players[trade.recipientId];
      appendLog(
        state,
        rng,
        'TRADE',
        `${canceller?.nickname ?? 'Player'} cancelled the trade offer to ${cancelTarget?.nickname ?? 'player'}.`,
        { actorId },
      );
      events.push({ type: 'TRADE_UPDATED', tradeId: trade.id, status: 'CANCELLED' });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'COUNTER_TRADE': {
      if (state.phase === 'AUCTION_ACTIVE') {
        return fail('INVALID_PHASE', 'Cannot counteroffer during an active auction.');
      }

      const original = state.trades.find((t) => t.id === action.tradeId);
      if (!original || original.status !== 'PENDING') {
        return fail('TRADE_INVALID', 'Original trade offer is no longer pending.');
      }
      if (original.recipientId !== actorId) {
        return fail('TRADE_INVALID', 'Only the recipient can send a counteroffer.');
      }

      for (const tid of [...action.offered.propertyIds, ...action.requested.propertyIds]) {
        if (isPropertyPledgedCollateral(state, tid)) {
          return fail('TRADE_INVALID', 'Cannot trade a property pledged as Bank Loan collateral.');
        }
      }
      if (
        areTeammates(state, actorId, original.proposerId) &&
        action.offered.cash > 0 &&
        state.players[actorId]?.activeLoan
      ) {
        return fail(
          'TRADE_INVALID',
          'Cannot transfer cash to teammates while carrying an active Bank Loan.',
        );
      }

      const check = validateProposeTrade(
        state,
        actorId,
        original.proposerId,
        action.offered,
        action.requested,
      );
      if (!check.valid) {
        return fail(check.code, check.error);
      }

      original.status = 'COUNTERED';
      const counter: TradeOffer = {
        id: rng.nextId('trade'),
        proposerId: actorId,
        recipientId: original.proposerId,
        offered: {
          cash: action.offered.cash,
          propertyIds: [...action.offered.propertyIds],
          jailFreeCards: action.offered.jailFreeCards,
        },
        requested: {
          cash: action.requested.cash,
          propertyIds: [...action.requested.propertyIds],
          jailFreeCards: action.requested.jailFreeCards,
        },
        status: 'PENDING',
        createdAt: rng.now(),
        parentTradeId: original.id,
      };
      state.trades.push(counter);

      const sender = state.players[actorId]!;
      const target = state.players[original.proposerId]!;
      appendLog(
        state,
        rng,
        'TRADE',
        `${sender.nickname} countered ${target.nickname}: ${describeTradeBundle(state, counter.offered)} for ${describeTradeBundle(state, counter.requested)}.`,
        { actorId: sender.id },
      );
      events.push({ type: 'TRADE_UPDATED', tradeId: original.id, status: 'COUNTERED' });
      events.push({ type: 'TRADE_UPDATED', tradeId: counter.id, status: 'PROPOSED' });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'REQUEST_EXTRA_TIME': {
      if (state.phase === 'GAME_OVER' || state.phase === 'AUCTION_ACTIVE') {
        return fail(
          'INVALID_PHASE',
          state.phase === 'AUCTION_ACTIVE'
            ? 'Extra time cannot be requested during an auction.'
            : 'Extra time cannot be requested now.',
        );
      }
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', 'Only the active player can request extra time.');
      }
      if (state.turnDeadlineAt === null) {
        return fail('FEATURE_DISABLED', 'The turn timer is disabled in this room.');
      }

      const extensions = state.turnTimeExtensions ?? {
        grantedBy: [],
        totalSeconds: 0,
        requested: false,
      };
      state.turnTimeExtensions = extensions;

      if (extensions.requested) {
        return fail('RULE_VIOLATION', 'You already requested extra time.');
      }
      if (extensions.totalSeconds + EXTRA_TIME_GRANT_SECONDS > EXTRA_TIME_MAX_PER_TURN_SECONDS) {
        return fail(
          'RULE_VIOLATION',
          `The +${formatDurationLabel(EXTRA_TIME_MAX_PER_TURN_SECONDS)} per-turn extension limit has been reached.`,
        );
      }

      const requester = state.players[actorId]!;
      extensions.requested = true;

      appendLog(
        state,
        rng,
        'SYSTEM',
        `${requester.nickname} requested +${formatDurationLabel(EXTRA_TIME_GRANT_SECONDS)} extra time.`,
        { actorId: requester.id, amount: EXTRA_TIME_GRANT_SECONDS },
      );

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'GRANT_EXTRA_TIME': {
      if (state.phase === 'GAME_OVER' || state.phase === 'AUCTION_ACTIVE') {
        return fail(
          'INVALID_PHASE',
          state.phase === 'AUCTION_ACTIVE'
            ? 'Extra time cannot be granted during an auction (auctions have their own timer).'
            : 'Extra time cannot be granted now.',
        );
      }
      if (isCurrentTurn) {
        return fail('INVALID_TARGET', 'The active player cannot extend their own timer.');
      }
      if (state.turnDeadlineAt === null) {
        return fail('FEATURE_DISABLED', 'The turn timer is disabled in this room.');
      }

      const extensions = state.turnTimeExtensions ?? {
        grantedBy: [],
        totalSeconds: 0,
        requested: false,
      };
      state.turnTimeExtensions = extensions;

      if (!extensions.requested) {
        return fail(
          'RULE_VIOLATION',
          'Extra time can only be granted when the active player requests it.',
        );
      }
      if (extensions.grantedBy.includes(actorId)) {
        return fail(
          'RULE_VIOLATION',
          `You already granted extra time this turn. Each player can grant +${formatDurationLabel(EXTRA_TIME_GRANT_SECONDS)} once per turn.`,
        );
      }
      if (extensions.totalSeconds + EXTRA_TIME_GRANT_SECONDS > EXTRA_TIME_MAX_PER_TURN_SECONDS) {
        return fail(
          'RULE_VIOLATION',
          `The +${formatDurationLabel(EXTRA_TIME_MAX_PER_TURN_SECONDS)} per-turn extension limit has been reached.`,
        );
      }

      const granter = state.players[actorId]!;
      const recipientId = getCurrentPlayerId(state);
      const recipient = state.players[recipientId];
      if (!recipient) {
        return fail('PLAYER_NOT_FOUND', 'No active player found for this turn.');
      }

      state.turnDeadlineAt = (state.turnDeadlineAt ?? 0) + EXTRA_TIME_GRANT_SECONDS * 1000;
      extensions.grantedBy.push(actorId);
      extensions.totalSeconds += EXTRA_TIME_GRANT_SECONDS;
      extensions.requested = false;

      appendLog(
        state,
        rng,
        'SYSTEM',
        `${granter.nickname} granted ${recipient.nickname} +${formatDurationLabel(EXTRA_TIME_GRANT_SECONDS)} extra time (+${formatDurationLabel(extensions.totalSeconds)} total this turn).`,
        { actorId: granter.id, amount: EXTRA_TIME_GRANT_SECONDS },
      );
      events.push({
        type: 'EXTRA_TIME_GRANTED',
        granterId: granter.id,
        recipientId,
        seconds: EXTRA_TIME_GRANT_SECONDS,
        newDeadlineAt: state.turnDeadlineAt,
      });

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'PAY_DEBT': {
      if (state.phase !== 'DEBT_RESOLUTION' || !state.pendingDebt) {
        return fail('INVALID_PHASE', 'No debt requires payment.');
      }
      if (state.pendingDebt.debtorId !== actorId) {
        return fail('NOT_YOUR_TURN', 'You are not the debtor.');
      }

      const debt = state.pendingDebt;
      const debtor = state.players[actorId]!;
      if (debtor.cash < debt.amount) {
        return fail(
          'INSUFFICIENT_FUNDS',
          `Need $${debt.amount} to pay debt (you have $${debtor.cash}). Sell buildings, mortgage or delete properties, take a Bank Loan, or declare bankruptcy.`,
        );
      }

      debtor.cash -= debt.amount;
      if (debt.creditorId) {
        const creditor = state.players[debt.creditorId];
        if (creditor && !creditor.isBankrupt) {
          creditor.cash += debt.amount;
          debtor.stats.rentPaid += debt.amount;
          creditor.stats.rentCollected += debt.amount;
        }
      } else if (debt.addToVacationPot && state.settings.vacationPotEnabled) {
        state.vacationPot += debt.amount;
      }

      appendLog(
        state,
        rng,
        'SYSTEM',
        `${debtor.nickname} settled their $${debt.amount} debt (${debt.reason}).`,
        { actorId: debtor.id, amount: debt.amount },
      );

      state.pendingDebt = null;
      finishTurnTransition(state, debt.grantExtraTurnOnResolve);
      state.version += 1;
      return { ok: true, state, events };
    }

    case 'DECLARE_BANKRUPTCY': {
      const isDebtor = state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === actorId;
      const canVoluntarilyForfeit =
        isCurrentTurn &&
        (state.phase === 'WAITING_FOR_ROLL' ||
          state.phase === 'POST_ROLL_ACTIONS' ||
          state.phase === 'AWAITING_BUY_DECISION' ||
          state.phase === 'TAX_DECISION');

      if (!isDebtor && !canVoluntarilyForfeit) {
        return fail(
          'INVALID_PHASE',
          'You can only declare bankruptcy during debt resolution or on your turn.',
        );
      }

      const creditorId = isDebtor ? (state.pendingDebt?.creditorId ?? null) : null;
      const debtor = state.players[actorId]!;
      const summary = executeBankruptcyTransfer(state, actorId, creditorId);

      const creditor = creditorId ? state.players[creditorId] : undefined;
      appendLog(
        state,
        rng,
        'BANKRUPTCY',
        summary.transferredToCreditor && creditor
          ? `${debtor.nickname} declared bankruptcy! Assets transferred to ${creditor.nickname}.`
          : `${debtor.nickname} declared bankruptcy! All properties returned to the Bank.`,
        { actorId: debtor.id },
      );
      events.push({ type: 'PLAYER_BANKRUPT', playerId: actorId, creditorId });

      state.pendingDebt = null;
      state.pendingPurchaseTileId = null;
      state.pendingTax = null;
      state.pendingCard = null;

      if (checkVictoryCondition(state).isGameOver) {
        finalizeGameOver(state, rng, events);
      } else if (getCurrentPlayerId(state) === actorId) {
        advanceToNextPlayerTurn(state, rng, events);
      } else {
        finishTurnTransition(state, false);
      }

      state.version += 1;
      return { ok: true, state, events };
    }

    case 'END_TURN': {
      if (!isCurrentTurn) {
        return fail('NOT_YOUR_TURN', notYourTurnMessage(state));
      }
      if (state.phase !== 'POST_ROLL_ACTIONS') {
        return fail(
          'INVALID_PHASE',
          'You must complete your roll and pending decisions before ending your turn.',
        );
      }

      const endingPlayer = state.players[actorId];
      const activeLoan = endingPlayer?.activeLoan;
      if (state.settings.bankLoansEnabled && endingPlayer && activeLoan) {
        activeLoan.turnsElapsed += 1;

        if (activeLoan.tier === 'STANDARD' && activeLoan.isDefaulted) {
          if ((activeLoan.defaultGraceTurnsLeft ?? 0) > 0) {
            activeLoan.defaultGraceTurnsLeft = (activeLoan.defaultGraceTurnsLeft ?? 1) - 1;
          } else if (activeLoan.collateralTileId !== null) {
            // Bank Foreclosure: seize collateral property and launch Live Foreclosure Auction!
            const seizedTileId = activeLoan.collateralTileId;
            const seizedProp = state.properties[seizedTileId];
            const seizedTile = getTileById(state.settings.mapId, seizedTileId);
            if (seizedProp) {
              seizedProp.ownerId = null;
              seizedProp.houses = 0;
              seizedProp.mortgaged = false;
            }
            endingPlayer.activeLoan = null;
            endingPlayer.creditRating = 'RISKY';

            appendLog(
              state,
              rng,
              'LOAN',
              `FORECLOSURE! Bank seized ${seizedTile.name} from ${endingPlayer.nickname} and put it up for Live Auction!`,
              { actorId: endingPlayer.id, tileId: seizedTileId },
            );
            events.push({
              type: 'LOAN_DEFAULTED',
              playerId: endingPlayer.id,
              collateralTileId: seizedTileId,
              reason: 'Collateral foreclosed and sent to auction',
            });

            const auction = startPropertyAuction(
              state,
              seizedTileId,
              'POST_ROLL_ACTIONS',
              false,
              rng,
            );
            const otherBidders = auction.eligiblePlayerIds.filter((id) => id !== endingPlayer.id);
            if (otherBidders.length > 0) {
              auction.eligiblePlayerIds = otherBidders;
            }
            events.push({ type: 'AUCTION_STARTED', tileId: seizedTileId, endsAt: auction.endsAt });
            state.version += 1;
            return { ok: true, state, events };
          }
        } else if (activeLoan.tier === 'EXPRESS') {
          activeLoan.turnsRemaining = Math.max(0, (activeLoan.turnsRemaining ?? 1) - 1);
          if (activeLoan.turnsRemaining <= 0) {
            const dueAmount = activeLoan.remainingBalance;
            if (endingPlayer.cash >= dueAmount) {
              endingPlayer.cash -= dueAmount;
              endingPlayer.activeLoan = null;
              const newRating = upgradeCreditRatingOnRepay(endingPlayer, activeLoan.isDefaulted);
              appendLog(
                state,
                rng,
                'LOAN',
                `${endingPlayer.nickname}'s Express Loan matured — auto-paid $${dueAmount}. Credit: ${newRating}.`,
                { actorId: endingPlayer.id, amount: dueAmount },
              );
              events.push({
                type: 'LOAN_REPAID',
                playerId: endingPlayer.id,
                amount: dueAmount,
                remainingBalance: 0,
                paidInFull: true,
              });
            } else {
              endingPlayer.activeLoan = null;
              endingPlayer.creditRating = 'RISKY';
              events.push({
                type: 'LOAN_DEFAULTED',
                playerId: endingPlayer.id,
                collateralTileId: null,
                reason: `Express Loan ($${dueAmount}) matured with insufficient cash`,
              });
              chargeOrCreateDebt(state, rng, events, {
                debtorId: endingPlayer.id,
                creditorId: null,
                amount: dueAmount,
                reason: 'Matured Express Bank Loan',
                addToVacationPot: false,
                resumePhase: 'POST_ROLL_ACTIONS',
                grantExtraTurnOnResolve: false,
              });
              state.version += 1;
              return { ok: true, state, events };
            }
          }
        }
      }

      advanceToNextPlayerTurn(state, rng, events);
      state.version += 1;
      return { ok: true, state, events };
    }
  }
}

export function resolveAuctionTimeout(
  currentState: GameState,
  rng: RngProvider = createDefaultRng(),
): ActionResult {
  if (currentState.phase !== 'AUCTION_ACTIVE' || !currentState.activeAuction) {
    return fail('INVALID_PHASE', 'No active auction to finalize.');
  }

  const state = structuredClone(currentState);
  const done = finalizeAuction(state, rng);
  const currentPlayer = state.players[getCurrentPlayerId(state)];
  if (!currentPlayer || currentPlayer.isBankrupt) {
    advanceToNextPlayerTurn(state, rng, done.events);
  } else {
    finishTurnTransition(state, done.grantExtraTurnOnResolve, rng.now());
  }
  state.version += 1;

  return { ok: true, state, events: done.events };
}

export function resolveTurnTimeout(
  currentState: GameState,
  rng: RngProvider = createDefaultRng(),
): ActionResult {
  if (currentState.phase === 'GAME_OVER') {
    return fail('INVALID_PHASE', 'Game already ended.');
  }
  if (currentState.phase === 'AUCTION_ACTIVE') {
    return resolveAuctionTimeout(currentState, rng);
  }

  const currentPlayerId = getCurrentPlayerId(currentState);
  const currentPlayer = currentState.players[currentPlayerId];
  const stuckDebtor =
    currentState.phase === 'DEBT_RESOLUTION' &&
    currentState.pendingDebt &&
    currentState.players[currentState.pendingDebt.debtorId]?.isBankrupt;

  if (!currentPlayer || currentPlayer.isBankrupt || stuckDebtor) {
    const state = structuredClone(currentState);
    const events: GameDomainEvent[] = [];
    state.pendingDebt = null;
    state.pendingTax = null;
    state.pendingCard = null;
    state.pendingPurchaseTileId = null;
    advanceToNextPlayerTurn(state, rng, events);
    state.version += 1;
    return { ok: true, state, events };
  }

  let result: ActionResult;

  switch (currentState.phase) {
    case 'WAITING_FOR_ROLL':
      result = applyGameAction(currentState, currentPlayerId, { type: 'ROLL_DICE' }, rng);
      break;
    case 'AWAITING_BUY_DECISION':
      result = applyGameAction(currentState, currentPlayerId, { type: 'DECLINE_PROPERTY' }, rng);
      break;
    case 'TAX_DECISION':
      result = applyGameAction(
        currentState,
        currentPlayerId,
        { type: 'CHOOSE_TAX_OPTION', choice: 'FLAT' },
        rng,
      );
      break;
    case 'CARD_REVEAL':
      result = applyGameAction(currentState, currentPlayerId, { type: 'ACKNOWLEDGE_CARD' }, rng);
      break;
    case 'DEBT_RESOLUTION': {
      const debtorId = currentState.pendingDebt?.debtorId ?? currentPlayerId;
      const debtor = currentState.players[debtorId];
      if (debtor && currentState.pendingDebt && debtor.cash >= currentState.pendingDebt.amount) {
        result = applyGameAction(currentState, debtorId, { type: 'PAY_DEBT' }, rng);
      } else {
        result = applyGameAction(currentState, debtorId, { type: 'DECLARE_BANKRUPTCY' }, rng);
      }
      break;
    }
    case 'POST_ROLL_ACTIONS':
      result = applyGameAction(currentState, currentPlayerId, { type: 'END_TURN' }, rng);
      break;
  }

  if (result.ok) {
    const timedOutPlayer = currentState.players[currentPlayerId];
    appendLog(
      result.state,
      rng,
      'SYSTEM',
      `Turn timer expired — acting for ${timedOutPlayer?.nickname ?? 'the active player'} (${phaseLabel(currentState.phase)}).`,
      { actorId: currentPlayerId },
    );
    result.events.push({ type: 'TURN_TIMEOUT', playerId: currentPlayerId, phase: currentState.phase });
  }

  // If the auto-action stayed on the same turn (e.g., auto-roll landed on a buyable tile),
  // arm a fresh countdown deadline so the timer never stalls at 0s.
  if (
    result.ok &&
    result.state.phase !== 'GAME_OVER' &&
    result.state.phase !== 'AUCTION_ACTIVE' &&
    result.state.turnNumber === currentState.turnNumber
  ) {
    const now = rng.now();
    result.state.turnStartedAt = now;
    result.state.turnDeadlineAt = computeTurnDeadline(result.state.settings, now);
  }

  return result;
}
