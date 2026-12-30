import { describe, expect, it } from 'vitest';
import { espressoFound, switchFound, v60Found } from '../engine/testRecipes';
import { roastDateProblem } from './date';
import { BLEND, roastFromNotes } from './glossary';
import { parseLabel } from './label';
import { nameCase } from './names';
import { parseRecipes } from './recipe';
import { recipeText } from './recipeText';

const today = '2026-12-22';
const parse = (text: string, market?: 'SG' | 'JP' | 'US' | 'TH' | 'TW') => parseLabel(text, { today, market });

describe('the false-match table in 08', () => {
  it.each([
    ['Store in a cool, dark place', 'roast_class'],
    ['Roasted fresh. Store in a cool dark place', 'roast_class'],
    ['Keep away from light. Freshly roasted', 'roast_class'],
    ['Light body, roasted weekly', 'roast_class'],
    ['Try it in a French press. Roasted to order', 'roast_class'],
    ['Italian espresso, roasted weekly', 'roast_class'],
    ['Roasted in Ho Chi Minh City', 'roast_class'],
    ['Tasting notes: cinnamon, honey\nRoasted weekly', 'roast_class'],
    ['Tasting notes: cinnamon, honey\nProcess', 'process'],
    ['Natural sweetness from careful processing', 'process'],
    ['Great as cold brew. Roasted weekly', 'intended_use'],
    ['Brew guide. Roasted weekly', 'intended_use'],
    ['One-way CO2 valve', 'decaf'],
    ['Pear, tea, peach', 'decaf'],
  ])('"%s" sets no %s', (text, field) => {
    expect(parse(text).fields).not.toHaveProperty(field);
  });
  it('says what it ignored and why', () => {
    expect(parse('Store in a cool, dark place').ignored).toEqual(['"dark" in "cool, dark place": not a roast level']);
    expect(parse('One-way CO2 valve').ignored).toEqual(['"CO2" in "CO2 valve": not a decaf method']);
    expect(parse('Naturally grown. Natural goodness').ignored).toEqual(['"Natural": no process word next to it']);
  });
  it('does not take unlabelled flavours for a roast level', () => {
    expect(parse('Dark chocolate, roasted almond, medium body').fields.roast_class).toBeUndefined();
  });
});

describe('roast level', () => {
  it.each([
    ['Roast: Light', 'light', 0.9],
    ['ROAST LEVEL\nMedium-Dark', 'medium_dark', 0.9],
    ['Medium roast', 'medium', 0.8],
    ['LIGHT\nROAST', 'light', 0.8],
    ['Full City+ roast', 'medium_dark', 0.8],
    ['Cinnamon roast', 'very_light', 0.8],
    ['Agtron 72', 'light', 0.9],
    ['Agtron #55/63', 'medium', 0.9],
    ['エチオピア 浅煎り', 'light', 0.7],
    ['烘焙度：中深烘焙', 'medium_dark', 0.9],
    ['Tingkat sangrai: sangrai gelap', 'dark', 0.9],
    ['焙煎度：深煎', 'dark', 0.9],
    ['中深煎コーヒー', 'medium_dark', 0.7],
  ])('"%s" -> %s', (text, value, confidence) => {
    expect(parse(text).fields.roast_class).toMatchObject({ value, confidence, guessing: false });
  });
  it('ticks "I\'m guessing" for Japanese katakana names', () => {
    expect(parse('シティロースト').fields.roast_class).toMatchObject({ value: 'medium', confidence: 0.4, guessing: true });
    expect(parse('焙煎度：ハイ').fields.roast_class).toMatchObject({ value: 'medium_light', guessing: true });
    expect(parse('エチオピア ハイランド 焙煎').fields.roast_class).toBeUndefined(); // "highland"
  });
  it('prefers a kanji roast word to a katakana one', () => {
    expect(parse('焙煎 ミディアム 浅煎り').fields.roast_class).toMatchObject({ value: 'light', guessing: false });
  });
  it.each([
    'Keep away from heat, light and moisture.\nRoasted on 20/11/2026',
    'Freshly roasted. Keep away from heat,\nlight and moisture',
    'Protect from light. Roasted on 20/11/2026',
    'Avoid light and heat\nRoast date: 20/11/2026',
    'Keep out of direct light\nRoasted 20/11/2026',
    'Store in an airtight jar, dark and dry. Fresh roast',
  ])('is not fooled by storage advice: "%s"', (text) => {
    expect(parse(text).fields.roast_class).toBeUndefined();
  });
  it('still reads the roast level next to storage advice and a roast date', () => {
    expect(parse('Medium roast. Keep away from heat, light and moisture.\nRoasted on 20/11/2026').fields).toMatchObject({ roast_class: { value: 'medium' }, roast_date: { value: '2026-11-20' } });
    expect(parse('Avoid heat\nLight roast').fields.roast_class?.value).toBe('light');
    expect(parse('Medium roasted').fields.roast_class?.value).toBe('medium');
    expect(parse('LIGHT ROAST\nDARK CHERRY, PLUM').fields.roast_class?.value).toBe('light');
  });
  it.each([
    ['Roast: Light | Medium | Dark', 'Light | Medium | Dark'],
    ['Roast level\nLight   Medium   Dark', 'Light Medium Dark'],
    ['Medium to dark roast', 'Medium to dark roast'],
    ['Light --o-- Dark roast', 'Light --o-- Dark roast'],
    ['Light\nMedium\nDark\nRoast', 'Light Medium Dark'],
    ['浅煎り・中煎り・深煎り', '浅煎り・中煎り・深煎り'],
  ])('leaves a scale of roast levels for K to answer: "%s"', (text, quoted) => {
    const r = parse(text);
    expect(r.fields.roast_class).toBeUndefined();
    expect(r.ignored).toContain(`"${quoted}": names more than one roast level`);
  });
  it('trusts the Agtron number over words', () => {
    expect(parse('Dark roast\nAgtron 72').fields).toMatchObject({ roast_class: { value: 'light' }, agtron: { value: 72 } });
  });
});

