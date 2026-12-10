import {
  BOT_DIFFICULTIES,
  getTeamPreset,
  MIN_PLAYERS,
  PLAYER_COLOR_PRESETS,
  TEAM_COLOR_PRESETS,
  type BotDifficulty,
  type ChatChannel,
  type PartialGameSettings,
  type PrivateRoomSnapshot,
} from '@capitalloop/shared';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import {
  CheckIcon,
  CopyIcon,
  CrownIcon,
  InfoIcon,
  LockIcon,
  PaletteIcon,
  RobotIcon,
  SunMoonIcon,
  UnlockIcon,
} from '../assets/icons';
import { TokenEmojiGlyph } from '../assets/tokenShapes';
import { AudioControlPopover } from '../components/AudioControlPopover';
import { ChatPanel } from '../components/ChatPanel';
import { EmojiPicker } from '../components/EmojiPicker';
import { SettingsPanel } from '../components/SettingsPanel';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { soundService } from '../services/soundService';
import type { ThemeMode } from '../types/theme';

function colorNameFor(hex: string): string {
  const preset = PLAYER_COLOR_PRESETS.find(
    (p) => p.hex.toLowerCase() === hex.toLowerCase(),
  );
  return preset?.name ?? hex;
}

function getLobbyTeamMeta(teamId: string | null | undefined) {
  if (!teamId) return null;
  const preset = TEAM_COLOR_PRESETS.find((tp) => tp.id === teamId);
  if (preset) return preset;
  return getTeamPreset(teamId);
}

function ChatBubbleIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

interface LobbyScreenProps {
  room: PrivateRoomSnapshot;
  myPlayerId: string;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onSetReady: (isReady: boolean) => Promise<void>;
  onUpdateProfile: (updates: { color?: string; tokenEmoji?: string }) => Promise<void>;
  onUpdateSettings: (patch: PartialGameSettings) => Promise<void>;
  onToggleLock: (isLocked: boolean) => Promise<void>;
  onKickPlayer: (targetPlayerId: string) => Promise<void>;
  /** Section 17 — host assigns a player (human or bot) to a team (TEAM mode only). */
  onAssignTeam: (targetPlayerId: string, teamId: string | null) => Promise<void>;
  onAddBot: (difficulty: BotDifficulty, nickname?: string) => Promise<boolean>;
  onRemoveBot: (botId: string) => Promise<boolean>;
  onUpdateBotDifficulty: (botId: string, difficulty: BotDifficulty) => Promise<boolean>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onSendChat: (text: string, channel?: ChatChannel) => Promise<boolean>;
  onOpenTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
  onCopied: (label: string) => void;
}

