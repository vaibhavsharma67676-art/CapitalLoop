import {
  getTileById,
  HOTEL_LEVEL,
  type BotDifficulty,
  type ChatChannel,
  type ClientGameState,
  type GameAction,
  type GameDomainEvent,
  type MatchmakingPreferences,
  type MatchmakingStatusPayload,
  type PartialGameSettings,
  type PrivateRoomSnapshot,
  type RoomSessionCredentials,
  type SocketAck,
} from '@capitalloop/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PUBLIC_CONFIG,
  fetchPublicConfig,
  type PublicAppConfig,
} from '../services/publicConfigService';
import {
  clearAllReactions,
  ensureReactionSocketBound,
  processBotReactionsFromEvents,
} from '../services/reactionService';
import {
  clearRoomCredentials,
  loadLastRoomCredentials,
  loadRoomCredentials,
  loadTokenColor,
  loadTokenEmoji,
  saveNickname,
  saveRoomCredentials,
  saveTokenColor,
  saveTokenEmoji,
} from '../services/sessionStorage';
import { getSocket } from '../services/socketClient';
import { soundService, type SoundCue } from '../services/soundService';
import type {
  ToastItem,
  ToastKind,
  TradeAlertBannerState,
  VacationRewardNotice,
} from '../types/ui';
import { syncServerClock } from './useTurnTimer';

export interface GameSessionController {
  isConnected: boolean;
  isBusy: boolean;
  isRollingDice: boolean;
  room: PrivateRoomSnapshot | null;
  credentials: RoomSessionCredentials | null;
  savedReconnectCreds: RoomSessionCredentials | null;
  matchmakingStatus: MatchmakingStatusPayload | null;
  publicConfig: PublicAppConfig;
  toasts: ToastItem[];
  tradeBanner: TradeAlertBannerState | null;
  vacationNotice: VacationRewardNotice | null;
  dismissToast: (id: string) => void;
  dismissTradeBanner: () => void;
  dismissVacationNotice: () => void;
  pushToast: (kind: ToastKind, message: string) => void;
  createPrivateRoom: (
    nickname: string,
    options?: {
      preferredColor?: string;
      preferredTokenEmoji?: string;
      bots?: Array<{ difficulty: BotDifficulty; nickname?: string }>;
    },
  ) => Promise<boolean>;
  joinPrivateRoom: (
    roomCode: string,
    nickname: string,
    options?: { preferredColor?: string; preferredTokenEmoji?: string },
  ) => Promise<boolean>;
  startQuickMatch: (prefs: MatchmakingPreferences) => Promise<boolean>;
  cancelQuickMatch: () => Promise<void>;
  reconnectRoom: (creds: RoomSessionCredentials) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  setReady: (isReady: boolean) => Promise<void>;
  updateProfile: (updates: { color?: string; tokenEmoji?: string }) => Promise<void>;
  updateSettings: (settings: PartialGameSettings) => Promise<void>;
  toggleLock: (isLocked: boolean) => Promise<void>;
  kickPlayer: (targetPlayerId: string) => Promise<void>;
  assignTeam: (targetPlayerId: string, teamId: string | null) => Promise<void>;
  addBot: (difficulty: BotDifficulty, nickname?: string) => Promise<boolean>;
  removeBot: (botId: string) => Promise<boolean>;
  updateBotDifficulty: (botId: string, difficulty: BotDifficulty) => Promise<boolean>;
  startGame: () => Promise<void>;
  returnToLobby: () => Promise<void>;
  sendGameAction: (action: GameAction) => Promise<boolean>;
  sendChat: (text: string, channel?: ChatChannel) => Promise<boolean>;
}

