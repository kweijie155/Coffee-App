// Tasting notes as chips with a small drawing. Only for show: no recipe uses it.
export type FlavourName = 'flower' | 'citrus' | 'berry' | 'blueberry' | 'peach' | 'tropical' | 'apple' | 'grape' | 'chocolate' | 'nut' | 'caramel' | 'spice' | 'tea' | 'wood';
export interface Flavour { word: string; picture: FlavourName | null }

const WORDS: Record<FlavourName, string> = {
  flower: 'flower floral jasmine rose lavender honeysuckle hibiscus violet elderflower blossom chamomile',
  citrus: 'citrus lemon lime orange grapefruit bergamot mandarin tangerine clementine yuzu pomelo kumquat marmalade',
  berry: 'berry raspberry strawberry cherry cranberry redcurrant pomegranate',
  blueberry: 'blueberry blackberry blackcurrant boysenberry mulberry cassis',
  peach: 'peach apricot nectarine plum stone_fruit prune',
  tropical: 'tropical pineapple mango passionfruit passion_fruit lychee papaya guava banana coconut melon watermelon kiwi',
  apple: 'apple pear quince cider',
  grape: 'grape raisin wine winey fig date dried_fruit rum whisky whiskey brandy',
  chocolate: 'chocolate chocolatey cocoa cacao mocha brownie bittersweet',
  nut: 'nut nutty almond hazelnut walnut peanut pecan cashew macadamia pistachio praline marzipan nougat',
  caramel: 'caramel toffee honey molasses butterscotch sugar brown_sugar burnt_sugar panela syrup maple vanilla candy cream creamy butter buttery biscuit',
  spice: 'spice spicy cinnamon clove cardamom nutmeg ginger pepper anise liquorice licorice',
  tea: 'tea earl_grey herb herbal mint basil grass grassy lemongrass rooibos',
  wood: 'wood woody cedar oak tobacco leather smoke smoky roasty ash ashy charred earth earthy',
};
// The longest first, so that "black tea" is tea and "burnt sugar" is not smoke.
const KNOWN = (Object.entries(WORDS) as [FlavourName, string][])
  .flatMap(([picture, words]) => words.split(' ').map((w) => ({ picture, word: w.replace('_', ' ') })))
  .sort((a, b) => b.word.length - a.word.length)
  .map(({ picture, word }) => ({ picture, says: new RegExp(`(?<!\\p{L})(?:${word}(?:e?s)?${word.endsWith('y') ? `|${word.slice(0, -1)}ies` : ''})(?!\\p{L})`, 'u') }));

const LONGEST = 28; // more than this is a sentence, not a flavour

export function flavours(notes: string): Flavour[] {
  const parts = notes.split(/[,;/|\n•·&+]|\band\b|\.(?=\s|$)/i).map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (parts.some((p) => p.length > LONGEST)) return [];
  return [...new Set(parts)].map((p) => ({
    word: p[0].toUpperCase() + p.slice(1),
    picture: KNOWN.find(({ says }) => says.test(p))?.picture ?? null,
  }));
}
