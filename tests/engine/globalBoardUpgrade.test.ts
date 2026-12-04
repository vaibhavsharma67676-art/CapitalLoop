import {
  applyGameAction,
  createInitialGameState,
  createSeededRng,
  DEFAULT_GAME_SETTINGS,
  getAllBoardMaps,
  getBoardMap,
  getColorGroupTiles,
  getPropertyOwnerColor,
  getPurchasableTiles,
  getTransitTiles,
  getUtilityTiles,
  type ColorGroup,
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

const EXPECTED_GLOBAL_COUNTRIES: Array<{
  group: ColorGroup;
  country: string;
  flag: string;
  cities: string[];
}> = [
  { group: 'brown', country: 'Brazil', flag: '🇧🇷', cities: ['Salvador', 'Rio de Janeiro'] },
  { group: 'lightBlue', country: 'Italy', flag: '🇮🇹', cities: ['Venice', 'Milan', 'Rome'] },
  { group: 'pink', country: 'Germany', flag: '🇩🇪', cities: ['Frankfurt', 'Munich', 'Berlin'] },
  { group: 'orange', country: 'India', flag: '🇮🇳', cities: ['Jaipur', 'Bengaluru', 'Mumbai'] },
  { group: 'red', country: 'Japan', flag: '🇯🇵', cities: ['Osaka', 'Kyoto', 'Tokyo'] },
  { group: 'yellow', country: 'France', flag: '🇫🇷', cities: ['Lyon', 'Marseille', 'Paris'] },
  {
    group: 'green',
    country: 'United Kingdom',
    flag: '🇬🇧',
    cities: ['Manchester', 'Liverpool', 'London'],
  },
  { group: 'darkBlue', country: 'USA', flag: '🇺🇸', cities: ['San Francisco', 'New York'] },
];

const EXPECTED_GLOBAL_AIRPORTS = [
  'Heathrow Airport – London',
  'JFK Airport – New York',
  'Dubai International Airport (DXB)',
  'Changi Airport – Singapore',
];

const EXPECTED_GLOBAL_UTILITIES = ['Solar Power Plant', 'Water Supply / Hydro Company'];

const COLOR_GROUP_ORDER: readonly ColorGroup[] = [
  'brown',
  'lightBlue',
  'pink',
  'orange',
  'red',
  'yellow',
  'green',
  'darkBlue',
];

describe('Multi-Board Architecture (3 Playable Boards & Authoritative Ownership Colors)', () => {
  it('registers all 3 playable boards with 40 tiles, 22 properties, 4 transit hubs, 2 utilities, and progressive pricing', () => {
    const maps = getAllBoardMaps();
    expect(maps.map((m) => m.id)).toEqual([
      'classic-metro',
      'corporate-empire',
      'luxury-empire',
    ]);

    for (const map of maps) {
      expect(map.tiles.length).toBe(40);
      expect(getPurchasableTiles(map.id).length).toBe(28);
      expect(map.tiles.filter((t) => t.type === 'STREET').length).toBe(22);
      expect(getTransitTiles(map.id).length).toBe(4);
      expect(getUtilityTiles(map.id).length).toBe(2);

      let prevMaxPrice = 0;
      for (const group of COLOR_GROUP_ORDER) {
        const groupTiles = getColorGroupTiles(map.id, group);
        expect(groupTiles.length).toBeGreaterThanOrEqual(2);
        for (const tile of groupTiles) {
          expect(tile.price).toBeGreaterThanOrEqual(prevMaxPrice);
        }
        prevMaxPrice = Math.max(...groupTiles.map((t) => t.price));
      }
    }

    // Verify Global World Edition exact 22 cities, 8 country flags, 4 airports, 2 utilities
    const globalMap = getBoardMap('classic-metro');
    expect(getTransitTiles(globalMap.id).map((a) => a.name)).toEqual(EXPECTED_GLOBAL_AIRPORTS);
    expect(getUtilityTiles(globalMap.id).map((u) => u.name)).toEqual(EXPECTED_GLOBAL_UTILITIES);
    for (const spec of EXPECTED_GLOBAL_COUNTRIES) {
      const groupTiles = getColorGroupTiles(globalMap.id, spec.group);
      expect(groupTiles.map((t) => t.name)).toEqual(spec.cities);
      for (const tile of groupTiles) {
        expect(tile.country).toBe(spec.country);
        expect(tile.countryFlag).toBe(spec.flag);
      }
    }
  });

  it('derives property ownership color strictly from owner player data and resets to null when returned to bank', () => {
    const state = createInitialGameState({
      roomCode: 'GLB01',
      settings: { ...DEFAULT_GAME_SETTINGS, bankruptcyTransferMode: 'BANK' },
      players: [
        { id: 'p1', nickname: 'Vaibhav', color: '#2dd4bf', tokenShape: 'crown', isConnected: true },
        { id: 'p2', nickname: 'Aarav', color: '#fb7185', tokenShape: 'rocket', isConnected: true },
        { id: 'p3', nickname: 'Riya', color: '#facc15', tokenShape: 'star', isConnected: true },
      ],
      rng: createSeededRng(42),
    });

    const buyerId = state.turnOrder[0]!;
    const buyerColor = state.players[buyerId]!.color;

    expect(getPropertyOwnerColor(state, 3)).toBeNull();

    const rolled = applyGameAction(state, buyerId, { type: 'ROLL_DICE' }, scriptedRng([1, 2]));
    expect(rolled.ok).toBe(true);
    if (!rolled.ok) return;

    const bought = applyGameAction(rolled.state, buyerId, { type: 'BUY_PROPERTY' }, scriptedRng([]));
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;

    expect(getPropertyOwnerColor(bought.state, 3)).toBe(buyerColor);

    const bankrupt = applyGameAction(
      bought.state,
      buyerId,
      { type: 'DECLARE_BANKRUPTCY' },
      scriptedRng([]),
    );
    expect(bankrupt.ok).toBe(true);
    if (!bankrupt.ok) return;
    expect(bankrupt.state.properties[3]!.ownerId).toBeNull();
    expect(getPropertyOwnerColor(bankrupt.state, 3)).toBeNull();
  });
});
