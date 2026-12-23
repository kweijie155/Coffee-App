"""Reference implementation of the recommendation engine, v1.1 (07-recommendation-engine.md).

An executable spec for Claude Code. Write the app in its own language (for example
TypeScript) and make it reproduce tests/golden_cases.json, which this script generates.
Every number comes from ../data/*.json.

Usage:
  python3 reference_engine.py           # print recommendations for the sample beans
  python3 reference_engine.py --write   # regenerate ../tests/golden_cases.json
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
ESP = json.loads((DATA / "espresso_rules.json").read_text())
FIL = json.loads((DATA / "filter_rules.json").read_text())
GEAR = json.loads((DATA / "gear.json").read_text())
CONV = json.loads((DATA / "conversion.json").read_text())

# The context the default anchor (1.8) was defined in: 07, "Espresso anchor".
DEFAULT_ANCHOR_CONTEXT = GEAR["grinder"]["default_anchors"]["espresso_anchor_context"]
AGING = ESP["aging_model"]


def round_to(x, step):
    return round(round(x / step) * step, 4)


def ceil_to(x, step):
    """Round up to a multiple of step, for limits that must not be crossed."""
    return round(math.ceil(round(x / step, 6)) * step, 4)


def altitude_band(alt_min, alt_max):
    vals = [v for v in (alt_min, alt_max) if v is not None]
    if not vals:
        return None
    # Whole metres, so a midpoint such as 1800.5 can't fall in the gap between bands.
    mid = math.floor(sum(vals) / len(vals))
    for band, rng in ESP["altitude_bands_masl"].items():
        if band != "tag" and rng[0] <= mid <= rng[1]:
            return band
    return None


def climate_factor(storage_temp_c):
    # Q10 form: the rate multiplies by climate_q10 for every 10 C above the reference.
    return AGING["climate_q10"] ** ((storage_temp_c - AGING["climate_reference_temp_c"]) / 10)


def effective_age(bean):
    """Room-temperature days scaled by the storage climate; frozen days count zero.
    A missing or None value falls back to the next one; 0 is a real value
    (0 days, 0 C), so this checks for None rather than using `or`."""
    room_days = bean.get("days_room")
    if room_days is None:
        room_days = bean.get("days_off_roast")
    if room_days is None:
        room_days = 0
    t = bean.get("storage_temp_c")
    if t is None:
        t = GEAR["storage"]["default_if_unknown"]
    return room_days * climate_factor(t)


def aging_grind_drift(eff_age):
    start = AGING["grind_drift_start_day"]
    if eff_age <= start:
        return 0.0
    return max(AGING["grind_drift_cap_steps"], -(eff_age - start) / AGING["grind_drift_days_per_step"])


# The conditions modifier_applies() can check. An unknown one must stop the
# engine: ignoring it would apply the rule to bags it wasn't written for.
KNOWN_CONDITIONS = ["process", "altitude_band", "decaf", "frozen", "species_includes"]


def modifier_applies(when, bean):
    for key in when:
        if key not in KNOWN_CONDITIONS:
            raise ValueError(f'Unknown rule condition "{key}" in espresso_rules.json: '
                             "the engine needs to support it first")
    for key, val in when.items():
        if key == "process" and bean.get("process") != val:
            return False
        if key == "altitude_band" and bean.get("altitude_band") != val:
            return False
        if key == "decaf" and bool(bean.get("decaf")) != val:
            return False
        if key == "frozen" and bool(bean.get("frozen")) != val:
            return False
        if key == "species_includes" and not set(bean.get("species", [])) & set(val):
            return False
    return True


def nudges(**values):
    """The effect part of a trace entry: what a rule added, leaving out zeros."""
    return {k: round(v, 2) for k, v in values.items() if round(v, 2) != 0}


def features(bean):
    """Sum of grind steps, temp and ratio nudges for one bean (before anchor subtraction)."""
    base = ESP["roast_baselines"][bean["roast_class"]]
    out = {"grind": base["grind_steps"], "temp": base["temp_c"], "ratio": base["ratio"],
           "dose": 0.0, "trace": [{"rule_id": f"baseline_{bean['roast_class']}", "tag": base["tag"],
                                   "effect": {**nudges(grind_steps=base["grind_steps"]),
                                              "set_temp_c": base["temp_c"], "set_ratio": base["ratio"]}}]}
    damped = False
    ov = ESP["overlap_rules"]
    damp = bean.get("roast_confidence", 0) >= ov["altitude_grind_multiplier_if_roast_from_label_conf_ge"]["threshold"]
    for m in ESP["modifiers"]:
        if not modifier_applies(m["when"], bean):
            continue
        g, t, r = m["grind_steps"], m["temp_c"], m["ratio"]
        if damp and "altitude_band" in m["when"]:
            g *= ov["altitude_grind_multiplier_if_roast_from_label_conf_ge"]["multiplier"]
            t *= ov["altitude_grind_multiplier_if_roast_from_label_conf_ge"]["multiplier"]
        if damp and "process" in m["when"] and "altitude_band" not in m["when"]:
            t *= ov["process_temp_and_ratio_multiplier"]
            r *= ov["process_temp_and_ratio_multiplier"]
        if (g, t, r) != (m["grind_steps"], m["temp_c"], m["ratio"]):
            damped = True
        out["grind"] += g
        out["temp"] += t
        out["ratio"] += r
        out["dose"] += m["dose_g"]
        out["trace"].append({"rule_id": m["id"], "tag": m["tag"],
                             "effect": nudges(grind_steps=g, temp_c=t, ratio=r, dose_g=m["dose_g"])})
    # The nudges above are already the halved ones; this entry says why.
    if damped:
        out["trace"].append({"rule_id": "overlap_damping", "tag": ov["tag"], "effect": {}})
    age = bean.get("effective_age_days", effective_age(bean))
    drift = aging_grind_drift(age)
    dose_drift = AGING["dose_drift_g"] if age > AGING["dose_drift_after_day"] else 0
    out["grind"] += drift
    out["dose"] += dose_drift
    if drift or dose_drift:
        out["trace"].append({"rule_id": "aging_model", "tag": AGING["tag"],
                             "effect": nudges(grind_steps=drift, dose_g=dose_drift)})
    return out


def tca_setting(target_c):
    t = ESP["tca_mapping"]
    presets = {int(k): v for k, v in t["preset_temps_c_nominal"].items() if int(k) in t["auto_select_presets"]}
    preset = min(presets, key=lambda p: (abs(presets[p] - target_c), p))
    delta = target_c - presets[preset]
    levels = t["flush_levels"]
    extras = [lv["extra_s"] for lv in levels.values()]
    standard = levels["standard"]["extra_s"]
    extra = max(min(extras), min(max(extras), standard - delta / t["deg_c_per_extra_s"]))
    level = min(levels, key=lambda name: abs(levels[name]["extra_s"] - extra))
    return preset, level, levels[level]["extra_s"]


def time_window(dose, yield_g):
    tw = ESP["time_window_model"]
    shift = (yield_g - tw["base_ratio"] * dose) / tw["late_flow_g_per_s"]
    upper = min(tw["upper_cap_s"], tw["base_window_s_at_ratio_2"][1] + shift)
    lower = min(tw["base_window_s_at_ratio_2"][0] + shift, upper - tw["min_width_s"])
    return [round(lower, 1), round(upper, 1)]


def on_dial(grinder, theirs):
    """Another grinder's V60 setting, in the unit of its own dial, at the same place in the
    V60 range of this grinder (conversion.json, filter_grind)."""
    low, high = next(g["v60"] for g in CONV["grinders"] if g["name"] == grinder)
    mine, up_to = GEAR["grinder"]["published_settings"]["v60_chart"]["range"]
    dial = GEAR["grinder"]["dial"]
    return max(dial["min"], min(dial["max"], round(mine + (theirs - low) / (high - low) * (up_to - mine), 1)))


def espresso_source(recipe):
    """What an espresso recipe from elsewhere asks for on this gear: dose, ratio and
    temperature, how far its time moves the window, and the grind that goes with that time."""
    ranges = [b["ratio_range"] for b in ESP["roast_baselines"].values() if isinstance(b, dict)]
    ratio = recipe["out_g"] / recipe["dose_g"]
    usual = sum(time_window(recipe["dose_g"], recipe["out_g"])) / 2
    most = ESP["learning"]["window_centre"]["max_shift_s"]
    shift = max(-most, min(most, round(sum(recipe["time_s"]) / 2 - usual)))
    flow = ESP["sensitivity_model"]
    log_flow = lambda time_s: math.log(time_s - flow["first_drip_default_s"])
    return {"by": recipe["by"], "dose_g": recipe["dose_g"],
            "ratio": round(max(min(r[0] for r in ranges), min(max(r[1] for r in ranges), ratio)), 2),
            "temp_c": recipe["temp_c"], "window_shift_s": shift,
            "grind_steps": round((log_flow(usual) - log_flow(usual + shift)) / flow["b_prior_per_step"], 2) + 0}


def espresso(bean, anchor=None, anchor_context=None, mode="classic", basket_rated_g=None, chirp_point=None, source=None):
    # A context only means something with its own anchor, so a leftover one is
    # ignored when there is no calibrated anchor (07, "Anchor context").
    ctx = dict(DEFAULT_ANCHOR_CONTEXT if anchor is None or anchor_context is None else anchor_context)
    anchor = GEAR["grinder"]["default_anchors"]["espresso_anchor"] if anchor is None else anchor
    new, ref = features(bean), features(ctx)
    grind = new["grind"] - ref["grind"]
    trace = new["trace"] + [{"rule_id": "minus_anchor_context", "tag": ESP["anchor_context"]["tag"],
                             "effect": nudges(grind_steps=-ref["grind"])}]
    ratio, temp = new["ratio"], new["temp"]

    if mode == "fast_flow" and bean["roast_class"] in ESP["fast_flow_mode"]["applies_to"]:
        ff = ESP["fast_flow_mode"]
        grind = ff["grind_steps_from_anchor"]
        ratio = sum(ff["ratio_range"]) / 2
        trace.append({"rule_id": "fast_flow_mode", "tag": ff["tag"],
                      "effect": {"set_grind_steps": grind, "set_ratio": round(ratio, 2)}})
    else:
        cap = ESP["grind_offset_cap_steps"]
        capped = max(-cap, min(cap, grind))
        if capped != grind:
            trace.append({"rule_id": "grind_offset_cap", "tag": ESP["grind_offset_cap_tag"],
                          "effect": nudges(grind_steps=capped - grind)})
        grind = capped

    # A recipe from elsewhere replaces what the roast level would ask for.
    theirs = f"sourced: {source['by']}" if source else None
    if source:
        grind += source["grind_steps"]
        ratio, temp = source["ratio"], source["temp_c"]
        trace += [{"rule_id": "recipe_ratio", "tag": theirs, "effect": {"set_ratio": ratio}},
                  {"rule_id": "recipe_temp", "tag": theirs, "effect": {"set_temp_c": temp}}]

    rated = basket_rated_g if basket_rated_g is not None else ESP["default_recipe"]["dose_g"]
    lo, hi = ESP["dose_rules"]["limits_vs_rating_g"]
    if source and rated + lo <= source["dose_g"] <= rated + hi:
        dose = source["dose_g"]
        trace.append({"rule_id": "recipe_dose", "tag": theirs, "effect": {"set_dose_g": dose}})
    else:
        dose = round(max(rated + lo, min(rated + hi, rated + new["dose"])), 1)
        trace.append({"rule_id": "dose_rules", "tag": ESP["dose_rules"]["tag"], "effect": {"set_dose_g": dose}})
    yield_g = round(dose * ratio)
    tol = ESP["yield_tolerance_g"]["value"]
    trace.append({"rule_id": "yield_tolerance", "tag": ESP["yield_tolerance_g"]["tag"],
                  "effect": {"yield_range_g": [yield_g - tol, yield_g + tol]}})

    if mode == "fast_flow":
        window = list(ESP["fast_flow_mode"]["time_s"])
    else:
        window = time_window(dose, yield_g)
        trace.append({"rule_id": "time_window_model", "tag": ESP["time_window_model"]["tag"],
                      "effect": {"time_window_s": window}})
        if source and source["window_shift_s"]:
            window = [round(t + source["window_shift_s"], 1) for t in window]
            trace.append({"rule_id": "recipe_time", "tag": CONV["espresso"]["tag"],
                          "effect": {"time_window_s": window, **nudges(grind_steps=source["grind_steps"])}})

    preset, level, extra_s = tca_setting(temp)
    trace.append({"rule_id": "tca_mapping", "tag": ESP["tca_mapping"]["tag"],
                  "effect": {"tca_preset": preset, "flush_level": level}})
    rest_min = ESP["min_rest_days"][bean["roast_class"]]
    # Days in the freezer don't count as rest.
    off_roast, days = bean.get("days_off_roast"), bean.get("days_room")
    if days is None:
        days = off_roast
    was_frozen = off_roast is not None and days < off_roast
    rested = (f"{days} {'day' if days == 1 else 'days'} "
              f"{'of rest, not counting the freezer' if was_frozen else 'off roast'}")
    rest_warning = (f"{rested}; minimum {rest_min} for this roast as espresso"
                    if days is not None and days < rest_min else None)
    if rest_warning:
        trace.append({"rule_id": "min_rest_days", "tag": ESP["min_rest_days"]["tag"],
                      "effect": {"min_rest_days": rest_min}})
    extra = f"then {extra_s} s more" if extra_s else "nothing extra"

    dial = GEAR["grinder"]["dial"]
    setting = round_to(anchor + dial["step_unit"] * grind, dial["recommended_resolution"])
    finest = dial["min"] if chirp_point is None else max(dial["min"], chirp_point + ESP["guardrails"]["chirp_margin"])
    finest = ceil_to(finest, dial["recommended_resolution"])
    if setting < finest:
        setting = finest
        trace.append({"rule_id": "finest_setting", "tag": ESP["guardrails"]["tag"],
                      "effect": {"set_grind_setting": setting}})
    setting = min(setting, dial["max"])

    return {
        "mode": mode,
        "dose_g": dose,
        "dose_note": None if basket_rated_g else "basket rating unknown: run the coin test first",
        "ratio": round(ratio, 2),
        "yield_g": yield_g,
        "yield_range_g": [yield_g - tol, yield_g + tol],
        "time_window_s": window,
        "target_temp_c": round(temp, 1),
        "tca_preset": preset,
        "flush_level": level,
        "flush_instruction": f"flush until the stream runs steady, {extra}, "
                             f"then wait {ESP['tca_mapping']['rebound_wait_s']} s",
        "grind_setting": setting,
        # "+ 0" stops a zero offset being written as -0.0.
        "grind_offset_steps": round(grind, 2) + 0,
        "effective_age_days": round(bean.get("effective_age_days", effective_age(bean)), 1),
        "rest_warning": rest_warning,
        "rule_trace": trace,
    }


RECIPE_TO_BREWER = {"hoffmann_1cup_v60": "v60_1cup", "hoffmann_ultimate_v60": "v60_ultimate_30g",
                    "kasuya_4_6": "kasuya_4_6", "hoffmann_switch": "hario_switch",
                    "kasuya_switch_hybrid": "hario_switch", "iced_v60_app_default": "iced_v60"}


def filter_recipe(bean, recipe_id="hoffmann_1cup_v60", anchor=None, found=None, theirs=None):
    """found: a recipe from elsewhere for a cone, with pours that add up, so it is brewed as
    it is. theirs: its grind, read as a number in the unit of that grinder's dial."""
    default_anchor = GEAR["grinder"]["default_anchors"]["filter_anchor"]
    anchor = default_anchor if anchor is None else anchor
    rc, proc = bean["roast_class"], bean.get("process") or "washed"
    mods = FIL["water_temp_modifiers_c"]
    temp = FIL["water_temp_by_roast_c"][rc] + mods.get(proc, 0) + (mods["decaf"] if bean.get("decaf") else 0)
    temp = max(mods["floor"], min(mods["ceiling"], temp))
    go = FIL["grind_offsets_steps"]
    steps = go["roast"][rc] + go["process"].get(proc, 0)
    if bean.get("altitude_band"):
        steps += go["altitude_band"][bean["altitude_band"]]
    brewer = CONV["valve_open"]["offset_as"] if found else RECIPE_TO_BREWER.get(recipe_id, "")
    steps += GEAR["grinder"]["brewer_offsets_steps_from_filter_anchor"].get(brewer, 0)
    dial = GEAR["grinder"]["dial"]
    if found:
        temp = found["temp_c"]
        converted = (on_dial(found["grinder"], theirs) - default_anchor) / dial["step_unit"]
        steps += CONV["filter_grind"]["chart_share"] * (converted - steps)
    setting = round_to(anchor + dial["step_unit"] * steps, dial["recommended_resolution"])
    r = {"dose_g": found["dose_g"], "water_g": found["out_g"],
         "target_total": "-".join(f"{s // 60}:{s % 60:02d}" for s in found["time_s"])} if found else next(
             x for x in FIL["recipes"] if x["id"] == recipe_id)
    return {"recipe_id": recipe_id, "dose_g": r.get("dose_g"), "water_g": r.get("water_g", r.get("hot_water_g")),
            "ice_g": r.get("ice_g"), "water_temp_c": temp,
            "grind_setting": min(dial["max"], max(dial["min"], setting)),
            "grind_rpm": FIL["rpm"]["default"],
            "target_total": r.get("target_total")}