describe('process', () => {
  it.each([
    ['Process: Washed', 'washed'],
    ['PROCESS\nNatural', 'natural'],
    ['Honey processed', 'honey'],
    ['Ethiopia Kochere, washed, 1950 masl', 'washed'],
    ['Process: Anaerobic natural', 'experimental'],
    ['Process: washed, 72 h carbonic maceration', 'experimental'],
    ['Giling Basah', 'wet_hulled'],
    ['精製：水洗', 'washed'],
  ])('"%s" -> %s', (text, value) => {
    expect(parse(text).fields.process?.value).toBe(value);
  });
  it.each([
    'Process: Washed\nProcess: Anaerobic', 'Process: Anaerobic\nProcess: Washed', 'Process: Washed Anaerobic', '精製: 水洗\nProcess: Anaerobic', 'Processing: Honey\nProcess: Anaerobic',
  ])('takes the experimental step from any process line: %j', (text) => {
    const { fields, warnings } = parse(text);
    expect(fields.process).toEqual({ value: 'experimental', confidence: 0.9, evidence: 'Anaerobic' });
    expect(warnings).toEqual([]);
  });
  it.each(['Process: Washed\nProcess: Natural', 'Process: Natural\nProcess: Washed'])('asks K when two process lines disagree: %j', (text) => {
    const { fields, warnings } = parse(text);
    expect(fields.process).toBeUndefined(); // K picks, as with two roast levels
    expect(warnings).toEqual([expect.stringMatching(/more than one process.*"(Washed|Natural)".*"(Washed|Natural)"/)]);
  });
  it.each(['Process: Washed\nAnaerobic fermentation 72 h', 'Anaerobic fermentation 72 h\nProcess: Washed', 'Process: Washed\nCo-ferment with mango'])('asks K about an experimental step printed elsewhere: %j', (text) => {
    const { fields, warnings } = parse(text);
    expect(fields.process?.value).toBe('washed');
    expect(warnings).toEqual([expect.stringMatching(/more than one process.*"Washed".*"(Anaerobic|Co-ferment)"/)]);
  });
  it.each([
    'Process: Washed\nTasting notes: anaerobic', 'Tasting notes: anaerobic, honey\nProcess: Washed', 'Peach, honey\nProcess: Washed', 'Process: Washed\nProcess: Fully washed',
    'Process: Fully washed, sun dried', 'Process: Natural\nSun dried on raised beds', 'Process: Washed\nSun dried on patios',
  ])('neither changes nor asks for %j', (text) => {
    const { fields, warnings } = parse(text);
    expect(fields.process?.value).toBe(text.includes('Natural') ? 'natural' : 'washed');
    expect(warnings).toEqual([]);
  });
  it.each([
    'Process: Washed\nInfused with strawberry', 'Process: Natural\nYeast inoculated', 'Lactic fermentation\nProcess: Washed', 'Washed process\nfrom a farm in the hills above the lake\nYeast inoculated',
  ])('asks K about an infusion, yeast or lactic step too: %j', (text) => {
    const { fields, warnings, ignored } = parse(text);
    expect(fields.process?.value).toBe(text.includes('Natural') ? 'natural' : 'washed');
    expect(warnings).toEqual([expect.stringMatching(/more than one process/)]);
    expect(ignored).toEqual([]);
  });
  it.each([
    ['Washed process', 'Natural process'], ['Washed', 'Pulped natural'], ['Process: Washed, Natural'], ['Process: Honey', 'Process: Washed'],
  ])('leaves the process to K when the label names two, in any order: %j %j', (...lines) => {
    for (const text of [lines.join('\n'), lines.toReversed().join('\n')]) {
      const { fields, warnings, ignored } = parse(text);
      expect(fields.process).toBeUndefined();
      expect(warnings).toHaveLength(1);
      expect(ignored).toEqual([]); // not also "no process word next to it"
    }
  });
  it.each([
    ['Natural process', 'Anaerobic 72 h'], ['Natural process', 'Anaerobic 72 h', 'from a farm in the hills above the lake'], ['Process: Washed', 'Process: Anaerobic', 'Natural Bourbon'],
  ])('takes the experimental step wherever the other lines are: %j %j', (...lines) => {
    for (const text of [lines, lines.toReversed(), [...lines.slice(1), lines[0]]].map((l) => l.join('\n'))) expect(parse(text).fields.process?.value).toBe('experimental');
  });
  it.each(['Process: Washed\nDrying process: Sun dried on raised beds', 'Drying process: Sun dried on raised beds\nProcess: Washed', 'Sun dried on patios\nFully washed', 'Drying process: Sun-dried\nFully washed'])('takes sun dried as how a washed coffee was dried: %j', (text) => {
    const { fields, warnings } = parse(text);
    expect([fields.process?.value, warnings]).toEqual(['washed', []]);
  });
  it('takes sun dried as natural when nothing else is named', () => {
    expect(parse('Sun dried on raised beds').fields.process?.value).toBe('natural');
  });
  it('is not fooled by honey in the notes above the process line', () => {
    expect(parse('Peach, honey\nProcess: Washed').fields.process?.value).toBe('washed');
    expect(parse('Peach, honey\nProcess').fields.process).toBeUndefined();
  });
});

