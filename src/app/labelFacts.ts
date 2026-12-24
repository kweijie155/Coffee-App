// What a photo or a pasted label told the app, short enough for one look.
import type { Piece } from '../reader/lines';
import type { IconName } from '../ui/Icon';
import { shortDate } from '../lib/dates';
import { toCheck, type DraftField, type FormState } from './bagDraft';
import { parseRecipes } from '../parser/recipe';
import { joinVarieties } from '../parser/variety';
import { PROCESS, ROAST } from './words';

const sentenceCase = (s: string) => s[0].toUpperCase() + s.slice(1);

export interface LabelFact {
  field: DraftField;
  icon: IconName;
  name: string; // what it is, for VoiceOver
  text: string;
  check: boolean; // the app isn't sure
}

export function labelFacts(form: FormState): LabelFact[] {
  const d = form.draft;
  const kinds = [...new Set(parseRecipes(d.roaster_recipe).map((r) => r.kind))];
  const all: [DraftField, IconName, string, string | false][] = [
    ['roaster_name', 'person', 'Roaster', d.roaster_name],
    ['coffee_name', 'bags', 'Coffee', d.coffee_name],
    ['roast_class', 'flame', 'Roast level', d.roast_class && ROAST[d.roast_class]],
    ['process', 'drop', 'Process', d.process && PROCESS[d.process]],
    ['roast_date', 'calendar', 'Roast date', d.roast_date && shortDate(d.roast_date)],
    ['origin', 'globe', 'Origin', d.origin],
    ['region', 'pin', 'Region', d.region],
    ['producer', 'person', 'Producer or farm', d.producer],
    ['altitude_min', 'mountain', 'Altitude', `${d.altitude_min === d.altitude_max ? d.altitude_min : `${d.altitude_min}-${d.altitude_max}`} masl`],
    ['variety', 'sprout', 'Variety', joinVarieties(d.variety, d.variety_other)],
    ['tasting_notes', 'spoon', 'Tasting notes', d.tasting_notes],
    ['decaf', 'moon', 'Decaf', d.decaf && 'Decaf'],
    ['weight_g', 'scale', 'Bag weight', `${d.weight_g} g`],
    ['intended_use', 'cup', 'Sold for', d.intended_use && `For ${d.intended_use === 'omni' ? 'both' : d.intended_use}`],
    ['agtron', 'gauge', 'Agtron', `Agtron ${d.agtron}`],
    ['best_before', 'clock', 'Best before', d.best_before && `Best before ${d.best_before}`],
    ['roaster_recipe', 'book', 'Roaster\'s recipe', kinds.length > 0 && `${sentenceCase(kinds.join(' and '))} recipe`],
  ];
  return all.flatMap(([field, icon, name, text]) => (form.fromLabel[field] && text ? [{ field, icon, name, text, check: toCheck(form, field) }] : []));
}

const CLOSEST = 3; // times. Closer than this, only a blur is left

// How to move the photo so that the text fills its frame: first larger, then moved
// by x and y, which are shares of the frame.
export function closeUp(boxes: Piece['box'][], width: number, height: number): { scale: number; x: number; y: number } {
  if (boxes.length === 0) return { scale: 1, x: 0, y: 0 };
  const along = (axis: 0 | 1, size: number) => {
    const all = boxes.flat().map((p) => p[axis] / size);
    const [from, to] = [Math.min(...all), Math.max(...all)];
    return { middle: (from + to) / 2, length: Math.min(1, to - from + 0.08) };
  };
  const [across, down] = [along(0, width), along(1, height)];
  const scale = Math.max(1, Math.min(CLOSEST, 1 / across.length, 1 / down.length));
  const shift = (middle: number) => Math.min(0, Math.max(1 - scale, 0.5 - scale * middle)) + 0; // + 0: no -0
  return { scale, x: shift(across.middle), y: shift(down.middle) };
}
