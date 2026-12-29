# 12. Maintenance that changes taste

| Task | Interval | Why | Source |
|---|---|---|---|
| Water backflush, 2-3 cycles of 10 s | After every session | Clears oil and grounds from the group | Clive `[sourced]` |
| Detergent backflush (about 10 cycles of 10 s on and off, then 5-6 water cycles) | Clive: every 1-2 months on an E61, because detergent strips the cam lubricant. SCG: weekly | Old coffee oil turns rancid and adds a bitter, ashy edge | Clive, SCG `[sourced]` |
| Soak shower screen and dispersion plate (15-20 min) | Monthly | Buildup causes uneven flow and channeling | Clive `[sourced]` |
| Group gasket | Replace when it leaks, or when the portafilter has to turn much further than before | Seal and headspace change | `[consensus]` |
| Descaling | Don't. Rocket advises against it: many descalers corrode internal metal parts and are hard to rinse out fully | Use filtered water instead | Rocket manual `[sourced]` |
| Grinder: brush the chute and burr faces | Weekly with daily use | Old fines go stale and shift flow | `[consensus]` |
| Grinder: full burr clean, with a photo at every step | Every 2-3 months, or after oily or flavoured beans | Oil and fines buildup. Avoid rice-based cleaners, which can damage burrs. No water near the burrs, the chute or the body | `[consensus]`; Complete Home Barista `[sourced]` |
| E61 lever: a little food-safe grease on the cam | After every third detergent backflush | The detergent washes the lubricant off, and the lever starts to squeak | Clive `[sourced]` |
| Water filter in the tank | 6-12 months, or 100 litres for Rocket's softener | A used-up filter lets the hardness through: scale, and another taste | Shops that sell it `[consensus]` |

## App rules

The numbers, steps and reasons are in `data/maintenance.json`. The app reads them from there.

- **Days of use, not days.** The sources say "with daily use", so a week away from home doesn't count. For the machine that is a day with a shot, for the grinder a day with a shot or a brew. The water filter counts months. `[heuristic]`
- Detergent backflush after 28 days of use: between the two sources. `[heuristic]`
- The water filter has no reminder until the user sets one, because it depends on the filter and on the water. `[heuristic]`
- The user can change every number, or switch a job off. One reminder at a time, and "Later" means tomorrow.
- Mark the first 2 shots after a detergent backflush or shower-screen soak as `post_maintenance` and don't learn from them. `[heuristic]`
- A full burr clean or reassembly triggers a re-anchor prompt (a hard step, not a suggestion). Measure the chirp point again too, because the zero may have moved. A burr clean counts as a brush too. `[heuristic]`
- A new water filter is a change of water: the first shot after it teaches nothing. `[heuristic]`
- Never suggest distilled or RO water in the TCA. Rocket warns distilled water may lack the conductivity the electronics need, which affects the boiler auto-fill. `[sourced: Rocket manual]`