export function LobbyScreen({
  room,
  myPlayerId,
  themeMode,
  onToggleTheme,
  onSetReady,
  onUpdateProfile,
  onUpdateSettings,
  onToggleLock,
  onKickPlayer,
  onAssignTeam,
  onAddBot,
  onRemoveBot,
  onUpdateBotDifficulty,
  onStartGame,
  onLeaveRoom,
  onSendChat,
  onOpenTheme,
  onOpenInfo,
  onCopied,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const [newBotDifficulty, setNewBotDifficulty] = useState<BotDifficulty>('MEDIUM');
  const [addingBot, setAddingBot] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);

  const lobbyChatWrapRef = useRef<HTMLDivElement | null>(null);
  const isChatVisibleRef = useRef<boolean>(false);
  const prevRoomCodeRef = useRef<string>(room.roomCode);
  const processedChatIdsRef = useRef<Set<string>>(
    new Set(room.chat.map((m) => m.id)),
  );

  // Detect whether the Lobby chat box is currently visible in the viewport
  useEffect(() => {
    const el = lobbyChatWrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.35);
        isChatVisibleRef.current = visible;
        if (visible) {
          setUnreadChatCount(0);
        }
      },
      { threshold: [0, 0.35, 0.7] },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Play notification sound on incoming Lobby chat messages & increment unread count if chat isn't visible
  useEffect(() => {
    if (prevRoomCodeRef.current !== room.roomCode) {
      prevRoomCodeRef.current = room.roomCode;
      processedChatIdsRef.current = new Set(room.chat.map((m) => m.id));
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
      if (!isChatVisibleRef.current) {
        setUnreadChatCount((prev) => prev + incomingFromOthers.length);
      }
    }
  }, [room.chat, room.roomCode, myPlayerId]);

  const handleJumpToChat = () => {
    setUnreadChatCount(0);
    const el = lobbyChatWrapRef.current;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = el.querySelector<HTMLInputElement>('input[type="text"]');
      if (input) {
        window.setTimeout(() => input.focus({ preventScroll: true }), 260);
      }
    }
  };

  const me = room.players.find((p) => p.id === myPlayerId);
  const isHost = room.hostId === myPlayerId;
  const isTeamMode = room.settings.gameMode === 'TEAM';
  const myTeamMeta = isTeamMode ? getLobbyTeamMeta(me?.teamId) : null;
  const inviteUrl = `${window.location.origin}/join/${room.roomCode}`;

  const usedColors = new Set(
    room.players.filter((p) => p.id !== myPlayerId).map((p) => p.color.toLowerCase()),
  );
  const takenEmojis = new Set(
    room.players.filter((p) => p.id !== myPlayerId).map((p) => p.tokenEmoji),
  );

  const allGuestsReady = room.players
    .filter((p) => !p.isHost && !p.isBot)
    .every((p) => p.isReady);

  // In TEAM mode, if everyone has a manual team assigned, require at least 2 distinct teams
  const allAssignedTeams = room.players.every((p) => Boolean(p.teamId));
  const distinctTeamCount = new Set(room.players.map((p) => p.teamId).filter(Boolean)).size;
  const invalidSingleTeam = isTeamMode && allAssignedTeams && distinctTeamCount < 2;

  const canStart =
    isHost && room.players.length >= MIN_PLAYERS && allGuestsReady && !invalidSingleTeam;
  const canAddMoreBots = isHost && room.players.length < room.settings.maxPlayers;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      onCopied('Invite link copied to clipboard!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onCopied(`Room code: ${room.roomCode}`);
    }
  };

  const handleAddBot = async () => {
    if (!canAddMoreBots || addingBot) return;
    setAddingBot(true);
    try {
      await onAddBot(newBotDifficulty);
    } finally {
      setAddingBot(false);
    }
  };

  return (
    <div className="lobby-screen">
      <header className="panel-card lobby-header">
        <div className="lobby-header-brand">
          <CapitalLoopLogo variant="compact" size={30} />
          <span className="badge-pill">
            {room.isLocked ? <LockIcon size={12} /> : <UnlockIcon size={12} />}
            {room.visibility === 'PUBLIC_MATCH' ? 'Play Online' : 'Private Lobby'}
          </span>
          {isTeamMode && (
            <span className="badge-pill" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
              Team Mode
            </span>
          )}
        </div>

        <div className="lobby-header-actions">
          <button
            type="button"
            className={`btn btn-secondary btn-sm lobby-chat-jump-btn ${unreadChatCount > 0 ? 'has-unread' : ''}`}
            onClick={handleJumpToChat}
            aria-label={unreadChatCount > 0 ? `Chat, ${unreadChatCount} unread messages` : 'Jump to Lobby Chat'}
            title="Jump to Room Chat"
          >
            <ChatBubbleIcon size={14} />
            <span>{unreadChatCount > 0 ? `Chat (${unreadChatCount})` : 'Chat'}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            title={themeMode === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            onClick={onToggleTheme}
            aria-label="Toggle theme"
          >
            <SunMoonIcon isLight={themeMode === 'light'} size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Rules & About"
            onClick={() => onOpenInfo('rules')}
            aria-label="Rules and About"
          >
            <InfoIcon size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Customize Theme"
            onClick={onOpenTheme}
            aria-label="Customize Theme"
          >
            <PaletteIcon size={15} />
          </button>
          <AudioControlPopover />

          {isHost && room.visibility !== 'PUBLIC_MATCH' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void onToggleLock(!room.isLocked)}
            >
              {room.isLocked ? <UnlockIcon size={14} /> : <LockIcon size={14} />}
              {room.isLocked ? 'Unlock' : 'Lock'}
            </button>
          )}

          {isHost ? (
            <button
              type="button"
              className="btn btn-start-game btn-sm"
              disabled={!canStart}
              title={
                invalidSingleTeam
                  ? 'Assign players to at least 2 different teams to start.'
                  : undefined
              }
              onClick={() => void onStartGame()}
            >
              Start Game ({room.players.length}/{room.settings.maxPlayers})
            </button>
          ) : (
            <button
              type="button"
              className={`btn btn-sm ${me?.isReady ? 'btn-ready-confirmed' : 'btn-ready-idle'}`}
              onClick={() => void onSetReady(!me?.isReady)}
            >
              <CheckIcon size={15} />
              {me?.isReady ? 'Ready!' : 'Click Ready'}
            </button>
          )}

          <button type="button" className="btn btn-danger btn-sm" onClick={() => void onLeaveRoom()}>
            Leave
          </button>
        </div>
      </header>

      <div className="lobby-grid">
        {/* Left Column: Invite, Players, Team Assignment, AI Bots & Avatar Picker */}
        <section className="panel-card lobby-section">
          {room.visibility !== 'PUBLIC_MATCH' && (
            <div className="invite-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  PRIVATE ROOM CODE
                </span>
                <span className="invite-code-big">{room.roomCode}</span>
              </div>
              <div className="invite-url-row">
                <span className="invite-url-text" title={inviteUrl}>
                  {inviteUrl}
                </span>
                <button
                  type="button"
                  className={`btn btn-copy btn-xs ${copied ? 'is-copied' : ''}`}
                  onClick={() => void copyInvite()}
                >
                  {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          <div>
            <h3 className="section-heading" style={{ marginBottom: 10 }}>
              <span>
                Players ({room.players.length}/{room.settings.maxPlayers})
              </span>
              {room.players.length < MIN_PLAYERS ? (
                <span style={{ fontSize: '0.72rem', color: '#f59e0b' }}>
                  Add friend or AI bot
                </span>
              ) : invalidSingleTeam ? (
                <span style={{ fontSize: '0.72rem', color: '#ef4444' }}>
                  Need 2+ teams
                </span>
              ) : null}
            </h3>

            {isTeamMode && (
              <div
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--text-secondary)',
                  marginBottom: 8,
                  padding: '6px 9px',
                  borderRadius: 8,
                  background: 'rgba(255, 107, 91, 0.1)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <strong>Team Rules:</strong> $0 teammate rent • Shared color sets for building •
                Whole team wins together • Private Team Chat enabled.
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {room.players.map((player) => {
                const playerTeam = isTeamMode ? getLobbyTeamMeta(player.teamId) : null;
                return (
                  <div
                    key={player.id}
                    className="lobby-player-row"
                    style={
                      playerTeam
                        ? { borderLeft: `3px solid ${playerTeam.color}` }
                        : undefined
                    }
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className="player-avatar-dot player-avatar-emoji"
                        style={{ '--token-color': player.color } as CSSProperties}
                        aria-hidden="true"
                      >
                        <TokenEmojiGlyph emoji={player.tokenEmoji} size={18} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: '0.86rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {player.nickname}
                          </span>
                          {player.isHost && <CrownIcon size={13} style={{ color: '#facc15' }} />}
                          {player.isBot && (
                            <span className="bot-pill">
                              <RobotIcon size={11} />
                              AI
                            </span>
                          )}
                          {player.id === myPlayerId && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--accent)' }}>(You)</span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: player.isReady ? '#10b981' : 'var(--text-muted)',
                          }}
                        >
                          {player.isHost
                            ? 'Host'
                            : player.isBot
                              ? `${player.botDifficulty ?? 'MEDIUM'} AI • Ready`
                              : player.isReady
                                ? 'Ready'
                                : 'Not ready'}
                          {!player.isBot && !player.isConnected ? ' • Reconnecting...' : ''}
                        </div>
                        {isTeamMode && playerTeam && (
                          <div className="player-team-badge" style={{ fontSize: '0.68rem', marginTop: 2 }}>
                            <span style={{ color: playerTeam.color, fontWeight: 800 }}>
                              ● {playerTeam.name}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {/* Host team assignment dropdown (works for BOTH humans and AI bots) */}
                      {isHost && isTeamMode && (
                        <select
                          className="select-field team-assign-select"
                          aria-label={`Team for ${player.nickname}`}
                          value={player.teamId ?? ''}
                          onChange={(e) =>
                            void onAssignTeam(player.id, e.target.value === '' ? null : e.target.value)
                          }
                          style={{ minWidth: 102, fontSize: '0.72rem', padding: '4px 7px' }}
                        >
                          <option value="">Auto team</option>
                          {TEAM_COLOR_PRESETS.map((tp) => (
                            <option key={tp.id} value={tp.id}>
                              {tp.name}
                            </option>
                          ))}
                        </select>
                      )}

                      {isHost && player.isBot && (
                        <>
                          <select
                            className="select-field bot-diff-select"
                            aria-label={`Difficulty for ${player.nickname}`}
                            value={player.botDifficulty ?? 'MEDIUM'}
                            onChange={(e) =>
                              void onUpdateBotDifficulty(player.id, e.target.value as BotDifficulty)
                            }
                          >
                            {BOT_DIFFICULTIES.map((diff) => (
                              <option key={diff} value={diff}>
                                {diff.charAt(0) + diff.slice(1).toLowerCase()}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="btn btn-danger btn-xs"
                            onClick={() => void onRemoveBot(player.id)}
                          >
                            Remove
                          </button>
                        </>
                      )}

                      {isHost && !player.isHost && !player.isBot && (
                        <button
                          type="button"
                          className="btn btn-danger btn-xs"
                          onClick={() => void onKickPlayer(player.id)}
                          title={
                            player.isConnected
                              ? 'Remove this player from the room'
                              : 'Player is offline — kick to free their seat'
                          }
                        >
                          {player.isConnected ? 'Remove' : 'Kick (Offline)'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {isHost && (
              <div className="lobby-add-bot-bar">
                <select
                  className="select-field"
                  style={{ flex: 1, minWidth: 0, padding: '7px 10px', fontSize: '0.82rem' }}
                  aria-label="New AI bot difficulty"
                  value={newBotDifficulty}
                  onChange={(e) => setNewBotDifficulty(e.target.value as BotDifficulty)}
                >
                  {BOT_DIFFICULTIES.map((diff) => (
                    <option key={diff} value={diff}>
                      {diff.charAt(0) + diff.slice(1).toLowerCase()} Bot
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ flexShrink: 0 }}
                  disabled={!canAddMoreBots || addingBot}
                  onClick={() => void handleAddBot()}
                >
                  <RobotIcon size={14} />
                  + Add Bot
                </button>
              </div>
            )}
          </div>

          {me && (
            <div className="lobby-token-customizer">
              <div className="token-customizer-heading">
                <div className="setting-label">Your Token &amp; Color</div>
                <span className="token-customizer-hint">
                  Pick any emoji + your color — it syncs to every player instantly.
                </span>
              </div>

              <div className="token-preview-row">
                <span
                  className="player-avatar-dot player-avatar-emoji token-preview-badge"
                  style={{ '--token-color': me.color, width: 44, height: 44 } as CSSProperties}
                  aria-hidden="true"
                >
                  <TokenEmojiGlyph emoji={me.tokenEmoji} size={26} />
                </span>
                <span className="token-preview-text">
                  Your token is{' '}
                  <span style={{ color: me.color, fontWeight: 700 }}>{colorNameFor(me.color)}</span>{' '}
                  ring.
                </span>
              </div>

              <div className="setting-label" style={{ marginTop: 4 }}>
                Token Emoji
              </div>
              <EmojiPicker
                selected={me.tokenEmoji}
                onSelect={(emoji) => void onUpdateProfile({ tokenEmoji: emoji })}
                takenEmojis={takenEmojis}
              />

              <div className="setting-label">Your Token Color</div>
              <div className="color-swatch-grid">
                {PLAYER_COLOR_PRESETS.map((preset) => {
                  const selected = me.color.toLowerCase() === preset.hex.toLowerCase();
                  const taken = usedColors.has(preset.hex.toLowerCase());
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`color-swatch ${selected ? 'selected' : ''} ${taken ? 'taken' : ''}`}
                      style={{ background: preset.hex }}
                      disabled={taken}
                      title={taken ? `${preset.name} (Taken)` : preset.name}
                      onClick={() => void onUpdateProfile({ color: preset.hex })}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Center Column: Mobile-Portrait-Safe Scrollable Game Settings */}
        <section className="panel-card lobby-section lobby-settings-section">
          <h3 className="section-heading">
            <span>Game Settings</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              {isHost ? 'Host Controls Active' : 'View Only (Host edits)'}
            </span>
          </h3>
          <div className="lobby-settings-scroll">
            <SettingsPanel
              settings={room.settings}
              editable={isHost}
              currentPlayerCount={room.players.length}
              onChange={(patch) => void onUpdateSettings(patch)}
            />
          </div>
        </section>

        {/* Right Column: Room & Team Chat */}
        <div
          ref={lobbyChatWrapRef}
          className="lobby-chat-wrap"
          onClick={() => {
            if (unreadChatCount > 0) setUnreadChatCount(0);
          }}
        >
          <ChatPanel
            messages={room.chat}
            onSend={onSendChat}
            isTeamMode={isTeamMode}
            myTeam={myTeamMeta}
          />
        </div>
      </div>
    </div>
  );
}