describe('roast date', () => {
  it.each([
    ['Roasted on 13/11/2026', '2026-11-13'],
    ['Roast date: 5 Dec 2026', '2026-12-05'],
    ['Roasted: December 5th, 2026', '2026-12-05'],
    ['ROASTED 05DEC26', '2026-12-05'],
    ['R: 20.11.26', '2026-11-20'],
    ['Roast date\n2026-12-01', '2026-12-01'],
    ['焙煎日 2026年12月1日', '2026-12-01'],
    ['Freshly roasted on 20 Nov 2026 in Singapore', '2026-11-20'],
  ])('"%s"', (text, iso) => {
    expect(parse(text).fields.roast_date?.value).toBe(iso);
  });
  it('converts Thai Buddhist Era and Taiwanese Minguo years', () => {
    expect(parse('วันที่คั่ว 20/11/2569', 'TH').fields.roast_date?.value).toBe('2026-11-20');
    expect(parse('烘焙日期 115/11/20', 'TW').fields.roast_date?.value).toBe('2026-11-20');
  });
  it('asks when day and month could be either way round, the market order first', () => {
    const options = [{ iso: '2026-04-03', label: '3 April 2026' }, { iso: '2026-03-04', label: '4 March 2026' }];
    expect(parse('Roasted on 03/04/2026')).toMatchObject({ dateChoice: { evidence: '03/04/2026', options }, fields: {} });
    expect(parse('Roasted on 03/04/2026', 'US').dateChoice?.options).toEqual([options[1], options[0]]);
  });
  it('does not ask when only one reading is possible', () => {
    // On 15 June, 3 September is still to come, so 03/09 can only be 9 March.
    const inJune = parseLabel('Roasted on 03/09/2026', { today: '2026-06-15' });
    expect(inJune).toMatchObject({ dateChoice: null, fields: { roast_date: { value: '2026-03-09' } } });
    expect(parse('Roasted on 11/11/2026')).toMatchObject({ dateChoice: null, fields: { roast_date: { value: '2026-11-11' } } });
    // Neither reading is possible.
    expect(parse('Roasted on 02/10/2027')).toMatchObject({ dateChoice: null, dateProblem: expect.stringMatching(/future/) });
    expect(parse('Roasted on 10/12/2025')).toMatchObject({ dateChoice: null, dateProblem: expect.stringMatching(/365 days/) });
  });
  it('reads year-first dates in Japan', () => {
    expect(parse('焙煎日 26/11/05', 'JP').fields.roast_date?.value).toBe('2026-11-05');
  });
  it('assumes the latest possible year when none is printed, and says so', () => {
    expect(parse('Roasted 5 Dec').fields.roast_date).toMatchObject({ value: '2026-12-05', evidence: '5 Dec (no year printed)' });
    expect(parse('Roasted 28 Dec').fields.roast_date?.value).toBe('2025-12-28');
  });
  it('asks when a date without a year could be either way round', () => {
    expect(parse('Roasted 05/12')).toMatchObject({ dateChoice: { options: [{ iso: '2026-12-05' }, { iso: '2026-05-12' }] }, fields: {} });
    expect(parse('Roasted 05/12', 'US').dateChoice?.options[0].iso).toBe('2026-05-12');
    expect(parse('Roast date: 20/11').fields.roast_date).toMatchObject({ value: '2026-11-20', confidence: 0.7 });
  });
  it.each(['Roasted on a 1.5 kg roaster', 'Freshly roasted. 1/2 kg', 'Roasted 1.5 kg at a time', 'Roasted 24/7 in Singapore', 'Roasted 24/7'])('finds no date in "%s"', (text) => {
    expect(parse(text)).toMatchObject({ dateChoice: null, dateProblem: null });
    expect(parse(text).fields.roast_date).toBeUndefined();
  });
  it('does not take the best-before line for an empty roast date', () => {
    const march = parseLabel('Roast date:\nBest before 01/08/2027', { today: '2027-03-10' });
    expect(march).toMatchObject({ dateChoice: null, dateProblem: null, fields: { best_before: { value: '01/08/2027' } } });
    expect(march.fields.roast_date).toBeUndefined();
    expect(parse('Roast date:\nBest before 01/12/2026')).toMatchObject({ dateChoice: null, dateProblem: null });
    expect(parse('Best before:\nRoasted 20/11/2026').fields).toEqual({ roast_date: expect.objectContaining({ value: '2026-11-20' }) });
  });
  it('never uses best before', () => {
    const r = parse('Best before 20/11/2026');
    expect(r.fields.roast_date).toBeUndefined();
    expect(r.fields.best_before?.value).toBe('20/11/2026');
    expect(parse('Roasted 20/11/2026 Best before 20/05/2027').fields).toMatchObject({ roast_date: { value: '2026-11-20' }, best_before: { value: '20/05/2027' } });
    expect(parse('Best before 20/05/2027\nRoasted 20/11/2026').fields.roast_date?.value).toBe('2026-11-20');
  });
  it('rejects dates in the future or over a year old', () => {
    expect(parse('Roasted on 25/12/2026')).toMatchObject({ dateProblem: 'Found "25/12/2026" as the roast date, but 25 December 2026 is in the future.' });
    expect(roastDateProblem('2025-12-22', today)).toBeNull(); // exactly 365 days
    expect(roastDateProblem('2025-12-21', today)).toMatch(/more than 365/);
    expect(roastDateProblem(today, today)).toBeNull();
  });
});

