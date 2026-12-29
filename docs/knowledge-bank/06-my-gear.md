# 06. K's gear

## Rocket Appartamento TCA

### Hardware

| Spec | Value | Source |
|---|---|---|
| Type | Heat exchanger (brew and steam at once) | Seattle Coffee Gear |
| Boiler | 1.8 L copper | Seattle Coffee Gear, Homegrounds |
| Group | E61, lever activated, Rocket "dual pre-infusion" (static chamber plus mechanical piston) | Clive, Whole Latte Love |
| Pump | Vibratory, tank-fed. It strikes once in every cycle of the mains, 50 times a second in Singapore, which the shot timer can hear | Clive, Kaffeemacher |
| Brew pressure | 9 bar recommended; adjustable internally, no external OPV | Clive, Whole Latte Love |
| Portafilter | 58 mm; single and double baskets, blind basket, tamper included | Seattle Coffee Gear, Barista Magazine |
| Shot timer, brew pressure gauge | None | Seattle Coffee Gear, Homegrounds |
| Temperature control | "TCA": 4 boiler-pressure presets, 0.9-1.2 bar official, set via LED, no screen | Barista Magazine, Seattle Coffee Gear |
| Variant | Sold with an optional flow-control paddle | Whole Latte Love |

### The four TCA presets

Whole Latte Love measured the boiler at about 1.0 bar on the lowest setting up to about 1.35 bar at the top, not quite the official 0.9-1.2. The temperatures below are WLL's chart values per setting; their method isn't stated. `[sourced]`

| Preset | Boiler pressure | Brew temp (WLL chart) | Suggested use |
|---|---|---|---|
| 1 | ~1.0 bar | ~196 °F (91.0 °C) | Dark roasts |
| 2 | ~1.1 bar | ~200 °F (93.3 °C) | Medium roasts; reviewer's default |
| 3 | ~1.2 bar | ~202 °F (94.4 °C) | Light roasts |
| 4 | highest | ~208 °F avg (97.8 °C) | Too hot for brewing per WLL; boosts steam |

- Kaffeemacher's lab test is less flattering: their unit needed about 42 minutes and was still below target, all presets ran below target, and they suspect the presets were tuned to temperatures reached after more than an hour of running. They rate temperature stability as the machine's main weakness. `[sourced]`
- Changing preset: raise the E61 lever fully before switching on to enter programming mode; the LED shows the setting by colour and flash pattern. `[sourced: WLL, Seattle Coffee Gear]` So the preset can only change when the machine is switched on, not between two shots, and the app says so when it asks for another preset. Confirm the exact steps against the manual before putting them in the app.
- Preset 4 for brewing only when a very light roast stays sour at preset 3 on the hot flush level after a 40+ minute warm-up, and then with the cool level. `[heuristic]`

### Temperature routine (heat exchanger)

The water in the heat exchanger overheats while the machine idles. The preset picks the temperature range; the flush picks the point within it.

1. After 10+ minutes idle, or after steaming: flush with the empty portafilter until the hissing and sputtering stop and the stream runs steady. `[sourced: home-barista.com HX guide, WLL]`
2. For a cooler shot, keep flushing past that point. WLL estimates about 1 °F (roughly 0.5 °C) per extra second. `[sourced: WLL]`
3. Wait 30-45 s before lever up, and keep the wait the same every shot. Grind and prep during the wait. `[sourced: WLL, home-barista.com]`
4. If a shot was pulled in the last 5-10 minutes, the flush is much shorter (home-barista suggests about a quarter). `[sourced]`

The app offers three flush levels per preset `[heuristic]`:

| Level | Extra flush after the stream steadies | Rough effect |
|---|---|---|
| Hot | 0 s | Preset nominal +1.5 °C |
| Standard | 3 s | Preset nominal |
| Cool | 6 s | Preset nominal -1.5 °C |

Presets 1-3 times three levels give 9 brewing states (12 with preset 4). They overlap: by the numbers above, preset 2 on the cool level is a little cooler than preset 1 on the hot level. So one step hotter or cooler changes the flush level first. When that runs out it takes the next preset, at the level closest to one flush level (1.5 °C) away. The engine moves one step at a time and shows no decimal degrees unless a group thermometer is fitted. `[heuristic]`