SAMPLES = [
    {"id": "eth_washed_light", "roast_class": "light", "roast_confidence": 0.9, "process": "washed",
     "altitude_min": 1950, "altitude_max": 2200, "days_off_roast": 13, "days_room": 13, "storage_temp_c": 30},
    {"id": "brazil_natural_medium", "roast_class": "medium", "roast_confidence": 0.9, "process": "natural",
     "altitude_min": 900, "altitude_max": 1100, "days_off_roast": 9, "days_room": 9, "storage_temp_c": 30},
    {"id": "blend_dark_robusta", "roast_class": "dark", "roast_confidence": 0.5, "process": "natural",
     "species": ["arabica", "robusta"], "days_off_roast": 20, "days_room": 20, "storage_temp_c": 30},
    {"id": "colombia_decaf_medium_aged", "roast_class": "medium", "roast_confidence": 0.9, "process": "washed",
     "decaf": True, "altitude_min": 1600, "altitude_max": 1900, "days_off_roast": 35, "days_room": 35,
     "storage_temp_c": 30},
    {"id": "panama_anaerobic_light_fresh", "roast_class": "light", "roast_confidence": 0.9,
     "process": "experimental", "altitude_min": 1600, "altitude_max": 1800, "days_off_roast": 4,
     "days_room": 4, "storage_temp_c": 25},
    {"id": "kenya_washed_very_light_frozen", "roast_class": "very_light", "roast_confidence": 0.9,
     "process": "washed", "altitude_min": 1700, "altitude_max": 2000, "days_off_roast": 30, "days_room": 12,
     "frozen": True, "storage_temp_c": 25},
]


