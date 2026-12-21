# 05. Water and climate (Singapore)

## Singapore tap against the targets

PUB's current report covers January-December 2025. `[sourced: PUB Singapore Drinking Water Quality]`

| Parameter | PUB average (range) | SCAA 2009 target (range) | SCAE Water Chart | Rao | Verdict |
|---|---|---|---|---|---|
| Total alkalinity, ppm CaCO3 | 35 (7-68) | 40 (at or near 40) | 40-75 | 30-50, prefers 30 | Good |
| Hardness, ppm CaCO3 | Total 42.7 (7.24-191) | Calcium hardness 68 (17-85) | Total hardness 50-175 | 30-100 | Good to slightly soft |
| Calcium, mg/L | 15.5 (2.81-74.6) | | | | |
| Magnesium, mg/L | 0.42 (0.03-2.46) | | | | Very low |
| TDS, mg/L | 116 (63-542) | 150 (75-250) | | | Good |
| pH | 8.0 (7.5-8.9) | 7.0 (6.5-7.5) | 6.5-8 | | High end |
| Total chlorine, mg/L | 2.27 (1.43-2.87), mostly monochloramine 2.10 | 0 | | | Must remove |
| Sodium, mg/L | 12.6 | ~10 | | | Fine |

Sources: PUB 2025 report; SCAA 2009 standard; SCAE Water Chart (total hardness, alkalinity 40-75, pH 6.5-8, conductivity below 3x alkalinity); Rao 2024. `[sourced]`

## Rules

- Carbon-filtered Singapore tap water is a sound default for both espresso and filter. Its averages sit inside Rao's ranges. `[sourced numbers; heuristic verdict]`
- Chloramine at about 2 mg/L needs carbon contact time. Use a carbon block or catalytic carbon filter rather than a fast-pour pitcher. `[heuristic]`
- A Singapore home-barista.com member measured GH/KH of 45/27 ppm. A water-chemistry regular replied that Singapore water lets an HX machine get by with a particulate plus activated-carbon filter, and warned against conventional softeners that strip calcium while keeping alkalinity. Weak-acid resin (Brita-style) filters can lower alkalinity and pH, which matters for boiler corrosion when chloride is present. `[sourced: home-barista.com]`
- Hardness dips to about 7 mg/L in some samples. SCA's 25 Magazine notes sensory reports of under-extraction below about 40 ppm hardness, though experiments found little extraction effect between 20 and 250 ppm. If filter coffee suddenly tastes thin, test GH/KH before regrinding. `[sourced: SCA 25 Magazine]`
- Espresso tolerates more alkalinity than filter because of its short ratio. `[sourced: same]`
- Magnesium is almost absent. Hendon's research links magnesium to more extraction. A magnesium mineral recipe on distilled water is a valid filter-only experiment. Never put distilled or RO water in the TCA: Rocket warns distilled water may lack the conductivity the electronics need (auto-fill). `[sourced: phys.org on Hendon; Rocket manual]`
- Keep the water constant while dialing in. A water change is a no-learning event (see guardrails in `07`). Offer an optional GH/KH test-strip entry in the profile. `[heuristic]`

## Climate and storage

- Warm storage ages beans faster (Rao). The SCA's staling review cites a Q10 of 1.5 for whole-bean degassing (Labuza 2001), so the rate rises about 1.5-fold per 10 °C; ground coffee's Q10 was about twice that. `[sourced: Rao, SCA review]`
- App: ask whether beans sit in an air-conditioned room. `storage_temp_c` defaults to 30 °C without air conditioning and 25 °C with it. The aging clock runs at `1.5 ^ ((T - 21) / 10)`: 1.44 at 30 °C, 1.18 at 25 °C. Don't shorten rest warnings with this factor until the logs support it. `[heuristic]`
- Warm beans flow faster at the same grind setting, so settings from cooler climates may run fast here. Let the anchor absorb it. `[sourced effect; heuristic handling]`
- Store in airtight, opaque containers away from the machine's heat. `[consensus]`
- Frozen beans sit far below the dew point of Singapore's indoor air, so moisture condenses on them within seconds. Open a frozen vial only at the grinder, grind at once, and never refreeze. `[consensus]`
- RDT helps against static on the 064S, but in humid weather start with less water. `[heuristic]`
