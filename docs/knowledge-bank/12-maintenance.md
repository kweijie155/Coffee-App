# 12. Maintenance that changes taste

| Task | Interval | Why | Source |
|---|---|---|---|
| Water backflush, 2-3 cycles of 10 s | After every session | Clears oil and grounds from the group | Clive `[sourced]` |
| Detergent backflush (about 10 cycles of 10 s on and off, then 5-6 water cycles) | Clive: every 1-2 months on an E61, because detergent strips the cam lubricant. SCG: weekly | Old coffee oil turns rancid and adds a bitter, ashy edge | Clive, SCG `[sourced]` |
| Soak shower screen and dispersion plate (15-20 min) | Monthly | Buildup causes uneven flow and channeling | Clive `[sourced]` |
| Group gasket | Replace when it leaks, or when the portafilter has to turn much further than before | Seal and headspace change | `[consensus]` |
| Descaling | Don't. Rocket advises against it: many descalers corrode internal metal parts and are hard to rinse out fully | Use filtered water instead | Rocket manual `[sourced]` |
| Grinder: brush the chute and burr faces | Weekly with daily use | Old fines go stale and shift flow | `[consensus]` |
| Grinder: full burr clean | Every 2-3 months, or after oily or flavoured beans | Oil and fines buildup. Avoid rice-based cleaners, which can damage burrs | `[consensus]`; Complete Home Barista `[sourced]` |

## App rules `[heuristic]`

- Detergent backflush reminder every 4 weeks for daily use (between the two sources).
- Mark the first 2 shots after a detergent backflush or shower-screen soak as `post_maintenance` and don't learn from them.
- A full burr clean or reassembly triggers a re-anchor prompt (a hard step, not a suggestion). Measure the chirp point again too, because the zero may have moved.
- Never suggest distilled or RO water in the TCA. Rocket warns distilled water may lack the conductivity the electronics need, which affects the boiler auto-fill. `[sourced: Rocket manual]`