# A made-up user whose anchor was dialed on another kind of bag, so the golden
# cases also cover a calibrated anchor, a coin-test basket and a chirp point.
CALIBRATED = {
    "anchor": 2.05,
    "anchor_context": {"roast_class": "medium_dark", "roast_confidence": 0.5, "process": "natural",
                       "altitude_band": "low", "decaf": False, "species": ["arabica"], "frozen": False,
                       "effective_age_days": 30},
    "basket_rated_g": 17,
    "chirp_point": 1.32,
}


def prepare(sample):
    bean = dict(sample)
    bean.setdefault("species", ["arabica"])
    bean["altitude_band"] = altitude_band(sample.get("altitude_min"), sample.get("altitude_max"))
    bean["effective_age_days"] = effective_age(bean)
    return bean


def build_cases():
    cases = []
    for s in SAMPLES:
        bean = prepare(s)
        cases.append({
            "id": s["id"],
            "input": s,
            "assumptions": {"espresso_anchor": GEAR["grinder"]["default_anchors"]["espresso_anchor"],
                            "anchor_context": DEFAULT_ANCHOR_CONTEXT,
                            "filter_anchor": GEAR["grinder"]["default_anchors"]["filter_anchor"],
                            "basket_rated_g": 18, "calibrated": CALIBRATED},
            "expected": {
                "espresso": espresso(bean, basket_rated_g=18),
                "espresso_calibrated": espresso(bean, **CALIBRATED),
                "espresso_fast_flow": espresso(bean, basket_rated_g=18, mode="fast_flow")
                if bean["roast_class"] in ESP["fast_flow_mode"]["applies_to"] else None,
                "filter_v60_1cup": filter_recipe(bean),
                "iced_v60": filter_recipe(bean, "iced_v60_app_default"),
                "filter_switch": filter_recipe(bean, "hoffmann_switch"),
            },
        })
    return cases


