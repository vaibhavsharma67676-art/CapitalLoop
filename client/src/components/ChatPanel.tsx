import {
  CHAT_MAX_LENGTH,
  type ChatChannel,
  type ChatMessage,
  type ChatTypingPayload,
} from '@capitalloop/shared';
import {
  type CSSProperties,
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SendIcon } from '../assets/icons';
import { TokenEmojiGlyph } from '../assets/tokenShapes';
import { loadRoomCredentials } from '../services/sessionStorage';
import { getSocket } from '../services/socketClient';

interface ChatPanelTeamInfo {
  id: string;
  name: string;
  color: string;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string, channel?: ChatChannel) => Promise<boolean>;
  isTeamMode?: boolean;
  myTeam?: ChatPanelTeamInfo | null;
  roomCode?: string;
  myPlayerId?: string;
}

interface ActiveTyper {
  playerId: string;
  playerName: string;
  playerColor: string;
  expiresAt: number;
}

const TYPING_EMIT_THROTTLE_MS = 1_600;
const TYPING_IDLE_STOP_MS = 2_400;
const TYPING_SAFETY_EXPIRE_MS = 5_000;

export function ChatPanel({
  messages,
  onSend,
  isTeamMode = false,
  myTeam = null,
  roomCode,
  myPlayerId,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [channel, setChannel] = useState<ChatChannel>('ALL');
  const [activeTypers, setActiveTypers] = useState<Record<string, ActiveTyper>>({});

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isTypingSentRef = useRef<boolean>(false);
  const lastTypingEmitRef = useRef<number>(0);
  const typingStopTimerRef = useRef<number | null>(null);
  const lastTypingChannelRef = useRef<ChatChannel>('ALL');

  const resolvedRoomCode = roomCode ?? messages[0]?.roomCode ?? '';
  const canUseTeamChat = Boolean(isTeamMode && myTeam);
  const activeChannel: ChatChannel = canUseTeamChat ? channel : 'ALL';

  const emitMyTyping = useCallback(
    (isTyping: boolean, targetChannel: ChatChannel = activeChannel) => {
      if (!resolvedRoomCode) return;
      const creds = loadRoomCredentials(resolvedRoomCode);
      if (!creds) return;

      const now = Date.now();
      if (isTyping) {
        if (
          isTypingSentRef.current &&
          lastTypingChannelRef.current === targetChannel &&
          now - lastTypingEmitRef.current < TYPING_EMIT_THROTTLE_MS
        ) {
          return;
        }
        isTypingSentRef.current = true;
        lastTypingEmitRef.current = now;
        lastTypingChannelRef.current = targetChannel;
      } else {
        if (!isTypingSentRef.current) return;
        isTypingSentRef.current = false;
      }

      getSocket().emit('chat:typing', {
        roomCode: creds.roomCode,
        playerId: creds.playerId,
        sessionToken: creds.sessionToken,
        isTyping,
        channel: targetChannel,
      });
    },
    [activeChannel, resolvedRoomCode],
  );

  useEffect(() => {
    if (!canUseTeamChat && channel !== 'ALL') {
      setChannel('ALL');
    }
  }, [canUseTeamChat, channel]);

  // Clear typing on old channel if user switches between All and Team
  useEffect(() => {
    if (isTypingSentRef.current && lastTypingChannelRef.current !== activeChannel) {
      emitMyTyping(false, lastTypingChannelRef.current);
    }
  }, [activeChannel, emitMyTyping]);

  // Listen for live chat:typing events from other players and AI bots
  useEffect(() => {
    const socket = getSocket();

    const handleTyping = (payload: ChatTypingPayload) => {
      if (resolvedRoomCode && payload.roomCode.toUpperCase() !== resolvedRoomCode.toUpperCase()) {
        return;
      }
      if (myPlayerId && payload.playerId === myPlayerId) {
        return;
      }
      if (payload.channel === 'TEAM' && (!myTeam || payload.teamId !== myTeam.id)) {
        return;
      }

      setActiveTypers((prev) => {
        if (!payload.isTyping) {
          if (!prev[payload.playerId]) return prev;
          const next = { ...prev };
          delete next[payload.playerId];
          return next;
        }
        return {
          ...prev,
          [payload.playerId]: {
            playerId: payload.playerId,
            playerName: payload.playerName,
            playerColor: payload.playerColor,
            expiresAt: Date.now() + TYPING_SAFETY_EXPIRE_MS,
          },
        };
      });
    };

    socket.on('chat:typing', handleTyping);
    return () => {
      socket.off('chat:typing', handleTyping);
    };
  }, [myPlayerId, myTeam, resolvedRoomCode]);

  // Safety sweeper so a disconnected player's typing dots never linger
  useEffect(() => {
    if (Object.keys(activeTypers).length === 0) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setActiveTypers((prev) => {
        let changed = false;
        const next: Record<string, ActiveTyper> = {};
        for (const [pid, typer] of Object.entries(prev)) {
          if (typer.expiresAt > now) {
            next[pid] = typer;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 900);
    return () => window.clearInterval(interval);
  }, [activeTypers]);

  // Clear a sender's typing indicator the instant their message arrives
  useEffect(() => {
    const latest = messages[messages.length - 1];
    if (!latest || latest.isSystem) return;
    setActiveTypers((prev) => {
      if (!prev[latest.senderId]) return prev;
      const next = { ...prev };
      delete next[latest.senderId];
      return next;
    });
  }, [messages]);

  // Clean up on room change or unmount
  useEffect(() => {
    setActiveTypers({});
    return () => {
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (isTypingSentRef.current) {
        emitMyTyping(false, lastTypingChannelRef.current);
      }
    };
  }, [emitMyTyping, resolvedRoomCode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleTextChange = (nextValue: string) => {
    setText(nextValue);

    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }

    if (nextValue.trim().length > 0) {
      emitMyTyping(true, activeChannel);
      typingStopTimerRef.current = window.setTimeout(() => {
        typingStopTimerRef.current = null;
        emitMyTyping(false, activeChannel);
      }, TYPING_IDLE_STOP_MS);
    } else {
      emitMyTyping(false, activeChannel);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    emitMyTyping(false, activeChannel);

    setSending(true);
    try {
      const ok = await onSend(trimmed, activeChannel);
      if (ok) {
        setText('');
      }
    } finally {
      setSending(false);
    }
  };

  const typerList = useMemo(() => Object.values(activeTypers).slice(0, 3), [activeTypers]);
  const typingAriaLabel = useMemo(() => {
    if (typerList.length === 0) return '';
    if (typerList.length === 1) return `${typerList[0]!.playerName} is typing`;
    return `${typerList.map((t) => t.playerName).join(', ')} are typing`;
  }, [typerList]);

  return (
    <div className="panel-card chat-panel">
      <style>{`
        @keyframes clTypingDotPulse {
          0%, 80%, 100% {
            transform: translateY(0) scale(0.78);
            opacity: 0.42;
          }
          40% {
            transform: translateY(-3px) scale(1);
            opacity: 1;
          }
        }
        .cl-typing-bar {
          display: flex;
          align-items: center;
          justify-content: flex-start;
          gap: 6px;
          padding: 2px 4px 4px;
          min-height: 22px;
        }
        .cl-typing-tokens {
          display: inline-flex;
          align-items: center;
          gap: 3px;
        }
        .cl-typing-token-chip {
          width: 18px;
          height: 18px;
          min-width: 18px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.28);
          border: 1px solid rgba(255, 255, 255, 0.24);
          flex-shrink: 0;
        }
        .cl-typing-dots {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 4px 7px;
          border-radius: 999px;
          background: var(--bg-surface-muted, rgba(148, 163, 184, 0.16));
          border: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.22));
        }
        .cl-typing-dot {
          width: 4.5px;
          height: 4.5px;
          border-radius: 50%;
          background: var(--text-secondary, #cbd5e1);
          animation: clTypingDotPulse 1.15s infinite ease-in-out;
        }
        .cl-typing-dot:nth-child(2) {
          animation-delay: 0.16s;
        }
        .cl-typing-dot:nth-child(3) {
          animation-delay: 0.32s;
        }
      `}</style>

      <div className="section-heading">
        <span>Room Chat</span>
        {canUseTeamChat && myTeam ? (
          <div
            role="group"
            aria-label="Chat channel"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              padding: 2,
              borderRadius: 8,
              background: 'var(--bg-surface-muted, rgba(148, 163, 184, 0.14))',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setChannel('ALL')}
              style={{
                border: 'none',
                borderRadius: 6,
                padding: '2px 8px',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeChannel === 'ALL' ? 'var(--accent)' : 'transparent',
                color: activeChannel === 'ALL' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setChannel('TEAM')}
              title={`Private chat visible only to ${myTeam.name}`}
              style={{
                border: 'none',
                borderRadius: 6,
                padding: '2px 8px',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeChannel === 'TEAM' ? myTeam.color : 'transparent',
                color: activeChannel === 'TEAM' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              Team
            </button>
          </div>
        ) : (
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Private</span>
        )}
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', textAlign: 'center', marginTop: 12 }}>
            No messages yet
          </div>
        ) : (
          messages.map((msg) => {
            const isTeamMsg = msg.channel === 'TEAM';
            const teamAccent = myTeam?.color ?? '#4F46E5';
            return (
              <div
                key={msg.id}
                className={`chat-bubble ${msg.isSystem ? 'system' : ''}`}
                style={
                  isTeamMsg
                    ? {
                        borderLeft: `3px solid ${teamAccent}`,
                        background: 'rgba(79, 70, 229, 0.08)',
                      }
                    : undefined
                }
              >
                {isTeamMsg && (
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: '0.62rem',
                      fontWeight: 800,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: '#ffffff',
                      background: teamAccent,
                      padding: '1px 5px',
                      borderRadius: 4,
                      marginRight: 6,
                      verticalAlign: 'middle',
                    }}
                  >
                    TEAM
                  </span>
                )}
                {!msg.isSystem && (
                  <strong style={{ color: msg.senderColor, marginRight: 6 }}>
                    {msg.senderName}:
                  </strong>
                )}
                <span>{msg.text}</span>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {typerList.length > 0 && (
        <div
          className="cl-typing-bar"
          role="status"
          aria-live="polite"
          aria-label={typingAriaLabel}
          title={typingAriaLabel}
        >
          <span className="cl-typing-tokens" aria-hidden="true">
            {typerList.map((typer) => (
              <span
                key={typer.playerId}
                className="cl-typing-token-chip"
                style={{ background: typer.playerColor } as CSSProperties}
                title={`${typer.playerName} is typing...`}
              >
                <TokenEmojiGlyph color={typer.playerColor} size={11} />
              </span>
            ))}
          </span>
          <span className="cl-typing-dots" aria-hidden="true">
            <span className="cl-typing-dot" />
            <span className="cl-typing-dot" />
            <span className="cl-typing-dot" />
          </span>
        </div>
      )}

      <form className="chat-input-form" onSubmit={(e) => void handleSubmit(e)}>
        <input
          type="text"
          className="input-field"
          placeholder={
            activeChannel === 'TEAM' && myTeam
              ? `Message ${myTeam.name} only...`
              : 'Say something...'
          }
          value={text}
          maxLength={CHAT_MAX_LENGTH}
          onChange={(e) => handleTextChange(e.target.value)}
          style={{
            padding: '8px 10px',
            fontSize: '0.82rem',
            borderColor: activeChannel === 'TEAM' && myTeam ? myTeam.color : undefined,
          }}
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={sending || text.trim().length === 0}
          aria-label={activeChannel === 'TEAM' ? 'Send team chat message' : 'Send chat message'}
          style={
            activeChannel === 'TEAM' && myTeam
              ? { background: myTeam.color, borderColor: myTeam.color }
              : undefined
          }
        >
          <SendIcon size={14} />
        </button>
      </form>
    </div>
  );
}