describe('altitude', () => {
  it.each([
    ['1,950-2,200 masl', 1950, 2200],
    ['Altitude: 1800', 1800, 1800],
    ['Elevation 1500 - 1800 m', 1500, 1800],
    ['2000m', 2000, 2000],
    ['6,500 ft', 1981, 1981],
    ['Altitude: 5,900-6,500 feet', 1798, 1981],
    ['海拔 1900米', 1900, 1900],
    ['1900 m.a.s.l.', 1900, 1900],
  ])('"%s"', (text, min, max) => {
    expect(parse(text).fields.altitude?.value).toEqual({ min, max });
  });
  it('leaves other numbers alone', () => {
    expect(parse('Roasted 2026, 250 g, 100 m from the MRT').fields.altitude).toBeUndefined();
  });
});

describe('origin, species and the rest', () => {
  it('matches the origin list', () => {
    expect(parse('Ethiopia Yirgacheffe').fields.origin?.value).toBe('Ethiopia');
    expect(parse('Sumatra Mandheling, Indonesia').fields.origin?.value).toBe('Indonesia (Sumatra)');
    expect(parse('China, Yunnan').fields.origin?.value).toBe('China (Yunnan)');
    expect(parse('Brazil and Colombia').fields.origin?.value).toBe(BLEND);
  });
  it('does not take a variety for an origin', () => {
    expect(parse('Costa Rica\nVariety: Java').fields).toMatchObject({ origin: { value: 'Costa Rica' }, variety: { value: 'Java' } });
  });
  it('needs the species to tell the two Vietnams apart', () => {
    expect(parse('Vietnam 100% robusta').fields).toMatchObject({ origin: { value: 'Vietnam (robusta)' }, species: { value: ['robusta'] } });
    expect(parse('Vietnam').fields.origin).toBeUndefined();
    expect(parse('Vietnam').ignored).toEqual(['"Vietnam": pick which kind in the Origin list']);
  });
  it('does not take the roaster\'s country for the origin', () => {
    expect(parse('Kenya AA\nRoasted in Thailand').fields.origin?.value).toBe('Kenya');
  });
  it('reads decaf, and its methods only near the word', () => {
    expect(parse('Swiss Water').fields.decaf?.value).toBe(true);
    expect(parse('Decaf, EA process').fields.decaf?.value).toBe(true);
    expect(parse('Sugarcane, plum').fields.decaf).toBeUndefined();
  });
  it('reads variety, notes, weight and use', () => {
    const { fields } = parse('Variety: Heirloom, 74110\nTasting notes: jasmine, bergamot,\npeach\nNet 0.25 kg\nFilter roast');
    expect(fields).toMatchObject({
      variety: { value: 'Heirloom, 74110' }, tasting_notes: { value: 'jasmine, bergamot, peach' },
      weight_g: { value: 250 }, intended_use: { value: 'filter' },
    });
    expect(parse('15 g coffee, 250 g water\n200g').fields.weight_g?.value).toBe(200);
  });
  it('keeps roasted nuts in the notes, but not a roast date', () => {
    expect(parse('Notes: caramel, roasted almond, light florals\nRoast: Medium').fields).toMatchObject({ tasting_notes: { value: 'caramel, roasted almond, light florals' }, roast_class: { value: 'medium' } });
    expect(parse('Notes: caramel, plum Roasted 20/11/2026').fields).toMatchObject({ tasting_notes: { value: 'caramel, plum' }, roast_date: { value: '2026-11-20' } });
  });
  it('warns about Nanyang kopi roasts', () => {
    expect(parse('Traditional kopi, butter roast').warnings).toHaveLength(1);
    expect(parse('Kopi Liberika').warnings).toHaveLength(0);
  });
});

