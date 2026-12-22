import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useData } from '../app/data';
import { basketWords } from '../app/words';
import { changeSettings, newId } from '../storage/db';
import type { Settings } from '../storage/types';
import { BasketSize } from '../ui/BasketSize';
import { Banner, Choice, Page } from '../ui/bits';

// A new basket is a new starting point for the grinder (02, "Any basket change
// is a re-anchor event"). Correcting the size of the same one is not.
export function Basket() {
  const { settings, shots } = useData();
  const navigate = useNavigate();
  const [kind, setKind] = useState<'same' | 'new' | null>(shots.length === 0 ? 'same' : null);
  const { basket_rated_g: stamped, max_dose_passing_coin_test_g: tested } = settings;

  async function save(size: Partial<Settings>) {
    const fresh = kind === 'new' ? { basket_id: newId(), basket_rated_g: null, max_dose_passing_coin_test_g: null } : {};
    await changeSettings({ ...fresh, ...size });
    navigate('/settings');
  }
  return (
    <Page title="Basket" back="/settings">
      <section className="card">
        <p>Now: {basketWords(settings)}.</p>
        {stamped !== null && tested !== null && (
          <div className="buttons">
            <button type="button" className="link" onClick={() => void changeSettings({ max_dose_passing_coin_test_g: null })}>Forget the coin test</button>
            <button type="button" className="link" onClick={() => void changeSettings({ basket_rated_g: null })}>Forget the stamped size</button>
          </div>
        )}
        {shots.length > 0 && <Choice label="Which basket is this about?" options={[{ value: 'same', label: 'The one I have' }, { value: 'new', label: 'A new basket' }]} value={kind} onChange={setKind} />}
        {kind === 'new' && <Banner tone="warn">Shots run at a different speed in another basket, so the app starts learning your grinder again. Your shots stay in History.</Banner>}
        {kind && <BasketSize key={kind} stamped={kind === 'new' ? null : stamped} puckScreen={settings.puck_screen} onSave={(size) => void save(size)} />}
      </section>
    </Page>
  );
}
