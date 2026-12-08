import type { ClientGameState, GameState } from '../types/game';

export function sanitizeGameState(state: GameState, serverNow = Date.now()): ClientGameState {
  const { decks, ...rest } = state;
  return {
    ...rest,
    serverNow,
    deckCounts: {
      chanceRemaining: decks.chanceOrder.length,
      communityRemaining: decks.communityOrder.length,
    },
  };
}