it('reads a whole bag', () => {
  const text = `NYLON-STYLE COFFEE
ETHIOPIA KOCHERE
Region Yirgacheffe
Variety: Heirloom
Process: Washed
Altitude: 1,950 - 2,200 masl
Tasting notes: Jasmine, bergamot, honey
Light roast
Roasted on 9 Dec 2026
Best before: 9 Jun 2027
250g
Store in a cool, dark place. Heat-sealed bag with one-way valve.`;
  const r = parse(text);
  expect(Object.fromEntries(Object.entries(r.fields).map(([k, v]) => [k, v.value]))).toEqual({
    roaster: 'Nylon-Style Coffee', region: 'Yirgacheffe', tasting_notes: 'Jasmine, bergamot, honey', roast_class: 'light', process: 'washed', best_before: '9 Jun 2027', roast_date: '2026-12-09',
    altitude: { min: 1950, max: 2200 }, origin: 'Ethiopia', variety: 'Heirloom', weight_g: 250,
  });
  expect(r.ignored).toEqual(['"dark" in "cool, dark place": not a roast level']);
});

describe('the tasting-note hint', () => {
  it('names the roast level most notes point to', () => {
    expect(roastFromNotes('Jasmine, bergamot, caramel')).toBe('light');
    expect(roastFromNotes('dark chocolate, walnut')).toBe('medium_dark');
  });
  it('stays quiet on a tie or unknown notes', () => {
    expect(roastFromNotes('jasmine, caramel')).toBeNull();
    expect(roastFromNotes('delicious')).toBeNull();
    expect(roastFromNotes('rosehip')).toBeNull(); // not "rose"
  });
});

