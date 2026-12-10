import {
  CHAT_MAX_LENGTH,
  type ChatChannel,
  type ChatMessage,
} from '@capitalloop/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { SendIcon } from '../assets/icons';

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
}

export function ChatPanel({
  messages,
  onSend,
  isTeamMode = false,
  myTeam = null,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [channel, setChannel] = useState<ChatChannel>('ALL');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const canUseTeamChat = Boolean(isTeamMode && myTeam);
  const activeChannel: ChatChannel = canUseTeamChat ? channel : 'ALL';

  useEffect(() => {
    if (!canUseTeamChat && channel !== 'ALL') {
      setChannel('ALL');
    }
  }, [canUseTeamChat, channel]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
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

  return (
    <div className="panel-card chat-panel">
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
          onChange={(e) => setText(e.target.value)}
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
