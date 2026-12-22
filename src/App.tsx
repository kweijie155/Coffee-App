import { recommend } from './engine';

// Milestone 1 placeholder: proves the engine runs in the browser. The real
// screens arrive in milestones 2-4 (SPEC.md section 10).
//
// The sample matches the eth_washed_light golden case. Keep the description in
// the page text below in step with it. Real screens should call recommend()
// inside a component, not once when the file loads, so the bag's age stays
// current.
const sample = recommend(
  {
    roast_class: 'light',
    roast_confidence: 0.9,
    process: 'washed',
    altitude_min: 1950,
    altitude_max: 2200,
    days_off_roast: 13,
    days_room: 13,
    storage_temp_c: 30,
  },
  { filter_recipe_id: 'hoffmann_switch', basket_rated_g: 18 },
  new Date(),
);

export function App() {
  const e = sample.espresso;
  const f = sample.filter;
  return (
    <main>
      <h1>Coffee</h1>
      <p>Engine check, sample bag: Ethiopia, washed, light roast, 13 days off roast.</p>
      <h2>Espresso</h2>
      <p>
        Grind {e.grind_setting}, {e.dose_g} g in, {e.yield_g} g out ({e.yield_range_g[0]}-{e.yield_range_g[1]} g),{' '}
        {e.time_window_s[0]}-{e.time_window_s[1]} s, preset {e.tca_preset}, {e.flush_level} flush.
      </p>
      {e.uncalibrated && (
        <p className="note">
          Uncalibrated: no espresso grinder setting saved yet, so treat the grind as a starting point.
        </p>
      )}
      <h2>Filter (Hario Switch)</h2>
      <p>
        Grind {f.grind_setting}, {f.dose_g} g coffee, {f.water_g} g water at {f.water_temp_c} °C.
      </p>
      {f.uncalibrated && (
        <p className="note">
          Uncalibrated: no filter grinder setting saved yet, so treat the grind as a starting point.
        </p>
      )}
    </main>
  );
}
