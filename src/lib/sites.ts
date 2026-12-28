// Pages outside the app.
export const siteOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url);

interface About { kind: 'espresso' | 'filter'; roaster: string; coffee: string; country: string | null; typed: string }

// A search engine with the words filled in: what K typed, or else this coffee. K's own
// browser opens it, so nothing is sent before K taps.
export function webSearch({ kind, roaster, coffee, country, typed }: About): string {
  const about = typed.trim() || [roaster, coffee || country].filter(Boolean).join(' ');
  const more = [kind === 'espresso' ? 'espresso' : 'V60', 'recipe'].filter((w) => !about.toLowerCase().includes(w.toLowerCase()));
  return `https://www.google.com/search?q=${encodeURIComponent([about, ...more].filter(Boolean).join(' '))}`;
}
