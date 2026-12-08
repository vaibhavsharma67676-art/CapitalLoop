/**
 * E2E match driver — drives the human player's turns over the REAL game
 * socket (exactly the protocol the React client uses). Used to conclude the
 * localhost bot match so stats/XP/leaderboard recording can be verified live.
 */
import { io } from 'socket.io-client';

const BASE = 'http://127.0.0.1:4100';
const ROOM = process.argv[2] ?? '9XE6A';
const PLAYER_ID = process.argv[3];
const TOKEN = process.argv[4];
const MAX_MINUTES = Number(process.argv[5] ?? 12);

const creds = {
  roomCode: ROOM,
  playerId: PLAYER_ID,
  sessionToken: TOKEN,
};

const socket = io(BASE, { transports: ['websocket'] });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let lastState = null;

socket.on('game:state', (payload) => {
  lastState = payload.gameState;
});

async function act(action) {
  return new Promise((resolve) => {
    socket.emit('game:action', { ...creds, action }, (res) => resolve(res));
  });
}

function decideAction(state) {
  const me = state.players[PLAYER_ID];
  if (!me || me.isBankrupt) return null;
  const isMyTurn = state.turnOrder[state.currentPlayerIndex] === PLAYER_ID;
  if (!isMyTurn) return null;

  switch (state.phase) {
    case 'WAITING_FOR_ROLL':
      return { type: 'ROLL_DICE' };
    case 'AWAITING_BUY_DECISION':
      return state.pendingPurchaseTileId !== null
        ? { type: 'BUY_PROPERTY' }
        : { type: 'DECLINE_PROPERTY' };
    case 'TAX_DECISION':
      return { type: 'CHOOSE_TAX_OPTION', choice: 'FLAT' };
    case 'CARD_REVEAL':
      return { type: 'ACKNOWLEDGE_CARD' };
    case 'POST_ROLL_ACTIONS':
      return { type: 'END_TURN' };
    case 'DEBT_RESOLUTION':
      return { type: 'PAY_DEBT' };
    default:
      return null;
  }
}

async function main() {
  await new Promise((r) => (socket.connected ? r() : socket.once('connect', r)));
  await new Promise((resolve) => {
    socket.emit('room:reconnect', creds, (res) => {
      if (!res.ok) {
        console.error('Reconnect failed:', res.error);
        process.exit(1);
      }
      // Seed state from the reconnect ack (game:state only arrives on later actions).
      lastState = res.data.room.gameState ?? null;
      resolve();
    });
  });
  console.log('Reconnected to room', ROOM, '— driving turns…');

  const deadline = Date.now() + MAX_MINUTES * 60_000;
  let acted = 0;

  while (Date.now() < deadline) {
    const state = lastState;
    if (!state) {
      await wait(300);
      continue;
    }
    if (state.phase === 'GAME_OVER') {
      console.log('GAME_OVER! winner =', state.winnerId);
      for (const p of Object.values(state.players)) {
        console.log(
          `  ${p.nickname}: cash=${p.cash} bankrupt=${p.isBankrupt} props=${p.stats.propertiesBought}`,
        );
      }
      break;
    }
    const action = decideAction(state);
    if (action) {
      const res = await act(action);
      if (res.ok) acted++;
      await wait(120);
    } else {
      await wait(250);
    }
  }

  console.log(
    `Driver finished: ${acted} actions. phase=${lastState?.phase} turn=${lastState?.turnNumber}`,
  );
  socket.disconnect();
  process.exit(0);
}

void main();
