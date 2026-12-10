import type { ColorGroup } from '@capitalloop/shared';
import type { ThemeConfig, ThemeMode } from '../types/theme';

interface ThemeCustomizerProps {
  theme: ThemeConfig;
  onSetMode: (mode: ThemeMode) => void;
  onUpdateField: (
    field: 'mainBg' | 'surfaceBg' | 'boardBg' | 'accentColor' | 'buttonColor',
    value: string,
  ) => void;
  onUpdateGroupColor: (group: ColorGroup, value: string) => void;
  onReset: () => void;
}

const GROUP_LABELS: { key: ColorGroup; label: string }[] = [
  { key: 'brown', label: 'Tier 1 (Brazil / Retail / Vineyards)' },
  { key: 'lightBlue', label: 'Tier 2 (Italy / Industry / Shopping)' },
  { key: 'pink', label: 'Tier 3 (Germany / Telecom / Alpine)' },
  { key: 'orange', label: 'Tier 4 (India / Media / Stadiums)' },
  { key: 'red', label: 'Tier 5 (Japan / Auto / Hotels)' },
  { key: 'yellow', label: 'Tier 6 (France / Energy / Cruises)' },
  { key: 'green', label: 'Tier 7 (UK / Finance / Resorts)' },
  { key: 'darkBlue', label: 'Tier 8 (USA / Big Tech / Islands)' },
];

export function ThemeCustomizer({
  theme,
  onSetMode,
  onUpdateField,
  onUpdateGroupColor,
  onReset,
}: ThemeCustomizerProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="theme-preset-grid">
        <button
          type="button"
          className={`theme-preset-card ${theme.mode === 'dark' ? 'selected' : ''}`}
          onClick={() => onSetMode('dark')}
        >
          <span className="theme-swatch-preview theme-swatch-dark" aria-hidden="true">
            <span />
            <span />
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Navy &amp; Cream</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Deep navy glass, warm cream ink &amp; coral CTA
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`theme-preset-card ${theme.mode === 'light' ? 'selected' : ''}`}
          onClick={() => onSetMode('light')}
        >
          <span className="theme-swatch-preview theme-swatch-light" aria-hidden="true">
            <span />
            <span />
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Cream &amp; Navy</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Warm cream daylight canvas &amp; crisp navy ink
            </div>
          </div>
        </button>
      </div>

      <div>
        <div className="setting-label" style={{ marginBottom: 8 }}>
          Interface &amp; Board Colors
        </div>
        <div className="settings-grid">
          <ColorPickerRow
            label="Main Background"
            value={theme.mainBg}
            onChange={(v) => onUpdateField('mainBg', v)}
          />
          <ColorPickerRow
            label="Panel Surface"
            value={theme.surfaceBg}
            onChange={(v) => onUpdateField('surfaceBg', v)}
          />
          <ColorPickerRow
            label="Board Background"
            value={theme.boardBg}
            onChange={(v) => onUpdateField('boardBg', v)}
          />
          <ColorPickerRow
            label="Accent Color"
            value={theme.accentColor}
            onChange={(v) => onUpdateField('accentColor', v)}
          />
          <ColorPickerRow
            label="Primary Buttons"
            value={theme.buttonColor}
            onChange={(v) => onUpdateField('buttonColor', v)}
          />
        </div>
      </div>

      <div>
        <div className="setting-label" style={{ marginBottom: 8 }}>
          Property Set Accent Colors (Deed &amp; Trade Badges)
        </div>
        <div className="settings-grid">
          {GROUP_LABELS.map((group) => (
            <ColorPickerRow
              key={group.key}
              label={group.label}
              value={theme.groupColors[group.key]}
              onChange={(v) => onUpdateGroupColor(group.key, v)}
            />
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onReset}>
          Reset to Default Preset
        </button>
      </div>
    </div>
  );
}

function ColorPickerRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <label className="setting-item setting-item-toggle" style={{ cursor: 'pointer' }}>
      <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: 34,
          height: 26,
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          padding: 0,
          flexShrink: 0,
        }}
      />
    </label>
  );
}