Caveats:

- These flush numbers come from HX machines run at higher boiler pressure. The TCA ran at about 1.0-1.35 bar in WLL's test, so expect less flashing on presets 1-2. Magnitudes are unverified on this machine. `[heuristic]`
- Allow 20-30 minutes warm-up (WLL, SCG); Kaffeemacher's data suggests longer. Warn under 30 minutes and weight the first shot of a session at 0.5 in learning. `[sourced + heuristic]`
- After milk drinks, use step 1. Better: pull the shot first and steam second; an HX can do both at once. `[consensus]`
- Group thermometer: an E61 thermometer at the top of the group gives a number to log. Its offset from the real brew temperature differs by machine, so the app learns the user's preferred reading by taste rather than applying a fixed offset. `[consensus]`

App fields: `warmup_minutes`, `idle_minutes_before_shot`, `flush_level`, `wait_after_flush_s`, `milk_drinks_before_shot`, optional `group_temp_c`.

### The lever and pre-infusion

- On an E61, mid-lever opens the brew valve and full lever-up starts the pump. On a plumbed machine mid-lever gives line-pressure pre-infusion; on a tank-fed vibe-pump machine like the TCA, users report a dribble at most. Clive says true E61 pre-infusion needs a plumbed machine. `[sourced: home-barista.com, Clive]`
- The passive pre-infusion chamber fills in the first seconds at lower pressure. It is part of the 7-8 s to first drip that the timing convention already includes. `[sourced]`
- App: don't offer mid-lever technique as a variable. Store `preinfusion_mode: "stock"`. `[heuristic]`

### If a flow-control paddle is fitted

- A paddle (needle valve on the E61) sets water flow into the group. `[sourced: WLL]`
- WLL's starting profiles for flow-control E61s: light roasts get 5-8 s of slow pre-infusion at 2-3 g/s, then 5-7 g/s for 5-8 s; medium roasts get about 5 s at 5-6 g/s, then about 30% more, tapering at the end. `[sourced: WLL flow control article]`
- Without a brew gauge, use a simple profile: low flow until first drops, then fully open. `[heuristic]`
- A slow pre-infusion usually lets the user grind finer before the shot chokes, so a paddle is a new anchor (`flow_control: "paddle"`) with its own sensitivity fit. `[heuristic]`

### Baskets

Rocket doesn't publish the stock basket sizes. One buyer says the Appartamento's tapered stock double is smaller than Rocket's separately sold 18 g basket. Onboarding: ask for the stamped size, or run the coin test at 16, 17 and 18 g and store the largest that passes (procedure in `02`). `[sourced anecdote + heuristic]` Suggested setup: an 18 g precision basket for daily and milk drinks; optionally a 20 g basket at 19-20 g for light roasts. `[heuristic]`

### Maintenance

See `12-maintenance.md`, and `data/maintenance.json` for the numbers. Short version: water backflush after each session, detergent backflush after 28 days of use by default, no descaling (Rocket advises against it), no distilled or RO water.

## Timemore Sculptor 064S

### Hardware

| Spec | Value | Source |
|---|---|---|
| Burrs | 64 mm flat (Timemore 064S) | Complete Home Barista |
| Burr upgrades | SSP and Lebrew at 63.9-64.0 mm fit; SSP MP Red Speed at 64.2 mm did not; pre-2020 SSPs probably won't. Access is 6 screws | Coffee Chronicler |
| Adjustment | Stepless | Timemore via Complete Home Barista |
| Dial | 16 numbers, 10 subdivisions between numbers; marked espresso zone 1-4 | Coffee Chronicler |
| Motor | Brushless, 800-1200 RPM | Coffee Chronicler |
| Retention | Usually ±0.1-0.2 g; more when beans stick or popcorn; rotary knocker | Coffee Chronicler |
| Weight | 4.1 kg | Complete Home Barista |

Settings for the Sculptor 064 (non-S, turbo burrs, filter only) don't transfer to the 064S. `[sourced]`

### Dial-to-burr-gap model

