import { range, sentence, STRENGTH_ENDS } from '../app/words';
import { defaultRules } from '../engine';
import { Sheet } from './Sheet';

const { help_table, serve } = defaultRules.tasting;

// The help table from docs/knowledge-bank/10-tasting-and-feedback.md.
export function TasteTable() {
  return (
    <dl className="taste-help">
      {help_table.map((row) => (
        <div key={row.label}><dt>{row.label}</dt><dd><strong>{row.when}.</strong> {row.feel}.</dd></div>
      ))}
    </dl>
  );
}

export function TasteHelp({ drink, open, onClose }: { drink: 'espresso' | 'coffee'; open: boolean; onClose: () => void }) {
  return (
    <Sheet title="What do these mean?" open={open} onClose={onClose}>
      <p>Stir the {drink} and let it cool to about {sentence(range(serve.temp_c, '°C'))} first. Then ask when you notice the taste, because sour comes early and bitter comes late.</p>
      <TasteTable />
      <p>Strength is separate: {STRENGTH_ENDS.map((e) => `${e.label.toLowerCase()} is ${e.cue}`).join(', ')}. A cup can be strong and still sour.</p>
    </Sheet>
  );
}
