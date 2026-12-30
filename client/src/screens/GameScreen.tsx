import {
  getTeamPreset,
  getTileById,
  HOTEL_LEVEL,
  TEAM_COLOR_PRESETS,
  type ChatChannel,
  type ClientGameState,
  type GameAction,
  type PlayerGameState,
  type PrivateRoomSnapshot,
} from '@capitalloop/shared';
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { CountryFlag } from '../assets/countryFlags';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  InfoIcon,
  PaletteIcon,
  PalmIcon,
  SettingsIcon,
  SunMoonIcon,
  TileCategoryIcon,
} from '../assets/icons';
import { TokenEmojiGlyph } from '../assets/tokenShapes';
import { GameBoard } from '../board/GameBoard';
import { HouseIndicators } from '../board/HouseIndicators';
import { ActionBar } from '../components/ActionBar';
import { ActivityLog } from '../components/ActivityLog';
import { AudioControlPopover } from '../components/AudioControlPopover';
import { ChatPanel } from '../components/ChatPanel';
import { GrantExtraTimeButton } from '../components/GrantExtraTimeButton';
import { PlayerListPanel } from '../components/PlayerListPanel';
import { PlayerReactionBubble } from '../components/ReactionWidgets';
import { SettingsPanel } from '../components/SettingsPanel';
import { TradeNotificationBanner } from '../components/TradeNotificationBanner';
import { TurnTimerPill } from '../components/TurnTimerPill';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { CardDrawModal } from '../modals/CardDrawModal';
import { JailModal } from '../modals/JailModal';
import { ModalShell } from '../modals/ModalShell';
import { TaxModal } from '../modals/TaxModal';
import { loadRoomCredentials } from '../services/sessionStorage';
import { getSocket } from '../services/socketClient';
import { soundService } from '../services/soundService';
import type { ThemeMode } from '../types/theme';
import type {
  ActiveModalState,
  MobileDrawerTab,
  TradeAlertBannerState,
  VacationRewardNotice,
} from '../types/ui';

const AuctionModal = lazy(() =>
  import('../modals/AuctionModal').then((m) => ({ default: m.AuctionModal })),
);
const BankLoanModal = lazy(() =>
  import('../modals/BankLoanModal').then((m) => ({ default: m.BankLoanModal })),
);
const BankruptcyModal = lazy(() =>
  import('../modals/BankruptcyModal').then((m) => ({ default: m.BankruptcyModal })),
);
const BuildAssetsModal = lazy(() =>
  import('../modals/BuildAssetsModal').then((m) => ({ default: m.BuildAssetsModal })),
);
const GameOverModal = lazy(() =>
  import('../modals/GameOverModal').then((m) => ({ default: m.GameOverModal })),
);
const MortgageModal = lazy(() =>
  import('../modals/MortgageModal').then((m) => ({ default: m.MortgageModal })),
);
const PropertyDeedModal = lazy(() =>
  import('../modals/PropertyDeedModal').then((m) => ({ default: m.PropertyDeedModal })),
);
const TradeModal = lazy(() =>
  import('../modals/TradeModal').then((m) => ({ default: m.TradeModal })),
);

interface GameScreenProps {
  room: PrivateRoomSnapshot;
  gameState: ClientGameState;
  myPlayerId: string;
  isRollingDice: boolean;
  themeMode: ThemeMode;
  tradeBanner: TradeAlertBannerState | null;
  vacationNotice: VacationRewardNotice | null;
  onDismissTradeBanner: () => void;
  onDismissVacationNotice: () => void;
  onToggleTheme: () => void;
  onAction: (action: GameAction) => Promise<boolean>;
  onSendChat: (text: string, channel?: ChatChannel) => Promise<boolean>;
  onReturnToLobby: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onKickPlayer: (targetPlayerId: string) => Promise<void>;
  onStartKickVote?: (targetPlayerId: string) => Promise<boolean>;
  onCastKickVote?: (voteId: string, vote: 'YES' | 'NO') => Promise<boolean>;
  onOpenTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
  onCopied: (label: string) => void;
}

interface MobileCashPopup {
  id: number;
  delta: number;
}

/**
 * Isolated memoized strip so floating +$ / -$ popup state updates never re-render GameBoard.
 */