# Made-up recipes from elsewhere (07, "Recipes from elsewhere"), in the form the app saves
# them. The third number of a grinder is its setting in the unit of its dial.
FOUND = {"id": "golden", "added_at": "2026-12-23T00:00:00.000Z", "by": "Paper Boat Roasters", "url": None,
         "fit": "this_coffee", "why": "", "ratio": None, "from_first_drip": False, "gear": "", "grinder": "",
         "grind": "", "steps": [], "notes": ""}
OTHER_GRINDERS = [("Comandante C40", "24 clicks", 24), ("1Zpresso J-Ultra", "2.2.0", 22),
                  ("1Zpresso K-Ultra", "7.5", 7.5), ("KINGrinder K6", "90 clicks", 90),
                  ("Fellow Ode Gen 2", "4", 4), ("Baratza Encore", "15", 15), ("Mahlkönig EK43", "8", 8),
                  ("microns", "600 microns", 600)]
OTHER_ESPRESSOS = [{**FOUND, "kind": "espresso", "dose_g": 18, "out_g": 45, "temp_c": 94, "time_s": [35, 40]},
                   {**FOUND, "kind": "espresso", "dose_g": 20, "out_g": 34, "temp_c": 91, "time_s": [20, 22]}]
OTHER_FILTERS = [({**FOUND, "kind": "filter", "gear": "Hario V60", "dose_g": 16, "out_g": 260, "temp_c": 96,
                   "time_s": [160, 185], "grinder": "Comandante C40", "grind": "24 clicks",
                   "steps": [{"at_s": 0, "to_g": 60, "say": "Pour to {g}", "valve": None},
                             {"at_s": 40, "to_g": 260, "say": "Pour to {g}", "valve": None}]}, 24)]


