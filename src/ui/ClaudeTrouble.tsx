import { Link } from 'react-router';
import { SAYS, type ClaudeProblem } from '../claude/problem';
import { Banner, Technical } from './bits';

// What went wrong between the app, K's helper and Claude, and where to put it right.
// here: K is on the screen for that already.
export function ClaudeTrouble({ problem, here = false }: { problem: ClaudeProblem; here?: boolean }) {
  const { title, text } = SAYS[problem.why];
  return (
    <Banner tone="warn">
      <strong>{title}</strong>
      <span>{text}</span>
      {!here && (problem.why === 'address' || problem.why === 'passcode') && <Link className="button small" to="/settings/claude">Open its settings</Link>}
      {problem.message && <Technical error={problem} />}
    </Banner>
  );
}