describe('names and places', () => {
  const answer = 'Roaster: Paper Boat Roasters\nCoffee: Kochere\nCountry: Ethiopia\nRegion: Yirgacheffe\nProducer: Dumerso station\nProcess: Washed';
  it('reads labelled ones', () => {
    const { fields } = parse(answer);
    expect(fields.roaster).toMatchObject({ value: 'Paper Boat Roasters', confidence: 0.9 });
    expect(fields.coffee_name).toMatchObject({ value: 'Kochere', confidence: 0.9 });
    expect(fields.region?.value).toBe('Yirgacheffe');
    expect(fields.producer?.value).toBe('Dumerso station');
    expect(fields.origin?.value).toBe('Ethiopia');
    expect(fields.process?.value).toBe('washed');
  });
  it.each([
    ['PAPER BOAT ROASTERS\nKochere\nWashed', 'Paper Boat Roasters', 0.7],
    ['Kochere\nSaltwind Coffee Co.\nWashed', 'Saltwind Coffee Co.', 0.7],
    ['LOW TIDE COFFEE\nFinca El Mirador', 'Low Tide Coffee', 0.5],
    ['Roasted by Harbour Lane\nWashed', 'Harbour Lane', 0.9],
    ['山谷咖啡\n云南保山', '山谷咖啡', 0.5],
  ])('knows a roaster by its words: %j', (text, value, confidence) => expect(parse(text).fields.roaster).toMatchObject({ value, confidence }));
  it.each(['Specialty Coffee', 'SINGLE ORIGIN COFFEE', 'Filter coffee', 'Whole bean coffee', 'We roast coffee', 'Freshly roasted coffee', 'Our roasters pick every lot with care and love'])('"%s" is no roaster', (text) =>
    expect(parse(`${text}\nWashed`).fields.roaster).toBeUndefined());
  it.each([
    ['Yirgacheffe, Ethiopia', 'Yirgacheffe'],
    ['Guatemala, Huehuetenango', 'Huehuetenango'],
    ['Colombia - Huila - Pitalito', 'Huila - Pitalito'],
    ['Region: Nyeri, Kenya', 'Nyeri'],
    ['GUJI NATURAL', 'Guji'],
  ])('reads the region in "%s"', (text, region) => expect(parse(text).fields.region?.value).toBe(region));
  it.each(['Ethiopia, 2000-2200 masl', 'Brazil + Colombia', 'Ethiopia, washed', 'Kenya, SL28', 'Ethiopia, light roast', '| Time | Water |', '- Sweet and juicy'])('finds no region in "%s"', (text) => expect(parse(text).fields.region).toBeUndefined());
  it('works out the country from a region everybody knows', () => {
    expect(parse('Yirgacheffe Kochere').fields.origin?.value).toBe('Ethiopia');
    expect(parse('Mandheling').fields.origin?.value).toBe('Indonesia (Sumatra)');
    expect(parse('云南保山').fields.origin?.value).toBe('China (Yunnan)');
    expect(parse('インドネシア スマトラ').fields.origin?.value).toBe('Indonesia (Sumatra)');
  });
  it.each([
    ['SALTWIND\nCOFFEE ROASTERS\nKochere', 'Saltwind Coffee Roasters'],
    ['ETHIOPIA KOCHERE\nSPECIALTY COFFEE ROASTERS', undefined], // the coffee, not the roaster
    ['Roasted by hand in small batches', undefined],
    ['Roasted by Harbour Lane in Singapore', 'Harbour Lane'],
    ['Life begins after coffee', undefined],
    ['Medium Dark Coffee', undefined],
    ['Kenya Nyeri Coffee', undefined],
  ])('names the roaster in %j as %j', (text, roaster) => expect(parse(text).fields.roaster?.value).toBe(roaster));
  it.each(['Coffee: 15 g\nWater: 250 g', 'Coffee: unknown', 'Region:\nProducer: Dumerso', 'Region: not printed', 'Farm fresh coffee'])('finds no coffee name or region in %j', (text) => {
    const { fields } = parse(text);
    expect([fields.coffee_name, fields.region]).toEqual([undefined, undefined]);
  });
  it('does not take a word in the roaster\'s name for the roast level', () => {
    expect(parse('DARK SIDE COFFEE ROASTERS\nRoast: Medium').fields).toMatchObject({ roaster: { value: 'Dark Side Coffee Roasters' }, roast_class: { value: 'medium' } });
    expect(parse('Light House Coffee Roasters').fields.roast_class).toBeUndefined();
  });
  it('writes capitals as names, but keeps grades and numbers', () => {
    expect(['PAPER BOAT ROASTERS', 'NYERI AA', 'SL28', 'O\u2019BRIEN CO.', 'Finca El Mirador', '山谷咖啡'].map(nameCase)).toEqual(['Paper Boat Roasters', 'Nyeri AA', 'SL28', 'O\u2019brien Co.', 'Finca El Mirador', '山谷咖啡']);
  });
  it('leaves flavours whole when they hold a word that is also a label', () => {
    expect(parse('Tasting notes: jasmine, coffee blossom, honey').fields.tasting_notes?.value).toBe('jasmine, coffee blossom, honey');
  });
});