def build_conversions():
    beans = {s["id"]: prepare(s) for s in SAMPLES}
    return {
        "grind": [{"grinder": g, "grind": text, "theirs": x, "setting": on_dial(g, x)} for g, text, x in OTHER_GRINDERS],
        "espresso": [{"bean": b, "recipe": r, "source": espresso_source(r),
                      "expected": espresso(beans[b], basket_rated_g=18, source=espresso_source(r))}
                     for b in ("eth_washed_light", "brazil_natural_medium") for r in OTHER_ESPRESSOS],
        "filter": [{"bean": b, "anchor": a, "recipe": r,
                    "expected": filter_recipe(beans[b], "golden", a, r, theirs)}
                   for b, a in (("eth_washed_light", 9.0), ("brazil_natural_medium", 8.4)) for r, theirs in OTHER_FILTERS],
    }


if __name__ == "__main__":
    cases = build_cases()
    if "--write" in sys.argv:
        out = ROOT / "tests" / "golden_cases.json"
        out.parent.mkdir(exist_ok=True)
        out.write_text(json.dumps({
            "generated_by": "reference/reference_engine.py",
            "engine_version": "1.1",
            "tolerance": {"grind_setting": 0.05, "target_temp_c": 0.1, "time_window_s": 0.5},
            "cases": cases, "conversions": build_conversions()}, indent=2, ensure_ascii=False) + "\n")
        print(f"wrote {out} ({len(cases)} cases)")
    for c in cases:
        e, f, i = c["expected"]["espresso"], c["expected"]["filter_v60_1cup"], c["expected"]["iced_v60"]
        print(f"{c['id']}: {e['dose_g']}g->{e['yield_g']}g {e['time_window_s']}s {e['target_temp_c']}C "
              f"P{e['tca_preset']}/{e['flush_level']} grind {e['grind_setting']} (age {e['effective_age_days']})"
              f"{' WARN' if e['rest_warning'] else ''} | V60 {f['water_temp_c']}C {f['grind_setting']} | iced {i['grind_setting']}")
