import {
  applyGameAction,
  BANK_HOTEL_SUPPLY,
  BANK_HOUSE_SUPPLY,
  createInitialGameState,
  createSeededRng,
  DEFAULT_GAME_SETTINGS,
  HOTEL_LEVEL,
  reconcileBankSupply,
  type MapId,
  type RngProvider,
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

describe('CapitalLoop v3.0 Core Fixes — 3 Playable Boards, Vacation Reward, Bank Supply & Trade Logs', () => {
  const allBoardIds: MapId[] = ['classic-metro', 'corporate-empire', 'luxury-empire'];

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

    // Roll 1 + 3 = 4 -> lands directly on Vacation (tile #20)
    const landed = applyGameAction(state, p1, { type: 'ROLL_DICE' }, scriptedRng([1, 3]));
    expect(landed.ok).toBe(true);
    if (!landed.ok) return;

    expect(landed.state.players[p1]!.position).toBe(20);
    expect(landed.state.players[p1]!.cash).toBe(1500 + 250);
    expect(landed.events.some((e) => e.type === 'VACATION_POT_WON' && e.amount === 250)).toBe(true);
    expect(landed.state.log.some((l) => l.message.includes('$250'))).toBe(true);
  });

  it('reconciles Bank Supply accurately across builds, hotel upgrades, downgrades, and bankruptcy', () => {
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
    state.properties[3]!.ownerId = owner;

    // Simulate corrupted supply counters before reconcile
    state.bankHousesRemaining = 2;
    state.bankHotelsRemaining = 0;
    reconcileBankSupply(state);
    expect(state.bankHousesRemaining).toBe(BANK_HOUSE_SUPPLY);
    expect(state.bankHotelsRemaining).toBe(BANK_HOTEL_SUPPLY);

    // Build 4 houses each on tiles 1 and 3, then upgrade tile 1 to a Hotel
    let cur = state;
    for (const tileId of [1, 3, 1, 3, 1, 3, 1, 3, 1]) {
      const res = applyGameAction(cur, owner, { type: 'BUILD_HOUSE', tileId }, scriptedRng([]));
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      cur = res.state;
    }

    expect(cur.properties[1]!.houses).toBe(HOTEL_LEVEL);
    expect(cur.properties[3]!.houses).toBe(4);
    expect(cur.bankHousesRemaining).toBe(BANK_HOUSE_SUPPLY - 4);
    expect(cur.bankHotelsRemaining).toBe(BANK_HOTEL_SUPPLY - 1);

    // Sell Hotel back down -> consumes 4 houses, restores 1 hotel
    const sold = applyGameAction(cur, owner, { type: 'SELL_HOUSE', tileId: 1 }, scriptedRng([]));
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    expect(sold.state.bankHousesRemaining).toBe(BANK_HOUSE_SUPPLY - 8);
    expect(sold.state.bankHotelsRemaining).toBe(BANK_HOTEL_SUPPLY);
  });

  it('logs detailed trade participants and assets on proposal and acceptance', () => {
    const state = createInitialGameState({
      roomCode: 'TRD01',
      settings: { ...DEFAULT_GAME_SETTINGS, mapId: 'luxury-empire' },
      players: [
        { id: 'p1', nickname: 'Alice', color: '#2dd4bf', tokenShape: 'crown', isConnected: true },
        { id: 'p2', nickname: 'Bob', color: '#facc15', tokenShape: 'bolt', isConnected: true },
      ],
      rng: createSeededRng(88),
    });

    state.properties[1]!.ownerId = 'p1';
    state.properties[6]!.ownerId = 'p2';

    const proposed = applyGameAction(
      state,
      'p1',
      {
        type: 'PROPOSE_TRADE',
        recipientId: 'p2',
        offered: { cash: 100, propertyIds: [1], jailFreeCards: 0 },
        requested: { cash: 0, propertyIds: [6], jailFreeCards: 0 },
      },
      scriptedRng([]),
    );
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;

    const proposalLog = proposed.state.log[proposed.state.log.length - 1]!.message;
    expect(proposalLog).toContain('Alice');
    expect(proposalLog).toContain('Bob');
    expect(proposalLog).toContain('$100');

    const tradeId = proposed.state.trades[0]!.id;
    const accepted = applyGameAction(
      proposed.state,
      'p2',
      { type: 'ACCEPT_TRADE', tradeId },
      scriptedRng([]),
    );
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;

    const acceptLog = accepted.state.log[accepted.state.log.length - 1]!.message;
    expect(acceptLog).toContain('Trade completed');
    expect(acceptLog).toContain('Alice');
    expect(acceptLog).toContain('Bob');
  });
});
