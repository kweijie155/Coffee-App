// The questions for Claude or another chat app, in plain text: K can read what is
// sent, and the app itself sends only the one about a bag. They hold what is on the bag
// and the gear, and nothing else about K. The answers come in the form that label.ts and
// recipe.ts read.
import type { FoundRecipe, Rules } from '../engine';
import { PROCESS, ROAST } from './words';
import { basketRating } from '../storage/bags';
import type { Bean, Settings } from '../storage/types';

export const claudeLink = (question: string) => `https://claude.ai/new?q=${encodeURIComponent(question)}`;

// K may paste before copying the answer, and then it is still the question.
export const isQuestion = (text: string, question: string) => text.trim().split(/\s+/).join(' ') === question.trim().split(/\s+/).join(' ');

const NO_GUESS = 'Leave a line out when';

export const labelQuestion = (photos = 1) => `Please read the coffee bag in my ${photos > 1 ? `${photos} photos. They show different sides of it.` : 'photo.'}

Answer with these lines and nothing else, as plain text. ${NO_GUESS} the bag doesn't say it, and don't guess. Put (?) behind a value you can't read well. When the day and the month of a date could be either way round, write the date as it is printed.

Roaster: <as printed>
Coffee: <its name, as printed>
Country: <in English>
Region: <where it grew>
Producer: <person, farm or washing station>
Variety: <of the coffee plant>
Process: <in English, with the word decaf if it is>
Roast: <the roast level, in English>
Best for: <filter, espresso or both>
Altitude: <from-to> m
Roast date: <year-month-day>
Best before: <year-month-day>
Weight: <grams> g
Tasting notes: <in English>

If a brew recipe is printed on it, add it after an empty line, in this form. For espresso, write "Recipe: Espresso", and "Out" in place of "Water".

Recipe: Filter
Coffee: <grams> g
Water: <grams> g
Temperature: <degrees> C
Grind: <their words>
Time: <minutes:seconds, or a range>
<minutes:seconds> <one line for each pour>`;

interface About {
  kind: FoundRecipe['kind'];
  bean: Bean;
  roaster: string;
  settings: Settings;
  rules: Rules;
}

export function recipeQuestion({ kind, bean, roaster, settings, rules }: About): string {
  const espresso = kind === 'espresso';
  const { machine, filter_brewer: brewer, grinder } = rules.gear;
  const { min, max, defaulted_from_origin: assumed } = bean.altitude_masl;
  const basket = basketRating(settings);
  const known: [string, string | null | undefined][] = [
    ['Roaster', roaster], ['Coffee', bean.coffee_name], ['Country', bean.origin_country], ['Region', bean.region], ['Producer', bean.producer_or_farm], ['Variety', bean.variety],
    ['Process', `${PROCESS[bean.process_normalised]}${bean.decaf ? ', decaf' : ''}`],
    ['Altitude', assumed || !(min ?? max) ? null : `${[...new Set([min ?? max, max ?? min])].join('-')} m`],
    ['Roast', ROAST[bean.roast_class_resolved]], ['Tasting notes', bean.tasting_notes],
  ];
  const gear = espresso
    ? `I brew with a ${machine.name} (about ${machine.brew_pressure_bar.value} bar, which I can't change)${basket ? `, a basket for ${basket} g` : ''} and a ${grinder.name} grinder.`
    : `I brew with a ${brewer.name} and a ${grinder.name} grinder.`;
  return `Please search the web for good ${kind} recipes for this coffee.

${known.filter(([, value]) => value).map(([name, value]) => `${name}: ${value}`).join('\n')}

${gear} My app works out what a recipe becomes on my gear, so give me their own numbers and their own grinder setting. ${espresso ? 'Recipes without a pressure profile' : 'Recipes for a V60 or a Hario Switch'} suit me best.

Give me up to 3, the best one first. Look for them in this order:
1. The roaster's own recipe for this coffee.
2. The roaster's usual ${kind} recipe.
3. A recipe for a similar coffee: same country, process and roast level.
4. A well-known recipe for this way of brewing.

Only use pages you have opened. ${NO_GUESS} the page doesn't say it, and don't fill it in from memory. If you find nothing, say so in one sentence.

Answer with the recipes and nothing else, as plain text in this form, with an empty line between two of them.${espresso ? '' : ' For a Hario Switch, say when to "Close the valve and pour to <grams> g" and when to "Open the valve".'}

Recipe: ${espresso ? 'Espresso' : 'Filter'}
By: <who made it>
Link: <the page>
For: <this coffee, this roaster, similar coffee or any coffee>
Why: <why it suits this coffee, in one sentence>
${espresso ? 'Machine' : 'Brewer'}: <theirs>
Coffee: <grams> g
${espresso ? 'Out: <grams in the cup> g' : 'Water: <grams> g'}
Temperature: <degrees> C
Grinder: <theirs>
Grind: <their setting, or their words for it>
Time: ${espresso ? '<seconds, or a range> s <and "from the first drip" if they count from there>' : `<minutes:seconds, or a range>
0:00 Pour to <grams> g
<minutes:seconds> <the next pour or step, each on its own line>`}
Notes: <anything else that matters, in one sentence>`;
}
