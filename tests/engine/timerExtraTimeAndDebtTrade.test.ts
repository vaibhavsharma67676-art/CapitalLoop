import {
  applyGameAction,
  createInitialGameState,
  createSeededRng,
  DEFAULT_GAME_SETTINGS,
  EXTRA_TIME_GRANT_SECONDS,
  EXTRA_TIME_MAX_PER_TURN_SECONDS,
  getBoardMap,
  resolveTurnTimeout,
  type GameState,
  type RngProvider,
} from '@capitalloop/shared';
import { describe, expect, it } from 'vitest';

function scriptedRng(rolls: number[] = []): RngProvider {
  const queue = [...rolls];
  let seq = 0;
  let now = 1_700_000_000_000;
  return {
    nextInt(minInclusive: number, maxExclusive: number): number {
      const next = queue.shift();
      if (next !== undefined) return next;
      return minInclusive + ((seq++) % (maxExclusive - minInclusive));
    },
    nextId(prefix: string): string {
      seq += 1;
      return `${prefix}_scripted_${seq}`;
    },
    now(): number {
      now += 100;
      return now;
    },
  };
}

function makeState(
  playerCount: number,
  overrides: Partial<typeof DEFAULT_GAME_SETTINGS> = {},
): { state: GameState; ids: string[] } {
  const colors = ['#2dd4bf', '#facc15', '#f472b6', '#60a5fa', '#a78bfa', '#fb923c', '#34d399', '#f87171'];
  const shapes = ['crown', 'rocket', 'ship', 'car'] as const;
  const state = createInitialGameState({
    roomCode: 'TIMER1',
    settings: { ...DEFAULT_GAME_SETTINGS, ...overrides },
    players: Array.from({ length: playerCount }, (_, i) => ({
      id: `plr_${i + 1}`,
      nickname: `P${i + 1}`,
      color: colors[i % colors.length]!,
      tokenShape: shapes[i % shapes.length]!,
      isConnected: true,
    })),
    rng: createSeededRng(2024),
  });
  return { state, ids: [...state.turnOrder] };
}

describe('Turn timer defaults', () => {
  it('defaults to a 3-minute (180s) turn timer', () => {
    expect(DEFAULT_GAME_SETTINGS.turnTimerSeconds).toBe(180);
    const { state } = makeState(2);
    expect(state.settings.turnTimerSeconds).toBe(180);
    expect(state.turnDeadlineAt! - state.turnStartedAt).toBe(180_000);
  });

  it('supports disabling the timer (0s)', () => {
    const { state } = makeState(2, { turnTimerSeconds: 0 });
    expect(state.turnDeadlineAt).toBeNull();
  });
});

