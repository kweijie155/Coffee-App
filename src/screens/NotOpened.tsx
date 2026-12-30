import { Banner, Technical } from '../ui/bits';
import { ShutBook } from '../ui/Scenes';

// In place of the whole app while the phone doesn't give it what it saved (opens.ts).
// There is no menu, because no screen has anything to show. Deleting the app is what one
// tries with an app that doesn't work, and here it would take the data along (SPEC 3).
export function NotOpened({ error }: { error: Error }) {
  return (
    <main className="page no-tabs">
      <h1>Your saved coffees didn't open</h1>
      <ShutBook />
      <p>Your phone didn't let the app read them. The app hasn't deleted anything.</p>
      <button type="button" className="button primary" onClick={() => location.reload()}>Try again</button>
      <section className="card">
        <h2>If it stays like this</h2>
        <ol className="guide-list">
          <li>Close the app completely, then open it again.</li>
          <li>Restart your phone.</li>
          <li>If your phone is almost full, make some room.</li>
        </ol>
      </section>
      <Banner tone="warn"><span>Don't delete the app from your phone. You would lose everything since your last backup.</span></Banner>
      <Technical error={error} />
    </main>
  );
}