describe('what a photo or a chat app leaves unsure', () => {
  it('takes (?) for a value the writer was not sure of', () => {
    expect(parse('Process: Washed (?)\nVariety: SL28').fields).toMatchObject({ process: { value: 'washed', confidence: 0.4 }, variety: { value: 'SL28', confidence: 0.9 } });
    expect(parse('Coffee: Kochere (?)').fields.coffee_name).toMatchObject({ value: 'Kochere', confidence: 0.4 });
  });
  it('stays sure of what another line says too', () => {
    const { fields } = parse('Coffee: Guji Natural (?)\nGUJI NATURAL\nEthiopia, 2000-2200 masl\nRoast: light (?)\nLight roast');
    expect(fields).toMatchObject({ coffee_name: { confidence: 0.4 }, region: { value: 'Guji', confidence: 0.7 }, origin: { value: 'Ethiopia', confidence: 0.7 } });
    expect(fields.roast_class).toMatchObject({ value: 'light', guessing: false });
    expect(parse('Coffee: Guji Natural (?)').fields).toMatchObject({ region: { value: 'Guji', confidence: 0.4 } });
  });
  it.each(['250g - light', '250g-light', 'LIGHT', 'Kochere\nLight\n250 g'])('reads a roast level that stands alone: %j', (text) => expect(parse(text).fields.roast_class).toMatchObject({ value: 'light', confidence: 0.5 }));
  it.each(['Body\nMedium', 'GRIND SIZE\nMedium', 'Acidity: Light'])('takes no roast level from %j', (text) => expect(parse(text).fields.roast_class).toBeUndefined());
  it('leaves a printed scale alone', () => expect(parse('LIGHT\nMEDIUM\nDARK').fields.roast_class).toBeUndefined());
  it('takes a date without a label for the roast date, and says it is not sure', () => {
    expect(parse('Washed\n12.12.2026').fields.roast_date).toMatchObject({ value: '2026-12-12', confidence: 0.5, evidence: '12.12.2026' });
    expect(parse('熔煎日:2026年12月10日\n賞味期限:2027年6月10日', 'JP').fields.roast_date).toMatchObject({ value: '2026-12-10', confidence: 0.5 });
    expect(parse('Washed\n05.12.2026').dateChoice?.options.map((o) => o.iso)).toEqual(['2026-12-05', '2026-05-12']);
  });
  it.each(['Best before 12.12.2026', 'Best before\n12.12.2026', 'Roast date:\nBest before 01/12/2026', 'Washed\n12.12.2027', 'Washed\n12.12.2026\n10.12.2026'])('finds no roast date in %j', (text) => {
    expect(parse(text).fields.roast_date).toBeUndefined();
    expect(parse(text).dateChoice).toBeNull();
  });
});

describe('an answer from a chat app', () => {
  const ANSWER = `Roaster: Paper Boat Roasters
Coffee: Kochere
Country: Ethiopia
Region: Yirgacheffe
Producer: Hama washing station
Variety: Heirloom
Process: Washed
Roast: Light
Roast date: 2026-12-12
Best before: 2027-06-12
Weight: 250 g
Tasting notes: peach, jasmine, black tea`;
  const lines = ANSWER.split('\n');
  const bold = lines.map((l) => l.replace(/^([^:]+):/, '**$1:**'));

  it.each([
    ['bold names', bold.join('  \n')],
    ['a list', bold.map((l) => `- ${l}`).join('\n')],
    ['a box', `\`\`\`\n${ANSWER}\n\`\`\``],
    ['words around it', `Here is what the bag says:\n\n${ANSWER}\n\nThe bottom of the label is hard to read, so please check the date.`],
    ['a table', `| Field | On the bag |\n|---|---|\n${lines.map((l) => `| ${l.replace(': ', ' | ')} |`).join('\n')}`],
  ])('is read the same with %s', (_, text) => {
    const values = (t: string) => Object.fromEntries(Object.entries(parse(t).fields).map(([name, field]) => [name, field.value]));
    expect(values(text)).toEqual(values(ANSWER));
    expect(Object.keys(values(ANSWER))).toHaveLength(12);
  });
  it('says nothing in a line that says nothing', () => {
    expect(parse('Roaster: not printed\nCoffee: unknown\nCountry: -\nRegion: n/a\nProducer: none\nVariety: not visible\nProcess: not stated\nRoast: not given\nTasting notes: not printed\nRoast date: not visible').fields).toEqual({});
    expect(parse('Variety: (not printed)\nProducer: Not given.\nTasting notes: not visible in the photo\nBest before: n/a').fields).toEqual({});
    expect(parse('Roaster: <as printed>\nVariety: <its name>\nRoast: <light or dark>\nWeight: <grams> g').fields).toEqual({});
  });
  it('takes no other line for one that was left empty', () => {
    const { fields } = parse('Region:\nProducer:\nVariety:\nProcess: Washed\nTasting notes:\nBest before:\nWeight: 250 g');
    expect(Object.keys(fields).sort()).toEqual(['process', 'weight_g']);
  });
});

