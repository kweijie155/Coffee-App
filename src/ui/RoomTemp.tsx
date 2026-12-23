import { useState } from 'react';
import { defaultRules } from '../engine';
import { changeSettings } from '../storage/db';
import { Choice } from './bits';
import { SavedNumber } from './SavedNumber';

const { storage } = defaultRules.gear;
const PRESETS = [storage.default_if_unknown, storage.aircon_default];
const [min, max] = storage.valid_range_c;

// Where the beans live. Saved as soon as K picks or types something.
export function RoomTemp({ value }: { value: number }) {
  const save = (storage_temp_c: number) => void changeSettings({ storage_temp_c });
  const [typing, setTyping] = useState(!PRESETS.includes(value));
  return (
    <>
      <Choice
        label="Room"
        hideLabel
        options={[{ value: 'none', label: `No air-con (${PRESETS[0]}\u00a0°C)` }, { value: 'aircon', label: `Air-con (${PRESETS[1]}\u00a0°C)` }, { value: 'other', label: 'Other' }]}
        value={typing ? 'other' : value === PRESETS[0] ? 'none' : 'aircon'}
        onChange={(v) => { setTyping(v === 'other'); if (v !== 'other') save(v === 'none' ? PRESETS[0] : PRESETS[1]); }}
      />
      {typing && <SavedNumber key={value} label="Temperature where the beans are" unit="°C" saved={value} valid={(n) => n >= min && n <= max} problem={`Enter a temperature from ${min} to ${max} °C.`} onSave={(n) => { if (n !== null) save(n); }} />}
      <p className="hint">Warm rooms age beans faster, and the espresso grind follows their age.</p>
    </>
  );
}
