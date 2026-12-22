import { Sheet } from './bits';

// The help table from docs/knowledge-bank/10-tasting-and-feedback.md.
const ROWS = [
  ['Sour', 'Right away, at the front of the mouth', 'Mouth-watering and lemony, with a short finish'],
  ['Salty, savoury or thin', 'Early', 'Brothy and hollow, with no sweetness'],
  ['Bitter', 'Late, after you swallow', 'Lingers at the back of the tongue'],
  ['Drying', 'During and after', 'A feeling, not a taste: dry, chalky gums, like tea steeped too long'],
  ['Vegetal', 'All the way through', 'Green and hay-like, or raw peanut. Grinding finer or coarser barely changes it'],
];

export function TasteHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet title="What do these mean?" open={open} onClose={onClose}>
      <p>Stir the espresso and let it cool a little first. Then ask when you notice the taste, because sour comes early and bitter comes late.</p>
      <dl className="taste-help">
        {ROWS.map(([name, when, feel]) => (
          <div key={name}><dt>{name}</dt><dd><strong>{when}.</strong> {feel}.</dd></div>
        ))}
      </dl>
      <p>Strength is separate: weak is watery, intense is thick and heavy. A shot can be strong and still sour.</p>
    </Sheet>
  );
}