const MobileCashStrip = memo(function MobileCashStrip({
  roomCode,
  orderedPlayers,
  currentPlayerId,
  myPlayerId,
  isGameOver,
  onOpenPlayersTab,
}: {
  roomCode: string;
  orderedPlayers: PlayerGameState[];
  currentPlayerId: string;
  myPlayerId: string;
  isGameOver: boolean;
  onOpenPlayersTab: () => void;
}) {
  const [popupsByPlayer, setPopupsByPlayer] = useState<Record<string, MobileCashPopup[]>>({});
  const prevCashRef = useRef<Record<string, number>>({});
  const prevRoomRef = useRef<string>(roomCode);
  const initRef = useRef<boolean>(false);
  const seqRef = useRef<number>(1);
  const timersRef = useRef<Set<number>>(new Set());

  const cashSig = orderedPlayers.map((p) => `${p.id}:${p.cash}`).join('|');

  useEffect(() => {
    if (prevRoomRef.current !== roomCode) {
      prevRoomRef.current = roomCode;
      initRef.current = false;
      prevCashRef.current = {};
      setPopupsByPlayer({});
    }

    if (!initRef.current) {
      const initial: Record<string, number> = {};
      for (const p of orderedPlayers) initial[p.id] = p.cash;
      prevCashRef.current = initial;
      initRef.current = true;
      return;
    }

    const spawned: Array<{ playerId: string; item: MobileCashPopup }> = [];
    for (const p of orderedPlayers) {
      const prev = prevCashRef.current[p.id];
      if (prev !== undefined && prev !== p.cash) {
        spawned.push({
          playerId: p.id,
          item: { id: seqRef.current++, delta: p.cash - prev },
        });
      }
      prevCashRef.current[p.id] = p.cash;
    }

    if (spawned.length > 0) {
      setPopupsByPlayer((prev) => {
        const updated = { ...prev };
        for (const { playerId, item } of spawned) {
          const list = updated[playerId] ?? [];
          updated[playerId] = [...list.slice(-1), item];
        }
        return updated;
      });

      const timerId = window.setTimeout(() => {
        timersRef.current.delete(timerId);
        const removeIds = new Set(spawned.map((s) => s.item.id));
        setPopupsByPlayer((prev) => {
          const updated: Record<string, MobileCashPopup[]> = {};
          for (const [pid, list] of Object.entries(prev)) {
            const kept = list.filter((it) => !removeIds.has(it.id));
            if (kept.length > 0) updated[pid] = kept;
          }
          return updated;
        });
      }, 1200);
      timersRef.current.add(timerId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cashSig, roomCode]);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current.clear();
    };
  }, []);

  if (orderedPlayers.length === 0) return null;

  return (
    <div className="mobile-cash-strip" role="region" aria-label="All players live cash">
      {orderedPlayers.map((player) => {
        const isTurn = player.id === currentPlayerId && !isGameOver;
        const isSelf = player.id === myPlayerId;
        const isLowCash = !player.isBankrupt && player.cash < 100;
        const popups = popupsByPlayer[player.id] ?? [];

        return (
          <button
            key={player.id}
            type="button"
            className={`mobile-cash-chip ${isTurn ? 'is-turn' : ''} ${isSelf ? 'is-self' : ''} ${player.isBankrupt ? 'is-bankrupt' : ''}`}
            style={{ '--chip-color': player.color, position: 'relative', overflow: 'visible' } as CSSProperties}
            onClick={onOpenPlayersTab}
            title={`${player.nickname}: $${player.cash.toLocaleString()} — tap for details`}
            aria-label={`${player.nickname}${isSelf ? ' (You)' : ''}, ${
              player.isBankrupt ? 'Bankrupt' : `$${player.cash.toLocaleString()}`
            }`}
          >
            <span className="mobile-cash-token" aria-hidden="true">
              <TokenEmojiGlyph emoji={player.tokenEmoji} color={player.color} size={13} />
            </span>
            <span className="mobile-cash-info">
              <span className="mobile-cash-name">
                {isSelf ? 'You' : player.nickname}
                {player.inJail && !player.isBankrupt ? ' 🔒' : ''}
              </span>
              <span
                className={`mobile-cash-amount ${
                  player.isBankrupt ? 'is-out' : isLowCash ? 'is-low' : ''
                }`}
              >
                {player.isBankrupt ? 'OUT' : `$${player.cash.toLocaleString()}`}
              </span>
            </span>

            {popups.length > 0 && (
              <span className="cash-delta-anchor cash-delta-mobile" aria-hidden="true">
                {popups.map((popup) => (
                  <span
                    key={popup.id}
                    className={`cash-delta-pill ${popup.delta > 0 ? 'is-gain' : 'is-loss'}`}
                  >
                    {popup.delta > 0
                      ? `+$${popup.delta.toLocaleString()}`
                      : `-$${Math.abs(popup.delta).toLocaleString()}`}
                  </span>
                ))}
              </span>
            )}

            <PlayerReactionBubble playerId={player.id} variant="mobile" />
          </button>
        );
      })}
    </div>
  );
});