- Honest Coffee Guide lists the 064S range as 235-1035 µm: 800 µm over 16 numbers, about 50 µm per number or 5 µm per subdivision. `[sourced range, derived ratio]`
- This matches a secondhand report that Timemore told a customer the 064S moves 5 µm per small line. Another owner says each side groove is 3 µm. `[sourced, low confidence]`
- Use 5 µm per subdivision as a relative scale only. Zero points differ between units.

App unit: 1 step = 0.1 dial number = one subdivision ≈ 5 µm.

### Published starting points

| Use | Dial | RPM | Source |
|---|---|---|---|
| Espresso | 1-2, start ~1.5 | Higher in that review | Coffee Chronicler via Complete Home Barista `[sourced]` |
| Espresso (owner report) | Between 2 and 3 | | home-barista.com `[sourced]` |
| Espresso range (chart) | 0-2.9 | | Honest Coffee Guide |
| Pour-over | 8-10 | 800-900 | Coffee Chronicler `[sourced]` |
| V60 range (chart) | 3.3-9.3 | | Honest Coffee Guide |
| French press (chart) | 9.1-16 | | Honest Coffee Guide |
| Cold brew (chart) | 11.3-16 | | Honest Coffee Guide |

The chart ranges come from micron charts, not dial-in tests. Use them as bounds.

Default anchors before the user calibrates `[heuristic]`:

- Espresso anchor (medium roast, washed, 18 g, 1:2, ~28 s): 1.8
- Pour-over anchor (medium roast, Hoffmann 1-cup V60, Hario paper): 9.0 at 850 RPM
- Brewer offsets from the filter anchor: Ultimate V60 +2 steps, Switch +5, batch brewer +10, 4:6 +20, iced V60 -5. Cold brew: dial 14-16 directly.

### RPM, feeding, static

- RPM: Coffee Chronicler used faster speeds for espresso and slower for filter, but a 2025 update says lower RPM can also help espresso. No sourced espresso default exists. Log RPM and offer a one-bag test at 900 vs 1200 RPM. `[sourced uncertainty; heuristic test]`
- Feeding: one owner found dumping the whole dose choked a shot at a setting that worked with slow feeding; another found slow feeding needed a much finer setting but tasted better. An owner reports Timemore advises starting the motor before adding beans. Store `feed_method` with every shot; anchors are per feed method. `[sourced: home-barista.com, beesbuzz.biz]`
- Popcorning can throw beans back up; don't run with the lid half open. RDT helps static. `[sourced: Coffee Chronicler, home-barista.com]`
- If output is more than 0.3 g short of input on 3 shots in a row, prompt a check for stuck beans. `[heuristic]`

### Break-in and burr changes

- Seasoning: Rao uses about 6 kg; Complete Home Barista gives 1-5 lb (450-2,250 g) as typical, with settings drifting finer as burrs break in. Track `kg_through_burrs` from logged doses; below 3 kg, prompt an anchor check every 500 g and treat the sensitivity fit as noisy. `[sourced ranges; heuristic rule]`
- Lower-fines burrs need a much finer setting for the same puck resistance, because the finest particles drive resistance more than the median does (Gagné via Barista Hustle). Any burr swap is a full re-anchor. `[sourced]`
- Alignment: no 064S-specific alignment data was found. Suspect it only when shots channel at fine settings despite good prep and a passing coin test. `[heuristic]`

### Calibration flow for the app

The magnetic dial indicator pops off to reset the zero point. Reset after cleaning or reassembly, or when numbers drift far from published ones. `[sourced]`

1. Anchor shot (preferred). The user dials in whatever coffee is open to a balanced shot. The app stores the dial value and the full `anchor_context` (roast class, process, altitude band, decaf, species, bean state, effective age, feed method, RPM, basket, dose, preset, flush level). Later recommendations are computed relative to that context, so the user doesn't need a medium washed coffee to calibrate (see `07`). `[heuristic]`
2. Burr-touch check (optional, careful). With the grinder running and empty, move finer slowly until the first faint chirp, then back off at once. Store `chirp_point`; never recommend finer than `chirp_point + 0.3`. Owners worry about pushing flat burrs too close, so this stays optional. `[heuristic; concern sourced]`
3. Re-anchor after burr cleaning, burr swap, zero reset, basket change, or a new paddle.
4. The sensitivity model (seconds per step) is learned from logs; see `07`.
