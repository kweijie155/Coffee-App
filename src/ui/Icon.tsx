// One small set of line icons, all drawn on the same 24 by 24 grid.
const PATHS = {
  today: 'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm12 1h1.5a2.5 2.5 0 0 1 0 5H16M8 3v2m4-2v2',
  bags: 'M6 8h12l1 12H5L6 8Zm3 0V5h6v3M9 13h6',
  history: 'M12 7v5l3 2M4 12a8 8 0 1 0 2.5-5.8L4 8m0-4v4h4',
  settings: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5v5m-7 5v5',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
  next: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  less: 'M5 12h14',
  more: 'M12 5v14M5 12h14',
  espresso: 'M5 8h11v4.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 12.5V8Zm11 1.5h1.2a2.3 2.3 0 0 1 0 4.6h-1.5M4 20.5h13',
  sound: 'M4 10v4h3.5L12 18V6L7.5 10H4Zm11.5-.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10',
  mute: 'M4 10v4h3.5L12 18V6L7.5 10H4Zm12 0 4.5 4.5m0-4.5L16 14.5',
  filter: 'M4 5h16l-6 9v2h-4v-2L4 5Zm3.5 15.5h9M12 16v2',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
