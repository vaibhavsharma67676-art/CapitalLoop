import { useEffect, useRef, useState } from 'react';
import { VolumeIcon } from '../assets/icons';
import { soundService, type AudioStateSnapshot } from '../services/soundService';

interface AudioControlPopoverProps {
  compact?: boolean;
}

export function AudioControlPopover({ compact = false }: AudioControlPopoverProps) {
  const [open, setOpen] = useState(false);
  const [audio, setAudio] = useState<AudioStateSnapshot>(() => soundService.getState());
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return soundService.subscribe((next) => {
      setAudio(next);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const sfxPercent = Math.round((audio.muted ? 0 : audio.sfxVolume) * 100);
  const musicPercent = Math.round(
    (audio.muted || !audio.musicEnabled ? 0 : audio.musicVolume) * 100,
  );
  const isAllSilent =
    audio.muted || (audio.sfxVolume <= 0.005 && (!audio.musicEnabled || audio.musicVolume <= 0.005));

  return (
    <div className="audio-control-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`icon-btn ${compact ? 'mobile-hud-icon-btn' : ''}`}
        title={
          audio.muted
            ? 'Audio Muted — Click for Music & SFX Controls'
            : `SFX ${sfxPercent}% • Music ${musicPercent}%`
        }
        aria-label="Sound Effects and Music Volume Controls"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <VolumeIcon muted={isAllSilent} size={compact ? 13 : 15} />
      </button>

      {open && (
        <div className="panel-card audio-popover" role="dialog" aria-label="Audio settings">
          {/* Sound Effects Channel */}
          <div className="audio-channel-block">
            <div className="audio-popover-row">
              <span className="setting-label">Sound Effects (SFX)</span>
              <span className="badge-pill">{audio.muted ? 'Muted' : `${sfxPercent}%`}</span>
            </div>
            <input
              type="range"
              className="trade-range-slider"
              min={0}
              max={100}
              step={5}
              value={sfxPercent}
              aria-label="Sound effects volume"
              onChange={(e) => {
                soundService.setSfxVolume(Number(e.target.value) / 100);
              }}
            />
          </div>

          {/* Ambient Music Channel */}
          <div className="audio-channel-block">
            <div className="audio-popover-row">
              <span className="setting-label">Ambient Music</span>
              <button
                type="button"
                className={`btn btn-xs ${audio.musicEnabled && !audio.muted ? 'btn-success' : 'btn-secondary'}`}
                onClick={() => soundService.toggleMusic()}
              >
                {audio.musicEnabled && !audio.muted ? `On (${musicPercent}%)` : 'Off'}
              </button>
            </div>
            <input
              type="range"
              className="trade-range-slider"
              min={0}
              max={100}
              step={5}
              value={musicPercent}
              aria-label="Background music volume"
              onChange={(e) => {
                soundService.setMusicVolume(Number(e.target.value) / 100);
              }}
            />
          </div>

          <div className="audio-popover-actions">
            <button
              type="button"
              className={`btn btn-xs ${audio.muted ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1 }}
              onClick={() => soundService.toggleMute()}
            >
              {audio.muted ? 'Unmute All' : 'Mute All'}
            </button>
            <button
              type="button"
              className="btn btn-xs btn-secondary"
              disabled={audio.muted || audio.sfxVolume <= 0.005}
              onClick={() => soundService.play('buy')}
            >
              Test SFX
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