describe('Extra-time grant system', () => {
  it('non-active player can grant +15s; deadline, log and event update', () => {
    const { state, ids } = makeState(3);
    const [, other] = ids;
    const before = state.turnDeadlineAt!;

    const res = applyGameAction(state, other!, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.turnDeadlineAt).toBe(before + EXTRA_TIME_GRANT_SECONDS * 1000);
    expect(res.state.turnTimeExtensions.totalSeconds).toBe(EXTRA_TIME_GRANT_SECONDS);
    expect(res.state.turnTimeExtensions.grantedBy).toContain(other);
    expect(res.events.some((e) => e.type === 'EXTRA_TIME_GRANTED')).toBe(true);
    expect(
      res.state.log.some(
        (l) => l.type === 'SYSTEM' && l.message.includes(`+${EXTRA_TIME_GRANT_SECONDS}s extra time`),
      ),
    ).toBe(true);
  });

  it('active player cannot grant extra time to themselves', () => {
    const { state, ids } = makeState(2);
    const res = applyGameAction(state, ids[0]!, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('INVALID_TARGET');
  });

  it('each player can grant only once per turn', () => {
    const { state, ids } = makeState(3);
    const [, other] = ids;
    const first = applyGameAction(state, other!, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = applyGameAction(first.state, other!, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.code).toBe('RULE_VIOLATION');
  });

  it(`enforces the +${EXTRA_TIME_MAX_PER_TURN_SECONDS}s per-turn cap`, () => {
    const { state, ids } = makeState(8);
    let current = state;
    let grants = 0;
    for (const id of ids.slice(1)) {
      const res = applyGameAction(current, id!, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
      if (!res.ok) break;
      current = res.state;
      grants += 1;
    }
    expect(current.turnTimeExtensions.totalSeconds).toBe(EXTRA_TIME_MAX_PER_TURN_SECONDS);
    expect(grants).toBe(EXTRA_TIME_MAX_PER_TURN_SECONDS / EXTRA_TIME_GRANT_SECONDS);
    // Any further grant (e.g. by the active player or again) must be rejected
    const extra = applyGameAction(current, ids[1]!, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(extra.ok).toBe(false);
  });

  it('grants reset when the turn passes to the next player', () => {
    const { state, ids } = makeState(3);
    const [active, other] = ids as [string, string, string];

    const granted = applyGameAction(state, other, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(granted.ok).toBe(true);
    if (!granted.ok) return;

    // Non-doubles roll (2 + 3 = 5) then end turn
    let rolled = applyGameAction(granted.state, active, { type: 'ROLL_DICE' }, scriptedRng([4, 6]));
    expect(rolled.ok).toBe(true);
    if (!rolled.ok) return;
    // 4 + 6 = 10 lands on the Jail/Just Visiting corner (non-purchasable)
    expect(rolled.state.phase).toBe('POST_ROLL_ACTIONS');

    const ended = applyGameAction(rolled.state, active, { type: 'END_TURN' }, scriptedRng());
    expect(ended.ok).toBe(true);
    if (!ended.ok) return;
    expect(ended.state.turnTimeExtensions.grantedBy).toHaveLength(0);
    expect(ended.state.turnTimeExtensions.totalSeconds).toBe(0);

    // The turn now belongs to `other`; a different non-active player can grant again
    const third = ids[2]!;
    expect(ended.state.turnOrder[ended.state.currentPlayerIndex]).toBe(other);
    const again = applyGameAction(ended.state, third, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(again.ok).toBe(true);
  });

  it('grants are rejected when the turn timer is disabled', () => {
    const { state, ids } = makeState(2, { turnTimerSeconds: 0 });
    const res = applyGameAction(state, ids[1]!, { type: 'GRANT_EXTRA_TIME' }, scriptedRng());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('FEATURE_DISABLED');
  });
});

describe('Turn timeout resolution', () => {
  it('emits a TURN_TIMEOUT event and auto-resolves an unstarted turn', () => {
    const { state, ids } = makeState(2, { turnTimerSeconds: 60 });
    const res = resolveTurnTimeout(state, scriptedRng());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.events.some((e) => e.type === 'TURN_TIMEOUT' && e.playerId === ids[0])).toBe(true);
    expect(
      res.state.log.some((l) => l.type === 'SYSTEM' && l.message.includes('Turn timer expired')),
    ).toBe(true);
    expect(res.state.phase).not.toBe('WAITING_FOR_ROLL');
  });

  it('re-arms a fresh deadline when the timeout auto-action stays on the same turn', () => {
    const { state } = makeState(2, { turnTimerSeconds: 60 });
    const res = resolveTurnTimeout(state, scriptedRng());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    if (res.state.turnNumber === state.turnNumber) {
      expect(res.state.turnDeadlineAt).toBeGreaterThan(0);
      expect(res.state.turnDeadlineAt).not.toBe(state.turnDeadlineAt);
    }
  });
});

describe('Debt-compatible trade acceptance', () => {
  it('a debtor in DEBT_RESOLUTION can accept a cash trade and then settle the debt', () => {
    const { state, ids } = makeState(2, { turnTimerSeconds: 0 });
    const [p1, p2] = ids as [string, string];

    const inDebt = structuredClone(state);
    inDebt.players[p2]!.cash = 0;
    inDebt.phase = 'DEBT_RESOLUTION';
    inDebt.pendingDebt = {
      debtorId: p2,
      creditorId: p1,
      amount: 50,
      reason: 'test rent',
      addToVacationPot: false,
      resumePhase: 'POST_ROLL_ACTIONS',
      grantExtraTurnOnResolve: false,
    };

    // p1 offers p2 $60 cash for nothing (a gift to help clear the debt)
    const offer = applyGameAction(
      inDebt,
      p1,
      {
        type: 'PROPOSE_TRADE',
        recipientId: p2,
        offered: { cash: 60, propertyIds: [], jailFreeCards: 0 },
        requested: { cash: 0, propertyIds: [], jailFreeCards: 0 },
      },
      scriptedRng(),
    );
    expect(offer.ok).toBe(true);
    if (!offer.ok) return;

    // Debtor accepts while in debt
    const tradeId = offer.state.trades.find((t) => t.status === 'PENDING')!.id;
    const accepted = applyGameAction(offer.state, p2, { type: 'ACCEPT_TRADE', tradeId }, scriptedRng());
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;

    expect(accepted.state.players[p2]!.cash).toBe(60);
    // Trade does NOT forgive the debt — it must still be settled
    expect(accepted.state.phase).toBe('DEBT_RESOLUTION');
    expect(accepted.state.pendingDebt?.debtorId).toBe(p2);

    const paid = applyGameAction(accepted.state, p2, { type: 'PAY_DEBT' }, scriptedRng());
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.state.players[p2]!.cash).toBe(10);
    expect(paid.state.players[p1]!.cash).toBeGreaterThanOrEqual(50);
    expect(paid.state.pendingDebt).toBeNull();
  });

  it('non-debtor cannot pay the debt on behalf of the debtor', () => {
    const { state, ids } = makeState(2, { turnTimerSeconds: 0 });
    const [p1, p2] = ids as [string, string];
    const inDebt = structuredClone(state);
    inDebt.players[p2]!.cash = 0;
    inDebt.phase = 'DEBT_RESOLUTION';
    inDebt.pendingDebt = {
      debtorId: p2,
      creditorId: p1,
      amount: 50,
      reason: 'test rent',
      addToVacationPot: false,
      resumePhase: 'POST_ROLL_ACTIONS',
      grantExtraTurnOnResolve: false,
    };
    const res = applyGameAction(inDebt, p1, { type: 'PAY_DEBT' }, scriptedRng());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('NOT_YOUR_TURN');
  });
});

describe('Continuous building selling & hotel downgrade', () => {
  it('selling a hotel returns 4 houses and refunds half the hotel cost; repeated sells work in one turn', () => {
    const { state, ids } = makeState(2, { turnTimerSeconds: 0, evenBuilding: false });
    const [p1] = ids as [string, string];
    const s = structuredClone(state);

    const map = getBoardMap(s.settings.mapId);
    const firstStreet = map.tiles.find((t) => t.type === 'STREET')!;
    const group = firstStreet.colorGroup;
    const streets = map.tiles.filter((t) => t.type === 'STREET' && t.colorGroup === group);
    for (const t of streets) {
      s.properties[t.id]!.ownerId = p1;
    }
    const target = firstStreet;
    const cashBefore = s.players[p1]!.cash;

    // Build up to hotel: 4 houses then hotel upgrade
    for (let i = 0; i < 5; i += 1) {
      const action =
        i < 4
          ? ({ type: 'BUILD_HOUSE', tileId: target.id } as const)
          : ({ type: 'BUILD_HOTEL', tileId: target.id } as const);
      const res = applyGameAction(s, p1, action, scriptedRng());
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      Object.assign(s, res.state);
    }
    expect(s.properties[target.id]!.houses).toBe(5);
    const cashAfterBuild = s.players[p1]!.cash;

    // Sell hotel -> back to 4 houses, +half hotel cost
    const sellHotel = applyGameAction(s, p1, { type: 'SELL_HOUSE', tileId: target.id }, scriptedRng());
    expect(sellHotel.ok).toBe(true);
    if (!sellHotel.ok) return;
    expect(sellHotel.state.properties[target.id]!.houses).toBe(4);
    expect(sellHotel.state.players[p1]!.cash).toBe(
      cashAfterBuild + Math.floor(target.hotelCost / 2),
    );

    // Continuous sell: another house in the same turn without reopening the modal
    const sellHouse = applyGameAction(
      sellHotel.state,
      p1,
      { type: 'SELL_HOUSE', tileId: target.id },
      scriptedRng(),
    );
    expect(sellHouse.ok).toBe(true);
    if (!sellHouse.ok) return;
    expect(sellHouse.state.properties[target.id]!.houses).toBe(3);
    expect(sellHouse.state.bankHousesRemaining).toBeGreaterThanOrEqual(0);

    // Selling buildings on a property the player does not own is rejected
    const otherOwned = structuredClone(sellHouse.state);
    otherOwned.properties[target.id]!.ownerId = ids[1]!;
    const notOwned = applyGameAction(otherOwned, p1, { type: 'SELL_HOUSE', tileId: target.id }, scriptedRng());
    expect(notOwned.ok).toBe(false);
    if (!notOwned.ok) expect(notOwned.code).toBe('INVALID_TARGET');
    void cashBefore;
  });
});
