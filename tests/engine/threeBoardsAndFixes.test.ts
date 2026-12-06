import {
  applyGameAction,
  BANK_HOTEL_SUPPLY,
  BANK_HOUSE_SUPPLY,
  calculateRent,
  createInitialGameState,
  createSeededRng,
  DEFAULT_GAME_SETTINGS,
  EXTRA_TIME_GRANT_SECONDS,
  getBoardMap,
  getDirectHotelUpgradeCost,
  HOTEL_DOWNGRADE_HOUSES,
  HOTEL_LEVEL,
  reconcileBankSupply,
  type MapId,
  type RngProvider,
  type StreetTile,
} from '@capitalloop/shared';
import { describe, expect, it } from 'vitest';

function scriptedRng(rolls: number[]): RngProvider {
  const queue = [...rolls];
  let seq = 0;
  let now = 1_700_000_000_000;
  return {
    nextInt: (min) => queue.shift() ?? min,
    nextId: (p) => `${p}_${++seq}`,
    now: () => (now += 100),
  };
}

describe('CapitalLoop v5.0 — 3-Min Timer, Extra Time Grant, Debt Trading & Sequential Selling', () => {
  const allBoardIds: MapId[] = ['classic-metro', 'corporate-empire', 'luxury-empire'];

  it('defaults to 3 minutes (180s) per turn and lets other players grant extra time live', () => {
    expect(DEFAULT_GAME_SETTINGS.turnTimerSeconds).toBe(180);

    const state = createInitialGameState({
      roomCode: 'TIM01',
      settings: { ...DEFAULT_GAME_SETTINGS },
      players: [
        { id: 'p1', nickname: 'Vaibhav', color: '#2dd4bf', tokenShape: 'crown', isConnected: true },
        { id: 'p2', nickname: 'Aarav', color: '#facc15', tokenShape: 'rocket', isConnected: true },
      ],
      rng: createSeededRng(101),
    });

    const activeId = state.turnOrder[0]!;
    const otherId = state.turnOrder[1]!;
    const originalDeadline = state.turnDeadlineAt!;

    // Active player cannot grant extra time to themselves
    const selfGrant = applyGameAction(state, activeId, { type: 'GRANT_EXTRA_TIME' }, scriptedRng([]));
    expect(selfGrant.ok).toBe(false);

    // Other player grants +60s extra time
    const granted = applyGameAction(state, otherId, { type: 'GRANT_EXTRA_TIME' }, scriptedRng([]));
    expect(granted.ok).toBe(true);
    if (!granted.ok) return;

    expect(granted.state.turnDeadlineAt).toBe(originalDeadline + EXTRA_TIME_GRANT_SECONDS * 1000);
    expect(granted.state.extraTimeGrantsUsed).toBe(1);
    expect(granted.events.some((e) => e.type === 'TIME_GRANTED')).toBe(true);
  });

  it('allows indebted / negative-balance players to accept incoming trades and recover before bankruptcy', () => {
    const state = createInitialGameState({
      roomCode: 'DBT01',
      settings: { ...DEFAULT_GAME_SETTINGS, mapId: 'luxury-empire' },
      players: [
        { id: 'p1', nickname: 'Alice', color: '#2dd4bf', tokenShape: 'crown', isConnected: true },
        { id: 'p2', nickname: 'Bob', color: '#facc15', tokenShape: 'bolt', isConnected: true },
      ],
      rng: createSeededRng(88),
    });

    state.properties[1]!.ownerId = 'p1';
    state.properties[6]!.ownerId = 'p2';
    // Put p1 in debt with negative balance
    state.players['p1']!.cash = -50;
    state.phase = 'DEBT_RESOLUTION';
    state.pendingDebt = {
      debtorId: 'p1',
      creditorId: 'p2',
      amount: 200,
      reason: 'Rent owed',
      addToVacationPot: false,
      resumePhase: 'POST_ROLL_ACTIONS',
      grantExtraTurnOnResolve: false,
    };

    // Bob offers $350 cash for Alice's property #1
    const proposed = applyGameAction(
      state,
      'p2',
      {
        type: 'PROPOSE_TRADE',
        recipientId: 'p1',
        offered: { cash: 350, propertyIds: [], jailFreeCards: 0 },
        requested: { cash: 0, propertyIds: [1], jailFreeCards: 0 },
      },
      scriptedRng([]),
    );
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;

    const tradeId = proposed.state.trades[0]!.id;
    const accepted = applyGameAction(
      proposed.state,
      'p1',
      { type: 'ACCEPT_TRADE', tradeId },
      scriptedRng([]),
    );
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;

    expect(accepted.state.players['p1']!.cash).toBe(300);
    expect(accepted.state.properties[1]!.ownerId).toBe('p2');
  });

  it('downgrades continuously step-by-step: Hotel -> 3 Houses -> 2 Houses -> 1 House -> 0', () => {
    const state = createInitialGameState({
      roomCode: 'SEQ01',
      settings: { ...DEFAULT_GAME_SETTINGS, mapId: 'corporate-empire', startingCash: 5000 },
      players: [
        { id: 'p1', nickname: 'Vaibhav', color: '#0ea5e9', tokenShape: 'crown', isConnected: true },
        { id: 'p2', nickname: 'Rival', color: '#f43f5e', tokenShape: 'bolt', isConnected: true },
      ],
      rng: createSeededRng(55),
    });

    const owner = state.turnOrder[0]!;
    state.properties[1]!.ownerId = owner;
    state.properties[3]!.ownerId = owner;

    // Build Direct Hotel on tile 1
    const built = applyGameAction(state, owner, { type: 'BUILD_HOTEL', tileId: 1 }, scriptedRng([]));
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.state.properties[1]!.houses).toBe(HOTEL_LEVEL);
    expect(built.state.bankHotelsRemaining).toBe(BANK_HOTEL_SUPPLY - 1);

    // Step 1: Hotel (5) -> 3 Houses
    const s1 = applyGameAction(built.state, owner, { type: 'SELL_HOUSE', tileId: 1 }, scriptedRng([]));
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    expect(s1.state.properties[1]!.houses).toBe(HOTEL_DOWNGRADE_HOUSES);
    expect(s1.state.bankHotelsRemaining).toBe(BANK_HOTEL_SUPPLY);
    expect(s1.state.bankHousesRemaining).toBe(BANK_HOUSE_SUPPLY - 3);

    // Step 2: 3 -> 2 Houses
    const s2 = applyGameAction(s1.state, owner, { type: 'SELL_HOUSE', tileId: 1 }, scriptedRng([]));
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;
    expect(s2.state.properties[1]!.houses).toBe(2);

    // Step 3: 2 -> 1 House
    const s3 = applyGameAction(s2.state, owner, { type: 'SELL_HOUSE', tileId: 1 }, scriptedRng([]));
    expect(s3.ok).toBe(true);
    if (!s3.ok) return;
    expect(s3.state.properties[1]!.houses).toBe(1);

    // Step 4: 1 -> 0 Houses
    const s4 = applyGameAction(s3.state, owner, { type: 'SELL_HOUSE', tileId: 1 }, scriptedRng([]));
    expect(s4.ok).toBe(true);
    if (!s4.ok) return;
    expect(s4.state.properties[1]!.houses).toBe(0);
    expect(s4.state.bankHousesRemaining).toBe(BANK_HOUSE_SUPPLY);
  });

  it.each(allBoardIds)('awards automatic Vacation Cash Reward on board "%s"', (mapId) => {
    const state = createInitialGameState({
      roomCode: 'VAC99',
      settings: {
        ...DEFAULT_GAME_SETTINGS,
        mapId,
        vacationPotEnabled: true,
        vacationBaseReward: 250,
      },
      players: [
        { id: 'p1', nickname: 'Vaibhav', color: '#2dd4bf', tokenShape: 'crown', isConnected: true },
        { id: 'p2', nickname: 'Aarav', color: '#facc15', tokenShape: 'rocket', isConnected: true },
      ],
      rng: createSeededRng(101),
    });

    const p1 = state.turnOrder[0]!;
    state.players[p1]!.position = 16;

    const landed = applyGameAction(state, p1, { type: 'ROLL_DICE' }, scriptedRng([1, 3]));
    expect(landed.ok).toBe(true);
    if (!landed.ok) return;

    expect(landed.state.players[p1]!.position).toBe(20);
    expect(landed.state.players[p1]!.cash).toBe(1500 + 250);
  });

  it('requires full set for building and reconciles Bank Supply across all boards', () => {
    const state = createInitialGameState({
      roomCode: 'BNK01',
      settings: { ...DEFAULT_GAME_SETTINGS, mapId: 'corporate-empire', startingCash: 5000 },
      players: [
        { id: 'p1', nickname: 'Founder', color: '#0ea5e9', tokenShape: 'crown', isConnected: true },
        { id: 'p2', nickname: 'Rival', color: '#f43f5e', tokenShape: 'bolt', isConnected: true },
      ],
      rng: createSeededRng(77),
    });

    const owner = state.turnOrder[0]!;
    state.properties[1]!.ownerId = owner;
    expect(applyGameAction(state, owner, { type: 'BUILD_HOTEL', tileId: 1 }, scriptedRng([])).ok).toBe(false);

    state.properties[3]!.ownerId = owner;
    const zomatoTile = getBoardMap('corporate-empire').tiles[1] as StreetTile;
    const expectedCost = getDirectHotelUpgradeCost(zomatoTile, 0);
    const built = applyGameAction(state, owner, { type: 'BUILD_HOTEL', tileId: 1 }, scriptedRng([]));
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    reconcileBankSupply(built.state);
    expect(built.state.players[owner]!.cash).toBe(5000 - expectedCost);
    expect(calculateRent(built.state, 1, 7).amount).toBe(zomatoTile.rentHotel);
  });
});