export function GameScreen({
  room,
  gameState,
  myPlayerId,
  isRollingDice,
  themeMode,
  tradeBanner,
  vacationNotice,
  onDismissTradeBanner,
  onDismissVacationNotice,
  onToggleTheme,
  onAction,
  onSendChat,
  onReturnToLobby,
  onLeaveRoom,
  onStartKickVote,
  onCastKickVote,
  onOpenTheme,
  onOpenInfo,
  onCopied,
}: GameScreenProps) {
  const [modal, setModal] = useState<ActiveModalState>({ kind: 'NONE' });
  const [mobileTab, setMobileTab] = useState<MobileDrawerTab>('board');
  const [mobileZoomed, setMobileZoomed] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);
  const [dismissedJailTurn, setDismissedJailTurn] = useState<number>(-1);
  const [dismissedDebtSig, setDismissedDebtSig] = useState<string>('');
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [voteSecondsLeft, setVoteSecondsLeft] = useState<number>(0);
  const [voteSubmitting, setVoteSubmitting] = useState<boolean>(false);

  const mobileTabRef = useRef<MobileDrawerTab>(mobileTab);
  mobileTabRef.current = mobileTab;

  const prevRoomCodeRef = useRef<string>(room.roomCode);
  const processedChatIdsRef = useRef<Set<string>>(
    new Set(room.chat.map((m) => m.id)),
  );
  const prevSoundCashRef = useRef<Record<string, number>>({});
  const soundCashInitRef = useRef<boolean>(false);

  // Zero-render cash change SFX tracker (fires once per transaction across desktop & mobile)
  const cashSoundSig = gameState.turnOrder
    .map((id) => `${id}:${gameState.players[id]?.cash ?? -1}`)
    .join('|');

  useEffect(() => {
    if (!soundCashInitRef.current) {
      const initial: Record<string, number> = {};
      for (const id of gameState.turnOrder) {
        const p = gameState.players[id];
        if (p) initial[id] = p.cash;
      }
      prevSoundCashRef.current = initial;
      soundCashInitRef.current = true;
      return;
    }

    let myDelta: number | null = null;
    let firstDelta: number | null = null;
    for (const id of gameState.turnOrder) {
      const p = gameState.players[id];
      if (!p) continue;
      const prev = prevSoundCashRef.current[id];
      if (prev !== undefined && prev !== p.cash) {
        const diff = p.cash - prev;
        if (id === myPlayerId) myDelta = diff;
        if (firstDelta === null) firstDelta = diff;
      }
      prevSoundCashRef.current[id] = p.cash;
    }

    const primaryDelta = myDelta ?? firstDelta;
    if (primaryDelta !== null) {
      soundService.play(primaryDelta > 0 ? 'cashGain' : 'cashLoss');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cashSoundSig, room.roomCode, myPlayerId]);

  // Track incoming chat messages from other players
  useEffect(() => {
    if (prevRoomCodeRef.current !== room.roomCode) {
      prevRoomCodeRef.current = room.roomCode;
      processedChatIdsRef.current = new Set(room.chat.map((m) => m.id));
      soundCashInitRef.current = false;
      prevSoundCashRef.current = {};
      setUnreadChatCount(0);
      return;
    }

    const incomingFromOthers = room.chat.filter((msg) => {
      if (processedChatIdsRef.current.has(msg.id)) return false;
      processedChatIdsRef.current.add(msg.id);
      return !msg.isSystem && msg.senderId !== myPlayerId;
    });

    if (incomingFromOthers.length > 0) {
      soundService.play('chatMessage');
      if (mobileTabRef.current !== 'chat') {
        setUnreadChatCount((prev) => prev + incomingFromOthers.length);
      }
    }
  }, [room.chat, room.roomCode, myPlayerId]);

  useEffect(() => {
    if (mobileTab === 'chat' && unreadChatCount > 0) {
      setUnreadChatCount(0);
    }
  }, [mobileTab, unreadChatCount]);

  const activeKickVote = room.activeKickVote ?? null;
  const serverClockOffsetRef = useRef<number>(room.serverNow - Date.now());
  serverClockOffsetRef.current = room.serverNow - Date.now();

  useEffect(() => {
    if (!activeKickVote) {
      setVoteSecondsLeft(0);
      setVoteSubmitting(false);
      return;
    }

    const updateRemaining = () => {
      const approxServerNow = Date.now() + serverClockOffsetRef.current;
      const left = Math.max(0, Math.ceil((activeKickVote.expiresAt - approxServerNow) / 1000));
      setVoteSecondsLeft(left);
    };
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 500);
    return () => window.clearInterval(interval);
  }, [activeKickVote]);

  const handleStartVoteKick = useCallback(
    async (targetPlayerId: string) => {
      if (onStartKickVote) {
        await onStartKickVote(targetPlayerId);
        return;
      }
      const creds = loadRoomCredentials(room.roomCode);
      if (!creds) return;
      getSocket().emit(
        'room:startKickVote',
        {
          roomCode: creds.roomCode,
          playerId: creds.playerId,
          sessionToken: creds.sessionToken,
          targetPlayerId,
        },
        (res) => {
          if (!res.ok) {
            soundService.play('error');
            onCopied(res.error);
          }
        },
      );
    },
    [onCopied, onStartKickVote, room.roomCode],
  );

  const handleCastVoteKick = useCallback(
    async (voteId: string, vote: 'YES' | 'NO') => {
      if (voteSubmitting) return;
      setVoteSubmitting(true);
      try {
        if (onCastKickVote) {
          await onCastKickVote(voteId, vote);
          return;
        }
        const creds = loadRoomCredentials(room.roomCode);
        if (!creds) return;
        await new Promise<void>((resolve) => {
          getSocket().emit(
            'room:castKickVote',
            {
              roomCode: creds.roomCode,
              playerId: creds.playerId,
              sessionToken: creds.sessionToken,
              voteId,
              vote,
            },
            (res) => {
              if (!res.ok) {
                soundService.play('error');
                onCopied(res.error);
              }
              resolve();
            },
          );
        });
      } finally {
        setVoteSubmitting(false);
      }
    },
    [onCastKickVote, onCopied, room.roomCode, voteSubmitting],
  );

  const me = gameState.players[myPlayerId];
  const isHost = room.hostId === myPlayerId;
  const isTeamMode = gameState.settings.gameMode === 'TEAM';
  const myTeam = useMemo(() => {
    if (!isTeamMode || !me?.teamId) return null;
    const fromState = gameState.teams?.find((t) => t.id === me.teamId);
    if (fromState) return { id: fromState.id, name: fromState.name, color: fromState.color };
    const fromPreset = TEAM_COLOR_PRESETS.find((t) => t.id === me.teamId);
    if (fromPreset) return { id: fromPreset.id, name: fromPreset.name, color: fromPreset.color };
    const fallback = getTeamPreset(me.teamId);
    return { id: fallback.id, name: fallback.name, color: fallback.color };
  }, [gameState.teams, isTeamMode, me?.teamId]);

  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex] ?? '';
  const currentPlayer = gameState.players[currentPlayerId];
  const isMyTurn = currentPlayerId === myPlayerId;
  const activeDeadline = gameState.phase === 'GAME_OVER' ? null : gameState.turnDeadlineAt;
  const inviteUrl = `${window.location.origin}/join/${room.roomCode}`;

  const orderedPlayers = useMemo(() => {
    const list: PlayerGameState[] = [];
    for (const id of gameState.turnOrder) {
      const p = gameState.players[id];
      if (p) list.push(p);
    }
    return list;
  }, [gameState.turnOrder, gameState.players]);

  const myProperties = useMemo(
    () =>
      Object.values(gameState.properties)
        .filter((p) => p.ownerId === myPlayerId)
        .sort((a, b) => a.tileId - b.tileId),
    [gameState.properties, myPlayerId],
  );

  const pendingTrades = useMemo(
    () =>
      gameState.trades.filter(
        (t) => t.status === 'PENDING' && (t.proposerId === myPlayerId || t.recipientId === myPlayerId),
      ),
    [gameState.trades, myPlayerId],
  );

  const handleInspectTile = useCallback((tileId: number) => {
    setModal({ kind: 'DEED', tileId });
  }, []);

  const handleOpenBuild = useCallback(() => {
    setModal({ kind: 'BUILD_ASSETS' });
  }, []);

  const handleOpenTrade = useCallback(() => {
    setModal({ kind: 'TRADE_CREATE' });
  }, []);

  const handleOpenMortgage = useCallback(() => {
    setModal({ kind: 'MORTGAGE' });
  }, []);

  const handleOpenBankLoan = useCallback(() => {
    setModal({ kind: 'BANK_LOAN' });
  }, []);

  const handleQuickTrade = useCallback((targetPlayerId: string) => {
    setModal({ kind: 'TRADE_CREATE', targetPlayerId });
  }, []);

  const handleInspectTrade = useCallback((tradeId: string) => {
    setModal({ kind: 'TRADE_VIEW', tradeId });
  }, []);

  const handleOpenPlayersTab = useCallback(() => {
    setMobileTab('players');
  }, []);

  useEffect(() => {
    if (gameState.phase === 'GAME_OVER') {
      setModal({ kind: 'NONE' });
    }
  }, [gameState.phase]);

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      onCopied('Invite URL copied!');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopied(`Room code: ${room.roomCode}`);
    }
  };

  const showJailNotice =
    isMyTurn &&
    gameState.phase === 'WAITING_FOR_ROLL' &&
    Boolean(me?.inJail) &&
    dismissedJailTurn !== gameState.turnNumber;

  const currentDebtSig = gameState.pendingDebt
    ? `${gameState.pendingDebt.debtorId}:${gameState.pendingDebt.amount}:${gameState.turnNumber}:${gameState.pendingDebt.reason}`
    : '';
  useEffect(() => {
    if (dismissedDebtSig && dismissedDebtSig !== currentDebtSig) {
      setDismissedDebtSig('');
    }
  }, [currentDebtSig, dismissedDebtSig]);

  const showMandatoryDebtModal =
    gameState.phase === 'DEBT_RESOLUTION' &&
    gameState.pendingDebt?.debtorId === myPlayerId &&
    modal.kind !== 'MORTGAGE' &&
    modal.kind !== 'BANK_LOAN' &&
    modal.kind !== 'DEED' &&
    modal.kind !== 'BUILD_ASSETS' &&
    modal.kind !== 'TRADE_CREATE' &&
    modal.kind !== 'TRADE_VIEW' &&
    dismissedDebtSig !== currentDebtSig;

  const activeTradeForView =
    modal.kind === 'TRADE_VIEW'
      ? gameState.trades.find((t) => t.id === modal.tradeId)
      : undefined;

  const isCardBannerActive = gameState.phase === 'CARD_REVEAL' && Boolean(gameState.pendingCard);
  const isMyTaxBannerActive =
    gameState.phase === 'TAX_DECISION' &&
    Boolean(gameState.pendingTax) &&
    gameState.pendingTax?.playerId === myPlayerId;

  let activeEventBanner: ReactNode = null;
  if (isCardBannerActive && gameState.pendingCard) {
    activeEventBanner = (
      <CardDrawModal
        pendingCard={gameState.pendingCard}
        drawerName={gameState.players[gameState.pendingCard.drawnByPlayerId]?.nickname ?? 'Player'}
        isMyCard={gameState.pendingCard.drawnByPlayerId === myPlayerId}
        onAction={onAction}
      />
    );
  } else if (isMyTaxBannerActive && gameState.pendingTax) {
    activeEventBanner = <TaxModal pendingTax={gameState.pendingTax} onAction={onAction} />;
  } else if (activeKickVote && gameState.phase !== 'GAME_OVER') {
    const isTarget = activeKickVote.targetPlayerId === myPlayerId;
    const isEligible = activeKickVote.eligibleVoterIds.includes(myPlayerId);
    const votedYes = activeKickVote.yesVoterIds.includes(myPlayerId);
    const votedNo = activeKickVote.noVoterIds.includes(myPlayerId);
    const hasVoted = votedYes || votedNo;

    activeEventBanner = (
      <div className="inline-event-banner" role="alert" aria-live="assertive">
        <div className="inline-event-copy">
          <div className="inline-event-eyebrow">
            Vote to Kick • {voteSecondsLeft}s left
          </div>
          <div className="inline-event-title">
            Remove {activeKickVote.targetNickname}? ({activeKickVote.yesVoterIds.length}/
            {activeKickVote.requiredYesVotes} votes needed)
          </div>
          <p className="inline-event-desc">
            {isTarget
              ? 'Other players are voting on whether to remove you from this match.'
              : `Started by ${activeKickVote.initiatorNickname}.`}
          </p>
        </div>
        {!isTarget && isEligible && (
          <div className="inline-event-actions" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {hasVoted ? (
              <span
                className="badge-pill"
                style={{ fontWeight: 700, color: votedYes ? '#fb7185' : 'var(--text-secondary)' }}
              >
                You voted {votedYes ? 'YES' : 'NO'}
              </span>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-danger btn-xs"
                  disabled={voteSubmitting}
                  onClick={() => void handleCastVoteKick(activeKickVote.id, 'YES')}
                >
                  Vote Yes
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  disabled={voteSubmitting}
                  onClick={() => void handleCastVoteKick(activeKickVote.id, 'NO')}
                >
                  Vote No
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  } else if (tradeBanner) {
    activeEventBanner = (
      <TradeNotificationBanner
        banner={tradeBanner}
        gameState={gameState}
        myPlayerId={myPlayerId}
        onInspectTrade={handleInspectTrade}
        onDismiss={onDismissTradeBanner}
      />
    );
  } else if (vacationNotice) {
    activeEventBanner = (
      <div className="inline-event-banner event-vacation" role="status" aria-live="polite">
        <div className="inline-event-icon" aria-hidden="true">
          <PalmIcon size={18} />
        </div>
        <div className="inline-event-copy">
          <div className="inline-event-eyebrow">Vacation Cash Reward</div>
          <div className="inline-event-title">
            {vacationNotice.playerName} received +${vacationNotice.amount.toLocaleString()}!
          </div>
          <p className="inline-event-desc">
            Credited automatically upon landing on Vacation.
          </p>
        </div>
        <div className="inline-event-actions">
          <button
            type="button"
            className="icon-btn inline-event-dismiss"
            onClick={onDismissVacationNotice}
            aria-label="Dismiss vacation reward notice"
          >
            <CloseIcon size={12} />
          </button>
        </div>
      </div>
    );
  } else if (showJailNotice && me) {
    activeEventBanner = (
      <JailModal
        player={me}
        onClose={() => setDismissedJailTurn(gameState.turnNumber)}
      />
    );
  }

  const bannerHandlesPhaseAction = isCardBannerActive || isMyTaxBannerActive;

  return (
    <div className="game-shell">
      {/* MOBILE TOP COMPACT HUD */}
      <header className="panel-card mobile-top-hud">
        <div className="mobile-hud-left">
          <span
            className="color-dot"
            style={{ background: currentPlayer?.color ?? 'var(--accent)', width: 10, height: 10 }}
          />
          <div className="mobile-hud-text">
            <div className="mobile-hud-turn">
              {isMyTurn ? 'Your Turn' : `${currentPlayer?.nickname ?? 'Player'}'s Turn`}
            </div>
            <div className="mobile-hud-meta">
              <span className="mobile-hud-cash">${(me?.cash ?? 0).toLocaleString()}</span>
              <span>• T{gameState.turnNumber}</span>
              <TurnTimerPill
                deadlineAt={activeDeadline}
                serverNow={gameState.serverNow}
                variant="inline"
              />
            </div>
          </div>
        </div>

        <div className="mobile-hud-actions">
          <GrantExtraTimeButton gameState={gameState} myPlayerId={myPlayerId} onAction={onAction} compact />
          {mobileTab === 'board' && (
            <button
              type="button"
              className={`btn btn-xs ${mobileZoomed ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMobileZoomed((z) => !z)}
              title="Toggle board zoom for closer reading"
            >
              {mobileZoomed ? 'Fit' : 'Zoom'}
            </button>
          )}
          <button
            type="button"
            className="icon-btn mobile-hud-icon-btn"
            onClick={onToggleTheme}
            aria-label="Toggle Light or Dark Theme"
            title={themeMode === 'dark' ? 'Light Theme' : 'Dark Theme'}
          >
            <SunMoonIcon isLight={themeMode === 'light'} size={13} />
          </button>
          <AudioControlPopover compact />
          <button
            type="button"
            className="icon-btn mobile-hud-icon-btn"
            onClick={() => setModal({ kind: 'SETTINGS_VIEW' })}
            aria-label="View room settings"
          >
            <SettingsIcon size={13} />
          </button>
        </div>
      </header>

      {/* ISOLATED MOBILE LIVE PLAYER CASH STRIP */}
      {mobileTab === 'board' && (
        <MobileCashStrip
          roomCode={room.roomCode}
          orderedPlayers={orderedPlayers}
          currentPlayerId={currentPlayerId}
          myPlayerId={myPlayerId}
          isGameOver={gameState.phase === 'GAME_OVER'}
          onOpenPlayersTab={handleOpenPlayersTab}
        />
      )}

      {/* LEFT RAIL */}
      <aside
        className={`game-rail rail-left ${
          mobileTab === 'chat' || mobileTab === 'log' ? 'mobile-active' : 'mobile-hidden'
        }`}
      >
        <div className="panel-card game-brand-bar">
          <CapitalLoopLogo variant="compact" size={28} />
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              type="button"
              className="icon-btn"
              title={themeMode === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              onClick={onToggleTheme}
              aria-label="Toggle theme"
            >
              <SunMoonIcon isLight={themeMode === 'light'} size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="About & Rules"
              onClick={() => onOpenInfo('rules')}
            >
              <InfoIcon size={14} />
            </button>
            <button type="button" className="icon-btn" title="Theme Customizer" onClick={onOpenTheme}>
              <PaletteIcon size={14} />
            </button>
            <AudioControlPopover />
          </div>
        </div>

        <div className="panel-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
              {room.visibility === 'PUBLIC_MATCH' ? 'Play Online' : 'Share this game'}
            </span>
            <span className="badge-pill">{room.roomCode}</span>
          </div>
          {room.visibility !== 'PUBLIC_MATCH' && (
            <div className="invite-url-row">
              <span className="invite-url-text">{inviteUrl}</span>
              <button
                type="button"
                className={`btn btn-copy btn-xs ${copied ? 'is-copied' : ''}`}
                onClick={() => void copyInvite()}
              >
                {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              style={{ flex: 1 }}
              onClick={() => setModal({ kind: 'SETTINGS_VIEW' })}
            >
              <SettingsIcon size={13} />
              View settings
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => void onLeaveRoom()}
            >
              Leave
            </button>
          </div>
        </div>

        {mobileTab === 'log' ? (
          <div className="panel-card chat-panel">
            <div className="section-heading">
              <span>Activity Log</span>
            </div>
            <ActivityLog entries={gameState.log} players={gameState.players} />
          </div>
        ) : (
          <ChatPanel
            roomCode={room.roomCode}
            myPlayerId={myPlayerId}
            messages={room.chat}
            onSend={onSendChat}
            isTeamMode={isTeamMode}
            myTeam={myTeam}
          />
        )}
      </aside>

      {/* CENTER STAGE */}
      <main className={`game-board-stage ${mobileTab === 'board' ? '' : 'mobile-hidden'}`}>
        <GameBoard
          gameState={gameState}
          myPlayerId={myPlayerId}
          isRollingDice={isRollingDice}
          mobileZoomed={mobileZoomed}
          inlineEventBanner={activeEventBanner}
          bannerHandlesPhaseAction={bannerHandlesPhaseAction}
          onAction={onAction}
          onInspectTile={handleInspectTile}
          onOpenBuild={handleOpenBuild}
          onOpenTrade={handleOpenTrade}
          onOpenMortgage={handleOpenMortgage}
          onOpenBankLoan={handleOpenBankLoan}
        />
      </main>

      {/* MOBILE EVENT BANNER SLOT */}
      {mobileTab === 'board' && activeEventBanner && (
        <div className="mobile-event-slot" aria-live="polite">
          {activeEventBanner}
        </div>
      )}

      {/* MOBILE CENTRALIZED ACTION DOCK */}
      {mobileTab === 'board' && !bannerHandlesPhaseAction && (
        <div className="panel-card mobile-action-dock">
          <ActionBar
            gameState={gameState}
            myPlayerId={myPlayerId}
            onAction={onAction}
            onOpenBuild={handleOpenBuild}
            onOpenTrade={handleOpenTrade}
            onOpenMortgage={handleOpenMortgage}
            onOpenBankLoan={handleOpenBankLoan}
          />
        </div>
      )}

      {/* RIGHT RAIL */}
      <aside
        className={`game-rail rail-right ${mobileTab === 'players' ? 'mobile-active' : 'mobile-hidden'}`}
      >
        <PlayerListPanel
          gameState={gameState}
          hostId={room.hostId}
          myPlayerId={myPlayerId}
          hasActiveKickVote={Boolean(activeKickVote)}
          onQuickTrade={handleQuickTrade}
          onVoteKickPlayer={(targetId) => void handleStartVoteKick(targetId)}
          onOpenBankLoan={handleOpenBankLoan}
        />

        <div className="panel-card trades-quick-panel">
          <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="setting-label">Active Offers ({pendingTrades.length})</span>
            {me && !me.isBankrupt && gameState.phase !== 'GAME_OVER' && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                style={{ color: '#fb7185' }}
                onClick={() => setModal({ kind: 'BANKRUPTCY_CONFIRM' })}
                title="Forfeit match and declare bankruptcy"
              >
                Forfeit
              </button>
            )}
          </div>

          {pendingTrades.length === 0 ? (
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              No pending trade offers. Use the central Trade button to send one.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 130, overflowY: 'auto' }}>
              {pendingTrades.map((trade) => {
                const proposer = gameState.players[trade.proposerId];
                const recipient = gameState.players[trade.recipientId];
                const incoming = trade.recipientId === myPlayerId;
                return (
                  <div
                    key={trade.id}
                    className={`trade-mini-card ${incoming ? 'trade-mini-incoming' : ''}`}
                  >
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {proposer?.nickname} → {recipient?.nickname}
                      </span>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        ${trade.offered.cash} / {trade.offered.propertyIds.length} prop ⇄ $
                        {trade.requested.cash} / {trade.requested.propertyIds.length} prop
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-xs ${incoming ? 'btn-success' : 'btn-secondary'}`}
                      onClick={() => setModal({ kind: 'TRADE_VIEW', tradeId: trade.id })}
                    >
                      {incoming ? 'Review' : 'View'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel-card properties-panel">
          <div className="section-heading">
            <span>My Portfolio ({myProperties.length})</span>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Tap to inspect</span>
          </div>

          <div className="properties-list">
            {myProperties.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', textAlign: 'center', marginTop: 12 }}>
                No properties owned yet
              </div>
            ) : (
              myProperties.map((prop) => {
                const tile = getTileById(gameState.settings.mapId, prop.tileId);
                return (
                  <button
                    key={prop.tileId}
                    type="button"
                    className="property-mini-row"
                    onClick={() => setModal({ kind: 'DEED', tileId: prop.tileId })}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                      <span
                        className="color-dot"
                        style={{ background: me?.color ?? 'var(--accent)' }}
                      />
                      {tile.brandKey ? (
                        <BrandLogo
                          brandKey={tile.brandKey}
                          brandColor={tile.brandColor}
                          badgeCode={tile.badgeCode}
                          size={16}
                        />
                      ) : (tile.type === 'STREET' || tile.type === 'TRANSIT') && tile.countryCode ? (
                        <CountryFlag code={tile.countryCode} countryName={tile.country} size={15} />
                      ) : (
                        <TileCategoryIcon kind={tile.iconKind} size={14} />
                      )}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {tile.name}
                      </span>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                      {prop.mortgaged ? (
                        <span style={{ fontSize: '0.7rem', color: '#fb7185', fontWeight: 800 }}>MORT</span>
                      ) : prop.houses > 0 ? (
                        <HouseIndicators houses={prop.houses >= HOTEL_LEVEL ? HOTEL_LEVEL : prop.houses} />
                      ) : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="mobile-drawer-bar" aria-label="Mobile navigation">
        {(['board', 'players', 'chat', 'log'] as MobileDrawerTab[]).map((tab) => {
          const hasChatUnread = tab === 'chat' && unreadChatCount > 0;
          const label =
            tab === 'players' && pendingTrades.length > 0
              ? `Players (${pendingTrades.length})`
              : hasChatUnread
                ? `Chat (${unreadChatCount})`
                : tab;

          return (
            <button
              key={tab}
              type="button"
              className={`mobile-tab-btn ${mobileTab === tab ? 'active' : ''} ${hasChatUnread ? 'has-unread' : ''}`}
              onClick={() => setMobileTab(tab)}
              aria-label={hasChatUnread ? `Chat, ${unreadChatCount} unread messages` : tab}
            >
              <span style={{ textTransform: 'capitalize' }}>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* MODALS */}
      <Suspense fallback={<div className="modal-lazy-fallback" />}>
        {gameState.phase === 'AUCTION_ACTIVE' && gameState.activeAuction && (
          <AuctionModal
            auction={gameState.activeAuction}
            gameState={gameState}
            myPlayerId={myPlayerId}
            onAction={onAction}
          />
        )}

        {showMandatoryDebtModal && gameState.pendingDebt && (
          <BankruptcyModal
            gameState={gameState}
            myPlayerId={myPlayerId}
            debt={gameState.pendingDebt}
            onAction={onAction}
            onOpenLiquidation={() => setModal({ kind: 'MORTGAGE' })}
            onClose={() => {
              setDismissedDebtSig(currentDebtSig);
            }}
          />
        )}

        {gameState.phase === 'GAME_OVER' && (
          <GameOverModal
            gameState={gameState}
            isHost={isHost}
            onReturnToLobby={onReturnToLobby}
            onLeaveRoom={onLeaveRoom}
          />
        )}

        {modal.kind === 'DEED' && (
          <PropertyDeedModal
            tileId={modal.tileId}
            gameState={gameState}
            myPlayerId={myPlayerId}
            onAction={onAction}
            onClose={() => setModal({ kind: 'NONE' })}
          />
        )}

        {modal.kind === 'BUILD_ASSETS' && (
          <BuildAssetsModal
            gameState={gameState}
            myPlayerId={myPlayerId}
            onAction={onAction}
            onClose={() => setModal({ kind: 'NONE' })}
          />
        )}

        {modal.kind === 'TRADE_CREATE' && (
          <TradeModal
            gameState={gameState}
            myPlayerId={myPlayerId}
            mode="CREATE"
            initialTargetPlayerId={modal.targetPlayerId}
            onAction={onAction}
            onClose={() => setModal({ kind: 'NONE' })}
          />
        )}

        {modal.kind === 'TRADE_VIEW' && activeTradeForView && (
          <TradeModal
            gameState={gameState}
            myPlayerId={myPlayerId}
            mode="VIEW"
            existingTrade={activeTradeForView}
            onAction={onAction}
            onClose={() => setModal({ kind: 'NONE' })}
          />
        )}

        {modal.kind === 'MORTGAGE' && (
          <MortgageModal
            gameState={gameState}
            myPlayerId={myPlayerId}
            onAction={onAction}
            onClose={() => setModal({ kind: 'NONE' })}
          />
        )}

        {modal.kind === 'BANK_LOAN' && (
          <BankLoanModal
            gameState={gameState}
            myPlayerId={myPlayerId}
            onAction={onAction}
            onClose={() => setModal({ kind: 'NONE' })}
          />
        )}

        {modal.kind === 'BANKRUPTCY_CONFIRM' && (
          <BankruptcyModal
            gameState={gameState}
            myPlayerId={myPlayerId}
            onAction={onAction}
            onOpenLiquidation={() => setModal({ kind: 'MORTGAGE' })}
            onClose={() => setModal({ kind: 'NONE' })}
          />
        )}

        {modal.kind === 'SETTINGS_VIEW' && (
          <ModalShell
            title="Active Room Settings"
            subtitle={`Room ${room.roomCode}`}
            wide
            onClose={() => setModal({ kind: 'NONE' })}
          >
            <SettingsPanel
              settings={room.settings}
              editable={false}
              currentPlayerCount={room.players.length}
              compactBoards
            />
            <div className="modal-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setModal({ kind: 'NONE' })}>
                Close
              </button>
            </div>
          </ModalShell>
        )}
      </Suspense>
    </div>
  );
}