describe('more ways to print it', () => {
  it.each([
    ['Yellow honey, Caturra & Catuai', 'honey'],
    ['精製方法：スマトラ式', 'wet_hulled'],
    ['ウォッシュト', 'washed'],
    ['Process: Anaerobic natural', 'experimental'],
  ])('process in "%s"', (text, process) => expect(parse(text).fields.process?.value).toBe(process));
  it('Chinese weights and flavours', () => {
    expect(parse('净含量：227克').fields.weight_g?.value).toBe(227);
    expect(parse('风味：橙子、红茶、焦糖').fields.tasting_notes?.value).toBe('橙子、红茶、焦糖');
  });
  it('"Decaf: no" is no decaf', () => {
    expect(parse('Decaf: no').fields.decaf).toBeUndefined();
    expect(parse('Decaf: yes').fields.decaf?.value).toBe(true);
  });
  it('what it is sold for', () => expect(parse('Sold for: espresso').fields.intended_use?.value).toBe('espresso'));
});

describe('a recipe on the bag', () => {
  const BAG = 'PAPER BOAT ROASTERS\nKochere\nEthiopia\nProcess: Washed\nRoasted on 12 Dec 2026\n250 g';
  it('is read along with the rest', () => {
    const { fields } = parse(`${BAG}\nEspresso: 18 g in, 42 g out, 28-32 s, 93 °C\nFilter: 15 g, 250 g, 94 °C, 2:45-3:15`);
    expect(parseRecipes(fields.roaster_recipe!.value)).toMatchObject([{ kind: 'espresso', dose_g: 18, out_g: 42, time_s: [28, 32], temp_c: 93 }, { kind: 'filter', dose_g: 15, out_g: 250, time_s: [165, 195] }]);
    expect(fields.roaster_recipe!.evidence).toBe('18 g to 42 g, 28-32 s, 93 °C; 15 g to 250 g, 2:45-3:15, 94 °C');
    const { roaster_recipe: _, ...others } = fields;
    expect(others).toEqual(parse(BAG).fields);
    expect(others).toMatchObject({ process: { value: 'washed' }, weight_g: { value: 250 } });
  });
  it('in this app\'s own form leaves the other fields alone', () => {
    const { fields } = parse(`Roaster: Paper Boat Roasters\nCoffee: Kochere\nCountry: Ethiopia\nProcess: Washed\nRoast level: light\nRoast date: 2026-12-12\nWeight: 200 g\n\n${[v60Found, espressoFound, { ...switchFound, grinder: 'Comandante C40', grind: '26 clicks', notes: 'Sweet and light, honey' }].map(recipeText).join('\n\n')}`);
    expect(fields).toMatchObject({
      roaster: { value: 'Paper Boat Roasters' }, coffee_name: { value: 'Kochere' }, origin: { value: 'Ethiopia' }, process: { value: 'washed' }, roast_class: { value: 'light' }, roast_date: { value: '2026-12-12' }, weight_g: { value: 200 },
    });
    expect(parseRecipes(fields.roaster_recipe!.value)).toHaveLength(3);
    expect(fields.tasting_notes).toBeUndefined();
  });
  it('alone doesn\'t give the coffee a name or a weight', () => {
    const only = (text: string) => expect(Object.keys(parse(text).fields), text).toEqual(['roaster_recipe']);
    only(recipeText(v60Found));
    only('Brew guide\nCoffee: 15 g\nWater: 250 g\nTemperature: 94 °C\nTime: 3:00');
    only('Filter: 15 g, 250 g, 94 °C');
    only('Hario V60\n15 g to 250 g at 94 °C\n0:00 pour to 50 g\n0:45 pour to 250 g');
  });
  it('is in doubt when one of its lines is', () => {
    expect(parse(`${BAG}\nRecipe: Filter\nCoffee: 15 g\nWater: 250 g (?)`).fields.roaster_recipe!.confidence).toBe(0.4);
    expect(parse(`${BAG}\nRecipe: Filter\nCoffee: 15 g\nWater: 250 g`).fields.roaster_recipe!.confidence).toBe(0.7);
    expect(parse(`${BAG}\nVariety: Heirloom (?)\nRecipe: Filter\nCoffee: 15 g\nWater: 250 g`).fields.roaster_recipe!.confidence).toBe(0.7);
  });
});