export function useGameSession(): GameSessionController {
  const socket = getSocket();
  const [isConnected, setIsConnected] = useState<boolean>(socket.connected);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [isRollingDice, setIsRollingDice] = useState<boolean>(false);
  const [room, setRoom] = useState<PrivateRoomSnapshot | null>(null);
  const [credentials, setCredentials] = useState<RoomSessionCredentials | null>(null);
  const [savedReconnectCreds, setSavedReconnectCreds] = useState<RoomSessionCredentials | null>(
    () => loadLastRoomCredentials(),
  );
  const [matchmakingStatus, setMatchmakingStatus] = useState<MatchmakingStatusPayload | null>(null);
  const [publicConfig, setPublicConfig] = useState<PublicAppConfig>(DEFAULT_PUBLIC_CONFIG);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [tradeBanner, setTradeBanner] = useState<TradeAlertBannerState | null>(null);
  const [vacationNotice, setVacationNotice] = useState<VacationRewardNotice | null>(null);

  const credsRef = useRef<RoomSessionCredentials | null>(null);
  credsRef.current = credentials;
  const prevPlayerCountRef = useRef<number | null>(null);
  const prevRoomStatusRef = useRef<PrivateRoomSnapshot['status'] | null>(null);
  const actionInFlightRef = useRef<boolean>(false);
  const optimisticRollRef = useRef<boolean>(false);
  const lastToastRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const lastTradeAlertKeyRef = useRef<string>('');
  const tradeTimerRef = useRef<number | null>(null);
  const vacationTimerRef = useRef<number | null>(null);
  const diceTimerRef = useRef<number | null>(null);
  const soundTimersRef = useRef<Set<number>>(new Set());

  const clearScheduledSounds = useCallback(() => {
    for (const id of soundTimersRef.current) {
      window.clearTimeout(id);
    }
    soundTimersRef.current.clear();
  }, []);

  const scheduleSound = useCallback((cue: SoundCue, delayMs = 0) => {
    if (delayMs <= 0) {
      soundService.play(cue);
      return;
    }
    const id = window.setTimeout(() => {
      soundTimersRef.current.delete(id);
      soundService.play(cue);
    }, delayMs);
    soundTimersRef.current.add(id);
  }, []);

  const pushToast = useCallback((kind: ToastKind, message: string) => {
    const clean = message.trim();
    if (!clean) return;
    const key = `${kind}:${clean}`;
    const now = Date.now();
    if (lastToastRef.current.key === key && now - lastToastRef.current.at < 2500) {
      return;
    }
    lastToastRef.current = { key, at: now };

    const id = `toast_${now}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      const deduped = prev.filter((t) => !(t.kind === kind && t.message === clean));
      return [...deduped.slice(-2), { id, kind, message: clean }];
    });
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissTradeBanner = useCallback(() => {
    if (tradeTimerRef.current !== null) {
      window.clearTimeout(tradeTimerRef.current);
      tradeTimerRef.current = null;
    }
    setTradeBanner(null);
  }, []);

  const dismissVacationNotice = useCallback(() => {
    if (vacationTimerRef.current !== null) {
      window.clearTimeout(vacationTimerRef.current);
      vacationTimerRef.current = null;
    }
    setVacationNotice(null);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPublicConfig().then((cfg) => {
      if (active) setPublicConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (tradeTimerRef.current !== null) window.clearTimeout(tradeTimerRef.current);
      if (vacationTimerRef.current !== null) window.clearTimeout(vacationTimerRef.current);
      if (diceTimerRef.current !== null) window.clearTimeout(diceTimerRef.current);
      clearScheduledSounds();
      clearAllReactions();
    };
  }, [clearScheduledSounds]);

  const handleDomainEvents = useCallback(
    (events: GameDomainEvent[], nextState: ClientGameState | null, justStartedGame: boolean) => {
      const myId = credsRef.current?.playerId;
      const hasDiceRoll = events.some((e) => e.type === 'DICE_ROLLED');
      const landingDelay = hasDiceRoll ? 240 : 0;
      let scheduledVacation = false;

      for (const ev of events) {
        switch (ev.type) {
          case 'DICE_ROLLED': {
            const wasOptimistic = optimisticRollRef.current;
            optimisticRollRef.current = false;
            if (!wasOptimistic) {
              soundService.play('diceRoll');
              setIsRollingDice(true);
            }
            if (diceTimerRef.current !== null) {
              window.clearTimeout(diceTimerRef.current);
            }
            diceTimerRef.current = window.setTimeout(() => {
              setIsRollingDice(false);
              soundService.play('diceLand');
              diceTimerRef.current = null;
            }, wasOptimistic ? 180 : 230);
            break;
          }

          case 'PLAYER_MOVED': {
            if (ev.passedStart && ev.startBonus > 0) {
              scheduleSound('passStart', hasDiceRoll ? 220 : 0);
            }
            if (nextState && !scheduledVacation) {
              const landedTile = getTileById(nextState.settings.mapId, ev.to);
              if (landedTile.type === 'VACATION') {
                scheduledVacation = true;
                scheduleSound('vacation', landingDelay);
              }
            }
            break;
          }

          case 'PROPERTY_BOUGHT':
            soundService.play('buy');
            break;

          case 'RENT_PAID':
            if (myId && ev.toPlayerId === myId) {
              scheduleSound('rentReceive', landingDelay);
            } else {
              scheduleSound('rentPay', landingDelay);
            }
            break;

          case 'BUILDING_CHANGED':
            if (ev.delta > 0) {
              soundService.play(ev.houses >= HOTEL_LEVEL ? 'hotelBuild' : 'houseBuild');
            } else {
              soundService.play('buildingSell');
            }
            break;

          case 'MORTGAGE_CHANGED':
            soundService.play(ev.mortgaged ? 'mortgage' : 'unmortgage');
            break;

          case 'AUCTION_STARTED':
          case 'AUCTION_BID':
            soundService.play('auctionBid');
            break;

          case 'AUCTION_ENDED':
            if (ev.winnerId) {
              soundService.play('auctionWin');
            }
            break;

          case 'LOAN_TAKEN':
            soundService.play('moneyReceive');
            break;

          case 'LOAN_REPAID':
            soundService.play(ev.paidInFull ? 'unmortgage' : 'moneyDeduct');
            break;

          case 'LOAN_DEFAULTED':
            soundService.play('debtEnter');
            break;

          case 'LOAN_BUYOUT':
            soundService.play('auctionWin');
            break;

          case 'CARD_DRAWN':
            scheduleSound(
              ev.card.deck === 'CHANCE' ? 'surpriseCard' : 'treasuryCard',
              landingDelay,
            );
            break;

          case 'SENT_TO_JAIL':
            scheduleSound('jailEnter', landingDelay);
            break;

          case 'RELEASED_FROM_JAIL':
            scheduleSound(
              ev.method === 'BAIL' || ev.method === 'FORCED_BAIL' ? 'jailBail' : 'jailExit',
              ev.method === 'DOUBLES' ? landingDelay : 0,
            );
            break;

          case 'TAX_PAID':
            scheduleSound('taxPay', landingDelay);
            break;

          case 'VACATION_POT_WON': {
            if (!scheduledVacation) {
              scheduledVacation = true;
              scheduleSound('vacation', landingDelay);
            }
            const winnerName = nextState?.players[ev.playerId]?.nickname ?? 'Player';
            const noticeId = `vac_${Date.now()}_${ev.playerId}`;
            setVacationNotice({
              id: noticeId,
              playerId: ev.playerId,
              playerName: winnerName,
              amount: ev.amount,
            });
            if (vacationTimerRef.current !== null) {
              window.clearTimeout(vacationTimerRef.current);
            }
            vacationTimerRef.current = window.setTimeout(() => {
              setVacationNotice((cur) => (cur?.id === noticeId ? null : cur));
              vacationTimerRef.current = null;
            }, 3800);
            break;
          }

          case 'DEBT_REQUIRED':
            scheduleSound('debtEnter', hasDiceRoll ? landingDelay + 120 : 0);
            break;

          case 'EXTRA_TIME_GRANTED': {
            if (myId && (ev.granterId === myId || ev.recipientId === myId)) {
              const granterName = nextState?.players[ev.granterId]?.nickname ?? 'A player';
              const recipientName =
                nextState?.players[ev.recipientId]?.nickname ?? 'the active player';
              pushToast(
                'info',
                ev.recipientId === myId
                  ? `${granterName} granted you +${ev.seconds}s extra time.`
                  : `You granted ${recipientName} +${ev.seconds}s extra time.`,
              );
            }
            break;
          }

          case 'TURN_TIMEOUT': {
            if (myId && ev.playerId === myId) {
              pushToast('warning', 'Your turn timer expired — the game acted on your behalf.');
            }
            break;
          }

          case 'TURN_CHANGED': {
            if (!justStartedGame && myId && ev.nextPlayerId === myId) {
              scheduleSound('yourTurn', hasDiceRoll ? landingDelay + 140 : 80);
            }
            break;
          }

          case 'TRADE_UPDATED': {
            if (ev.status === 'ACCEPTED') {
              soundService.play('tradeAccept');
            } else if (ev.status === 'REJECTED' || ev.status === 'CANCELLED') {
              soundService.play('tradeReject');
            } else {
              soundService.play('tradePropose');
            }

            if (nextState) {
              const trade = nextState.trades.find((t) => t.id === ev.tradeId);
              const alertKey = `${ev.tradeId}:${ev.status}`;
              if (trade && lastTradeAlertKeyRef.current !== alertKey) {
                lastTradeAlertKeyRef.current = alertKey;
                const bannerId = `tb_${Date.now()}_${ev.tradeId}`;
                setTradeBanner({
                  id: bannerId,
                  trade,
                  status: ev.status,
                });
                if (tradeTimerRef.current !== null) {
                  window.clearTimeout(tradeTimerRef.current);
                }
                const autoHideMs = ev.status === 'PROPOSED' ? 12000 : 4500;
                tradeTimerRef.current = window.setTimeout(() => {
                  setTradeBanner((cur) => (cur?.id === bannerId ? null : cur));
                  tradeTimerRef.current = null;
                }, autoHideMs);
              }
            }
            break;
          }

          case 'PLAYER_BANKRUPT':
            scheduleSound('bankrupt', hasDiceRoll ? landingDelay + 100 : 0);
            break;

          case 'GAME_FINISHED':
            scheduleSound('victory', hasDiceRoll ? landingDelay + 140 : 80);
            break;

          default:
            break;
        }
      }
    },
    [pushToast, scheduleSound],
  );

  const reconnectRoom = useCallback(
    async (creds: RoomSessionCredentials): Promise<boolean> => {
      setIsBusy(true);
      return new Promise<boolean>((resolve) => {
        socket.emit(
          'room:reconnect',
          {
            roomCode: creds.roomCode,
            playerId: creds.playerId,
            sessionToken: creds.sessionToken,
          },
          (res) => {
            setIsBusy(false);
            if (!res.ok) {
              clearRoomCredentials(creds.roomCode);
              setSavedReconnectCreds(null);
              setCredentials(null);
              setRoom(null);
              prevPlayerCountRef.current = null;
              prevRoomStatusRef.current = null;
              pushToast('warning', res.error);
              resolve(false);
              return;
            }
            syncServerClock(res.data.room.serverNow);
            saveRoomCredentials(creds);
            setCredentials(creds);
            setSavedReconnectCreds(creds);
            setMatchmakingStatus(null);
            prevPlayerCountRef.current = res.data.room.players.length;
            prevRoomStatusRef.current = res.data.room.status;
            setRoom(res.data.room);
            resolve(true);
          },
        );
      });
    },
    [pushToast, socket],
  );

  useEffect(() => {
    ensureReactionSocketBound();

    const onConnect = () => {
      setIsConnected(true);
      if (credsRef.current) {
        void reconnectRoom(credsRef.current);
      }
    };

    const onDisconnect = () => {
      setIsConnected(false);
      setMatchmakingStatus(null);
    };

    const onRoomState = (snapshot: PrivateRoomSnapshot) => {
      syncServerClock(snapshot.serverNow);
      if (prevPlayerCountRef.current !== null) {
        if (snapshot.players.length > prevPlayerCountRef.current) {
          soundService.play('playerJoin');
        } else if (snapshot.players.length < prevPlayerCountRef.current) {
          soundService.play('playerLeave');
        }
      }

      const prevStatus = prevRoomStatusRef.current;
      const enteredGame =
        (prevStatus === 'LOBBY' || prevStatus === 'MATCH_SETUP') && snapshot.status === 'IN_GAME';
      if (enteredGame) {
        soundService.play('gameStart');
      }

      prevPlayerCountRef.current = snapshot.players.length;
      prevRoomStatusRef.current = snapshot.status;

      const myId = credsRef.current?.playerId;
      setRoom((prev) => {
        if (!prev || prev.roomCode !== snapshot.roomCode || !myId) {
          return snapshot;
        }
        const myTeamId =
          snapshot.gameState?.players[myId]?.teamId ??
          snapshot.players.find((p) => p.id === myId)?.teamId ??
          null;

        if (snapshot.settings.gameMode !== 'TEAM' || !myTeamId) {
          return snapshot;
        }

        const existingIds = new Set(snapshot.chat.map((m) => m.id));
        const retainedTeamMessages = prev.chat.filter(
          (m) => m.channel === 'TEAM' && m.teamId === myTeamId && !existingIds.has(m.id),
        );

        if (retainedTeamMessages.length === 0) {
          return snapshot;
        }

        const mergedChat = [...snapshot.chat, ...retainedTeamMessages].sort(
          (a, b) => a.timestamp - b.timestamp,
        );
        return { ...snapshot, chat: mergedChat };
      });
    };

    const onGameState = (payload: {
      roomCode: string;
      gameState: ClientGameState;
      events: GameDomainEvent[];
      serverNow?: number;
    }) => {
      syncServerClock(payload.serverNow ?? payload.gameState.serverNow);

      const prevStatus = prevRoomStatusRef.current;
      const nextStatus: PrivateRoomSnapshot['status'] =
        payload.gameState.phase === 'GAME_OVER' ? 'FINISHED' : 'IN_GAME';
      const justStartedGame =
        (prevStatus === 'LOBBY' || prevStatus === 'MATCH_SETUP') && nextStatus === 'IN_GAME';
      if (justStartedGame) {
        soundService.play('gameStart');
      }
      prevRoomStatusRef.current = nextStatus;

      setRoom((prev) => {
        if (!prev || prev.roomCode !== payload.roomCode) return prev;
        return {
          ...prev,
          status: nextStatus,
          gameState: payload.gameState,
          serverNow: payload.serverNow ?? prev.serverNow,
        };
      });
      handleDomainEvents(payload.events, payload.gameState, justStartedGame);
      processBotReactionsFromEvents(payload.roomCode, payload.gameState, payload.events);
    };

    const onChatMessage = (message: PrivateRoomSnapshot['chat'][number]) => {
      setRoom((prev) => {
        if (!prev || prev.roomCode !== message.roomCode) return prev;
        if (prev.chat.some((m) => m.id === message.id)) return prev;
        return { ...prev, chat: [...prev.chat, message] };
      });
    };

    const onKicked = (payload: { roomCode: string; reason: string }) => {
      clearRoomCredentials(payload.roomCode);
      setCredentials(null);
      setSavedReconnectCreds(null);
      setRoom(null);
      dismissTradeBanner();
      dismissVacationNotice();
      clearScheduledSounds();
      clearAllReactions();
      prevPlayerCountRef.current = null;
      prevRoomStatusRef.current = null;
      soundService.play('error');
      pushToast('error', payload.reason);
      if (window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }
    };

    const onRoomError = (payload: { code: string; error: string }) => {
      soundService.play('error');
      pushToast('error', payload.error);
    };

    const onMatchmakingStatus = (status: MatchmakingStatusPayload) => {
      if (status.status === 'CANCELLED' || status.status === 'IDLE') {
        setMatchmakingStatus(null);
      } else {
        setMatchmakingStatus(status);
      }
    };

    const onMatchmakingMatched = (payload: {
      credentials: RoomSessionCredentials;
      room: PrivateRoomSnapshot;
    }) => {
      syncServerClock(payload.room.serverNow);
      saveRoomCredentials(payload.credentials);
      setCredentials(payload.credentials);
      setSavedReconnectCreds(payload.credentials);
      setMatchmakingStatus(null);
      prevPlayerCountRef.current = payload.room.players.length;
      prevRoomStatusRef.current = payload.room.status;
      setRoom(payload.room);
      window.history.replaceState({}, '', `/room/${payload.credentials.roomCode}`);
      soundService.play(payload.room.status === 'IN_GAME' ? 'gameStart' : 'playerJoin');
      pushToast(
        'success',
        payload.room.status === 'MATCH_SETUP'
          ? 'Play Online match found! Review settings and click Ready.'
          : 'Play Online match found! Starting game...',
      );
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);
    socket.on('game:state', onGameState);
    socket.on('chat:message', onChatMessage);
    socket.on('room:kicked', onKicked);
    socket.on('room:error', onRoomError);
    socket.on('matchmaking:status', onMatchmakingStatus);
    socket.on('matchmaking:matched', onMatchmakingMatched);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      socket.off('game:state', onGameState);
      socket.off('chat:message', onChatMessage);
      socket.off('room:kicked', onKicked);
      socket.off('room:error', onRoomError);
      socket.off('matchmaking:status', onMatchmakingStatus);
      socket.off('matchmaking:matched', onMatchmakingMatched);
    };
  }, [
    clearScheduledSounds,
    dismissTradeBanner,
    dismissVacationNotice,
    handleDomainEvents,
    pushToast,
    reconnectRoom,
    socket,
  ]);

  useEffect(() => {
    const match = window.location.pathname.match(/^\/(?:room|join)\/([A-Za-z0-9]{5})$/i);
    if (match && match[1]) {
      const existing = loadRoomCredentials(match[1].toUpperCase());
      if (existing && !credsRef.current) {
        void reconnectRoom(existing);
      }
    }
  }, [reconnectRoom]);

  const createPrivateRoom = useCallback(
    async (
      nickname: string,
      options?: {
        preferredColor?: string;
        preferredTokenEmoji?: string;
        bots?: Array<{ difficulty: BotDifficulty; nickname?: string }>;
      },
    ): Promise<boolean> => {
      setIsBusy(true);
      saveNickname(nickname.trim());
      const preferredTokenEmoji = options?.preferredTokenEmoji ?? loadTokenEmoji() ?? undefined;
      const preferredColor = options?.preferredColor ?? loadTokenColor() ?? undefined;
      return new Promise<boolean>((resolve) => {
        socket.emit(
          'room:create',
          {
            nickname: nickname.trim(),
            preferredColor,
            preferredTokenEmoji,
            bots: options?.bots,
          },
          (res) => {
            setIsBusy(false);
            if (!res.ok) {
              soundService.play('error');
              pushToast('error', res.error);
              resolve(false);
              return;
            }
            syncServerClock(res.data.room.serverNow);
            saveRoomCredentials(res.data.credentials);
            setCredentials(res.data.credentials);
            setSavedReconnectCreds(res.data.credentials);
            setMatchmakingStatus(null);
            prevPlayerCountRef.current = res.data.room.players.length;
            prevRoomStatusRef.current = res.data.room.status;
            setRoom(res.data.room);
            window.history.replaceState({}, '', `/room/${res.data.credentials.roomCode}`);
            soundService.play('playerJoin');
            pushToast('success', `Room ${res.data.credentials.roomCode} created.`);
            resolve(true);
          },
        );
      });
    },
    [pushToast, socket],
  );

  const joinPrivateRoom = useCallback(
    async (
      roomCode: string,
      nickname: string,
      options?: { preferredColor?: string; preferredTokenEmoji?: string },
    ): Promise<boolean> => {
      const normalized = roomCode.trim().toUpperCase();
      const existing = loadRoomCredentials(normalized);
      if (existing) {
        const reconnected = await reconnectRoom(existing);
        if (reconnected) {
          window.history.replaceState({}, '', `/room/${normalized}`);
          return true;
        }
      }

      setIsBusy(true);
      saveNickname(nickname.trim());
      const preferredTokenEmoji = options?.preferredTokenEmoji ?? loadTokenEmoji() ?? undefined;
      const preferredColor = options?.preferredColor ?? loadTokenColor() ?? undefined;
      return new Promise<boolean>((resolve) => {
        socket.emit(
          'room:join',
          {
            roomCode: normalized,
            nickname: nickname.trim(),
            preferredColor,
            preferredTokenEmoji,
          },
          (res) => {
            setIsBusy(false);
            if (!res.ok) {
              soundService.play('error');
              pushToast('error', res.error);
              resolve(false);
              return;
            }
            syncServerClock(res.data.room.serverNow);
            saveRoomCredentials(res.data.credentials);
            setCredentials(res.data.credentials);
            setSavedReconnectCreds(res.data.credentials);
            setMatchmakingStatus(null);
            prevPlayerCountRef.current = res.data.room.players.length;
            prevRoomStatusRef.current = res.data.room.status;
            setRoom(res.data.room);
            window.history.replaceState({}, '', `/room/${res.data.credentials.roomCode}`);
            soundService.play('playerJoin');
            pushToast('success', `Joined room ${res.data.credentials.roomCode}.`);
            resolve(true);
          },
        );
      });
    },
    [pushToast, reconnectRoom, socket],
  );

  const startQuickMatch = useCallback(
    async (prefs: MatchmakingPreferences): Promise<boolean> => {
      setIsBusy(true);
      saveNickname(prefs.nickname.trim());
      const merged = {
        ...prefs,
        preferredTokenEmoji: prefs.preferredTokenEmoji ?? loadTokenEmoji() ?? undefined,
        preferredColor: prefs.preferredColor ?? loadTokenColor() ?? undefined,
      };
      return new Promise<boolean>((resolve) => {
        socket.emit(
          'matchmaking:join',
          {
            ...merged,
            nickname: prefs.nickname.trim(),
          },
          (res) => {
            setIsBusy(false);
            if (!res.ok) {
              soundService.play('error');
              pushToast('error', res.error);
              resolve(false);
              return;
            }
            if (res.data.status === 'SEARCHING') {
              setMatchmakingStatus(res.data);
            }
            resolve(true);
          },
        );
      });
    },
    [pushToast, socket],
  );

  const cancelQuickMatch = useCallback(async () => {
    await new Promise<void>((resolve) => {
      socket.emit('matchmaking:cancel', () => {
        setMatchmakingStatus(null);
        resolve();
      });
    });
  }, [socket]);

  const requireAuth = useCallback(() => {
    const creds = credsRef.current;
    if (!creds) {
      pushToast('error', 'No active room session.');
      return null;
    }
    return {
      roomCode: creds.roomCode,
      playerId: creds.playerId,
      sessionToken: creds.sessionToken,
    };
  }, [pushToast]);

  const handleAckError = useCallback(
    (res: SocketAck<unknown>) => {
      if (!res.ok) {
        soundService.play('error');
        pushToast('error', res.error);
        return false;
      }
      return true;
    },
    [pushToast],
  );

  const leaveRoom = useCallback(async () => {
    const auth = requireAuth();
    if (!auth) return;
    await new Promise<void>((resolve) => {
      socket.emit('room:leave', auth, () => {
        clearRoomCredentials(auth.roomCode);
        setCredentials(null);
        setSavedReconnectCreds(null);
        setRoom(null);
        dismissTradeBanner();
        dismissVacationNotice();
        clearScheduledSounds();
        clearAllReactions();
        prevPlayerCountRef.current = null;
        prevRoomStatusRef.current = null;
        window.history.replaceState({}, '', '/');
        resolve();
      });
    });
  }, [clearScheduledSounds, dismissTradeBanner, dismissVacationNotice, requireAuth, socket]);

  const setReady = useCallback(
    async (isReady: boolean) => {
      const auth = requireAuth();
      if (!auth) return;
      await new Promise<void>((resolve) => {
        socket.emit('room:setReady', { ...auth, isReady }, (res) => {
          handleAckError(res);
          resolve();
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  const updateProfile = useCallback(
    async (updates: { color?: string; tokenEmoji?: string }) => {
      const auth = requireAuth();
      if (!auth) return;
      if (updates.color) saveTokenColor(updates.color);
      if (updates.tokenEmoji) saveTokenEmoji(updates.tokenEmoji);
      await new Promise<void>((resolve) => {
        socket.emit('room:updateProfile', { ...auth, ...updates }, (res) => {
          handleAckError(res);
          resolve();
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  const updateSettings = useCallback(
    async (settings: PartialGameSettings) => {
      const auth = requireAuth();
      if (!auth) return;
      await new Promise<void>((resolve) => {
        socket.emit('room:updateSettings', { ...auth, settings }, (res) => {
          handleAckError(res);
          resolve();
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  const toggleLock = useCallback(
    async (isLocked: boolean) => {
      const auth = requireAuth();
      if (!auth) return;
      await new Promise<void>((resolve) => {
        socket.emit('room:toggleLock', { ...auth, isLocked }, (res) => {
          if (handleAckError(res)) {
            pushToast('info', isLocked ? 'Private room locked.' : 'Private room unlocked.');
          }
          resolve();
        });
      });
    },
    [handleAckError, pushToast, requireAuth, socket],
  );

  const kickPlayer = useCallback(
    async (targetPlayerId: string) => {
      const auth = requireAuth();
      if (!auth) return;
      await new Promise<void>((resolve) => {
        socket.emit('room:kickPlayer', { ...auth, targetPlayerId }, (res) => {
          if (handleAckError(res)) {
            pushToast('info', 'Player removed from room.');
          }
          resolve();
        });
      });
    },
    [handleAckError, pushToast, requireAuth, socket],
  );

  const assignTeam = useCallback(
    async (targetPlayerId: string, teamId: string | null) => {
      const auth = requireAuth();
      if (!auth) return;
      await new Promise<void>((resolve) => {
        socket.emit('room:assignTeam', { ...auth, targetPlayerId, teamId }, (res) => {
          handleAckError(res);
          resolve();
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  const addBot = useCallback(
    async (difficulty: BotDifficulty, nickname?: string): Promise<boolean> => {
      const auth = requireAuth();
      if (!auth) return false;
      return new Promise<boolean>((resolve) => {
        socket.emit('room:addBot', { ...auth, difficulty, nickname }, (res) => {
          resolve(handleAckError(res));
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  const removeBot = useCallback(
    async (botId: string): Promise<boolean> => {
      const auth = requireAuth();
      if (!auth) return false;
      return new Promise<boolean>((resolve) => {
        socket.emit('room:removeBot', { ...auth, botId }, (res) => {
          resolve(handleAckError(res));
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  const updateBotDifficulty = useCallback(
    async (botId: string, difficulty: BotDifficulty): Promise<boolean> => {
      const auth = requireAuth();
      if (!auth) return false;
      return new Promise<boolean>((resolve) => {
        socket.emit('room:updateBotDifficulty', { ...auth, botId, difficulty }, (res) => {
          resolve(handleAckError(res));
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  const startGame = useCallback(async () => {
    const auth = requireAuth();
    if (!auth) return;
    await new Promise<void>((resolve) => {
      socket.emit('room:startGame', auth, (res) => {
        handleAckError(res);
        resolve();
      });
    });
  }, [handleAckError, requireAuth, socket]);

  const returnToLobby = useCallback(async () => {
    const auth = requireAuth();
    if (!auth) return;
    await new Promise<void>((resolve) => {
      socket.emit('room:returnToLobby', auth, (res) => {
        if (handleAckError(res)) {
          dismissTradeBanner();
          dismissVacationNotice();
          clearScheduledSounds();
          clearAllReactions();
        }
        resolve();
      });
    });
  }, [clearScheduledSounds, dismissTradeBanner, dismissVacationNotice, handleAckError, requireAuth, socket]);

  const sendGameAction = useCallback(
    async (action: GameAction): Promise<boolean> => {
      const auth = requireAuth();
      if (!auth || actionInFlightRef.current) return false;
      actionInFlightRef.current = true;

      // Instant 0ms dice feedback so Roll Dice never feels sluggish waiting on network RTT
      if (action.type === 'ROLL_DICE') {
        optimisticRollRef.current = true;
        soundService.play('diceRoll');
        setIsRollingDice(true);
      }

      return new Promise<boolean>((resolve) => {
        const timeoutId = window.setTimeout(() => {
          actionInFlightRef.current = false;
          if (optimisticRollRef.current) {
            optimisticRollRef.current = false;
            setIsRollingDice(false);
          }
          pushToast('warning', 'Action timed out. Re-syncing state...');
          resolve(false);
        }, 8000);

        socket.emit('game:action', { ...auth, action }, (res) => {
          window.clearTimeout(timeoutId);
          actionInFlightRef.current = false;
          if (!res.ok && optimisticRollRef.current) {
            optimisticRollRef.current = false;
            setIsRollingDice(false);
          }
          resolve(handleAckError(res));
        });
      });
    },
    [handleAckError, pushToast, requireAuth, socket],
  );

  const sendChat = useCallback(
    async (text: string, channel: ChatChannel = 'ALL'): Promise<boolean> => {
      const auth = requireAuth();
      if (!auth) return false;
      return new Promise<boolean>((resolve) => {
        socket.emit('chat:send', { ...auth, text, channel }, (res) => {
          resolve(handleAckError(res));
        });
      });
    },
    [handleAckError, requireAuth, socket],
  );

  return {
    isConnected,
    isBusy,
    isRollingDice,
    room,
    credentials,
    savedReconnectCreds,
    matchmakingStatus,
    publicConfig,
    toasts,
    tradeBanner,
    vacationNotice,
    dismissToast,
    dismissTradeBanner,
    dismissVacationNotice,
    pushToast,
    createPrivateRoom,
    joinPrivateRoom,
    startQuickMatch,
    cancelQuickMatch,
    reconnectRoom,
    leaveRoom,
    setReady,
    updateProfile,
    updateSettings,
    toggleLock,
    kickPlayer,
    assignTeam,
    addBot,
    removeBot,
    updateBotDifficulty,
    startGame,
    returnToLobby,
    sendGameAction,
    sendChat,
  };
}
