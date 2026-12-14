import {
  SETTINGS_BOUNDS,
  type GameSettings,
  type PartialGameSettings,
} from '@capitalloop/shared';
import { useEffect, useRef, useState } from 'react';
import { BoardSelectorCards } from './BoardSelectorCards';

interface SettingsPanelProps {
  settings: GameSettings;
  editable: boolean;
  currentPlayerCount: number;
  compactBoards?: boolean;
  onChange?: (patch: PartialGameSettings) => void;
}

export function SettingsPanel({
  settings,
  editable,
  currentPlayerCount,
  compactBoards = false,
  onChange,
}: SettingsPanelProps) {
  const update = (patch: PartialGameSettings) => {
    if (editable && onChange) {
      onChange(patch);
    }
  };

  return (
    <div className="settings-panel-stack">
      {/* Group 1: Board Selection */}
      <div className="settings-group">
        <div className="settings-group-title">Game Board Edition</div>
        <BoardSelectorCards
          selectedMapId={settings.mapId}
          disabled={!editable}
          compact={compactBoards}
          onSelect={(mapId) => update({ mapId })}
        />
      </div>

      {/* Group 2: Economy & Match Pace */}
      <div className="settings-group">
        <div className="settings-group-title">Economy &amp; Match Setup</div>
        <div className="settings-grid">
          <SliderNumberSetting
            id="set-starting-cash"
            label="Starting Cash"
            value={settings.startingCash}
            min={SETTINGS_BOUNDS.startingCash.min}
            max={SETTINGS_BOUNDS.startingCash.max}
            step={SETTINGS_BOUNDS.startingCash.step}
            disabled={!editable}
            prefix="$"
            onCommit={(startingCash) => update({ startingCash })}
          />

          <SliderNumberSetting
            id="set-start-bonus"
            label="Pass-Start Bonus"
            value={settings.passStartBonus}
            min={SETTINGS_BOUNDS.passStartBonus.min}
            max={SETTINGS_BOUNDS.passStartBonus.max}
            step={SETTINGS_BOUNDS.passStartBonus.step}
            disabled={!editable}
            prefix="$"
            onCommit={(passStartBonus) => update({ passStartBonus })}
          />

          <SliderNumberSetting
            id="set-vacation-reward"
            label="Vacation Cash Reward"
            value={settings.vacationBaseReward ?? 200}
            min={SETTINGS_BOUNDS.vacationBaseReward.min}
            max={SETTINGS_BOUNDS.vacationBaseReward.max}
            step={SETTINGS_BOUNDS.vacationBaseReward.step}
            disabled={!editable}
            prefix="$"
            onCommit={(vacationBaseReward) => update({ vacationBaseReward })}
          />

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-max-players">
              Max Players ({settings.maxPlayers})
            </label>
            <select
              id="set-max-players"
              className="select-field"
              disabled={!editable}
              value={settings.maxPlayers}
              onChange={(e) => update({ maxPlayers: Number(e.target.value) })}
            >
              {Array.from(
                { length: SETTINGS_BOUNDS.maxPlayers.max - SETTINGS_BOUNDS.maxPlayers.min + 1 },
                (_, i) => SETTINGS_BOUNDS.maxPlayers.min + i,
              ).map((n) => (
                <option key={n} value={n} disabled={n < currentPlayerCount}>
                  {n} Players
                </option>
              ))}
            </select>
          </div>

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-timer">
              Turn Timer
            </label>
            <select
              id="set-timer"
              className="select-field"
              disabled={!editable}
              value={settings.turnTimerSeconds}
              onChange={(e) => update({ turnTimerSeconds: Number(e.target.value) })}
            >
              {SETTINGS_BOUNDS.turnTimerOptions.map((sec) => (
                <option key={sec} value={sec}>
                  {sec === 0 ? 'Unlimited (Off)' : `${sec} seconds`}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-speed">
              Game Speed
            </label>
            <select
              id="set-speed"
              className="select-field"
              disabled={!editable}
              value={settings.gameSpeed}
              onChange={(e) => update({ gameSpeed: e.target.value as GameSettings['gameSpeed'] })}
            >
              <option value="NORMAL">Normal</option>
              <option value="FAST">Fast (Shorter timers)</option>
            </select>
          </div>

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-game-mode">
              Game Mode
            </label>
            <select
              id="set-game-mode"
              className="select-field"
              disabled={!editable}
              value={settings.gameMode ?? 'INDIVIDUAL'}
              onChange={(e) => update({ gameMode: e.target.value as 'INDIVIDUAL' | 'TEAM' })}
            >
              <option value="INDIVIDUAL">Individual (Classic)</option>
              <option value="TEAM">Team Mode</option>
            </select>
          </div>

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-auto-remove">
              Auto-Remove Idle Players
            </label>
            <select
              id="set-auto-remove"
              className="select-field"
              disabled={!editable}
              value={String(settings.autoRemoveMissedTurns ?? 2)}
              onChange={(e) => update({ autoRemoveMissedTurns: Number(e.target.value) })}
            >
              {(SETTINGS_BOUNDS.autoRemoveMissedTurnsOptions as readonly number[]).map((opt) => (
                <option key={opt} value={String(opt)}>
                  {opt === 0 ? 'Off' : `After ${opt} missed turns`}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-tax">
              Income Tax Mode
            </label>
            <select
              id="set-tax"
              className="select-field"
              disabled={!editable}
              value={settings.incomeTaxMode}
              onChange={(e) =>
                update({ incomeTaxMode: e.target.value as GameSettings['incomeTaxMode'] })
              }
            >
              <option value="CHOICE_FLAT_OR_PERCENT">Choice ($200 or 10%)</option>
              <option value="FLAT_200">Flat $200</option>
              <option value="PERCENT_10">10% of Net Worth</option>
            </select>
          </div>

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-mortgage-interest">
              Unmortgage Interest
            </label>
            <select
              id="set-mortgage-interest"
              className="select-field"
              disabled={!editable}
              value={settings.mortgageInterestPercent}
              onChange={(e) => update({ mortgageInterestPercent: Number(e.target.value) })}
            >
              {SETTINGS_BOUNDS.mortgageInterestOptions.map((pct) => (
                <option key={pct} value={pct}>
                  {pct}% Interest
                </option>
              ))}
            </select>
          </div>

          <div className="setting-item">
            <label className="setting-label" htmlFor="set-bankruptcy">
              Bankruptcy Transfer
            </label>
            <select
              id="set-bankruptcy"
              className="select-field"
              disabled={!editable}
              value={settings.bankruptcyTransferMode}
              onChange={(e) =>
                update({
                  bankruptcyTransferMode: e.target.value as GameSettings['bankruptcyTransferMode'],
                })
              }
            >
              <option value="CREDITOR">Transfer to Creditor</option>
              <option value="BANK">Return to Bank</option>
            </select>
          </div>
        </div>
      </div>

      {/* Group 3: House Rules & Gameplay Toggles */}
      <div className="settings-group">
        <div className="settings-group-title">House Rules &amp; Mechanics</div>
        <div className="settings-grid">
          <ToggleSetting
            label="Vacation Cash Pot"
            hint="Taxes & fines grow the Vacation reward"
            checked={settings.vacationPotEnabled}
            disabled={!editable}
            onToggle={(val) => update({ vacationPotEnabled: val })}
          />

          <ToggleSetting
            label="Auction Declined Properties"
            hint="Start open auction when skipped"
            checked={settings.auctionDeclinedProperties}
            disabled={!editable}
            onToggle={(val) => update({ auctionDeclinedProperties: val })}
          />

          <ToggleSetting
            label="2x Rent for Full Set"
            hint="Double rent on unimproved full sets"
            checked={settings.doubleRentOnColorSet}
            disabled={!editable}
            onToggle={(val) => update({ doubleRentOnColorSet: val })}
          />

          <ToggleSetting
            label="Classic Even-Building Rule"
            hint="Off = build freely on full sets; On = build evenly across the set"
            checked={settings.evenBuilding}
            disabled={!editable}
            onToggle={(val) => update({ evenBuilding: val })}
          />

          <ToggleSetting
            label="Limited Bank Supply"
            hint="Classic 32 houses / 12 hotels cap"
            checked={settings.limitedSupply}
            disabled={!editable}
            onToggle={(val) => update({ limitedSupply: val })}
          />

          <ToggleSetting
            label="Allow Trading"
            hint="Enable player-to-player deals"
            checked={settings.tradingEnabled}
            disabled={!editable}
            onToggle={(val) => update({ tradingEnabled: val })}
          />

          <ToggleSetting
            label="Allow Mortgages"
            hint="Mortgage unimproved properties"
            checked={settings.mortgageEnabled}
            disabled={!editable}
            onToggle={(val) => update({ mortgageEnabled: val })}
          />

          <ToggleSetting
            label="Bank Loans & Credit System"
            hint="Collateral & Express loans, credit ratings, hostile buyouts & foreclosure auctions"
            checked={Boolean(settings.bankLoansEnabled)}
            disabled={!editable}
            onToggle={(val) => update({ bankLoansEnabled: val })}
          />

          <ToggleSetting
            label="Doubles Extra Turn"
            hint="Roll again on doubles"
            checked={settings.doublesExtraTurn}
            disabled={!editable}
            onToggle={(val) => update({ doublesExtraTurn: val })}
          />

          <ToggleSetting
            label="3 Doubles to Prison"
            hint="3rd consecutive double jails player"
            checked={settings.threeDoublesToJail}
            disabled={!editable}
            onToggle={(val) => update({ threeDoublesToJail: val })}
          />

          <ToggleSetting
            label="2x Bonus Exact Start"
            hint="Double bonus when landing on Start"
            checked={settings.doubleGoOnExactLand}
            disabled={!editable}
            onToggle={(val) => update({ doubleGoOnExactLand: val })}
          />

          <ToggleSetting
            label="Collect Rent in Prison"
            hint="Allow rent income while jailed"
            checked={settings.collectRentInJail}
            disabled={!editable}
            onToggle={(val) => update({ collectRentInJail: val })}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Synchronized Range Slider + Manual Numeric Input with debounced network commit.
 */
function SliderNumberSetting({
  id,
  label,
  value,
  min,
  max,
  step,
  disabled,
  prefix = '$',
  onCommit,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  prefix?: string;
  onCommit: (nextValue: number) => void;
}) {
  const [localNum, setLocalNum] = useState<number>(value);
  const [inputText, setInputText] = useState<string>(String(value));
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalNum(value);
    setInputText(String(value));
  }, [value]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const scheduleCommit = (next: number) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      if (next !== value) {
        onCommit(next);
      }
    }, 180);
  };

  const clampValue = (raw: number): number => {
    if (!Number.isFinite(raw)) return value;
    return Math.max(min, Math.min(max, Math.round(raw)));
  };

  const handleSliderChange = (next: number) => {
    const clamped = clampValue(next);
    setLocalNum(clamped);
    setInputText(String(clamped));
    scheduleCommit(clamped);
  };

  const handleTextChange = (rawStr: string) => {
    const cleaned = rawStr.replace(/[^\d]/g, '');
    setInputText(cleaned);
    if (cleaned === '') return;

    const parsed = Number.parseInt(cleaned, 10);
    if (!Number.isNaN(parsed)) {
      const clampedForSlider = Math.max(min, Math.min(max, parsed));
      setLocalNum(clampedForSlider);
      if (parsed >= min && parsed <= max) {
        scheduleCommit(parsed);
      }
    }
  };

  const commitManualInput = () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (inputText.trim() === '') {
      setLocalNum(value);
      setInputText(String(value));
      return;
    }
    const parsed = Number.parseInt(inputText, 10);
    const finalVal = clampValue(parsed);
    setLocalNum(finalVal);
    setInputText(String(finalVal));
    if (finalVal !== value) {
      onCommit(finalVal);
    }
  };

  return (
    <div className="setting-item setting-item-slider">
      <div className="setting-slider-header">
        <label className="setting-label" htmlFor={`${id}-num`}>
          {label}
        </label>
        <span className="setting-range-bounds">
          {prefix}
          {min.toLocaleString()}–{prefix}
          {max.toLocaleString()}
        </span>
      </div>

      <div className="slider-number-row">
        <input
          id={id}
          type="range"
          className="trade-range-slider"
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          value={localNum}
          aria-label={`${label} slider`}
          onChange={(e) => handleSliderChange(Number(e.target.value))}
        />
        <div className="numeric-input-box">
          <span className="numeric-input-prefix" aria-hidden="true">
            {prefix}
          </span>
          <input
            id={`${id}-num`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            className="input-field numeric-manual-input"
            disabled={disabled}
            value={inputText}
            aria-label={`${label} exact amount`}
            onChange={(e) => handleTextChange(e.target.value)}
            onBlur={commitManualInput}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}

function ToggleSetting({
  label,
  hint,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (val: boolean) => void;
}) {
  return (
    <label
      className={`setting-item setting-item-toggle ${disabled ? 'is-disabled' : ''}`}
      style={{ cursor: disabled ? 'default' : 'pointer' }}
    >
      <div style={{ minWidth: 0, paddingRight: 8 }}>
        <div className="setting-label">{label}</div>
        <div className="setting-hint">{hint}</div>
      </div>
      <span className={`setting-switch ${checked ? 'checked' : ''}`}>
        <input
          type="checkbox"
          className="setting-switch-input"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span className="setting-switch-track" aria-hidden="true">
          <span className="setting-switch-thumb" />
        </span>
      </span>
    </label>
  );
}
