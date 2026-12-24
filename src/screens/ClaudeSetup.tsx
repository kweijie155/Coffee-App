import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { helperAddress, tryHelper, type Helper } from '../claude/helper';
import { ClaudeProblem } from '../claude/problem';
import { useHelper, useHelperDraft, type MyHelper } from '../claude/useHelper';
import { CLAUDE_KEYS, CLAUDE_LIMIT, HELPER_DEPLOY, HELPER_GUIDE } from '../config';
import { Field, Heading, Page } from '../ui/bits';
import { ClaudeTrouble } from '../ui/ClaudeTrouble';
import { Icon, type IconName } from '../ui/Icon';
import { Relay } from '../ui/Scenes';
import { Steps } from '../ui/Steps';

const PASSCODE_MIN = 12; // the helper takes nothing shorter

// One tap to Claude, by way of a small program on K's own Cloudflare account (the
// helper folder). It has the key to Claude, the app has only its address and a passcode.
export function ClaudeSetup() {
  const [helper, setHelper] = useHelper();
  const [justNow, setJustNow] = useState(false);
  function works(next: MyHelper) {
    setJustNow(true);
    setHelper(next);
    document.getElementById('root')!.scrollTo({ top: 0 });
  }
  return (
    <Page title="One tap to Claude" back>
      {helper ? <Connected helper={helper} tried={justNow} onChange={works} onForget={() => { setJustNow(false); setHelper(null); }} /> : <SetUp onWorks={works} />}
    </Page>
  );
}

function SetUp({ onWorks }: { onWorks: (helper: MyHelper) => void }) {
  const [draft, setDraft] = useHelperDraft();
  const { trying, form } = useConnect(draft, setDraft, (helper) => { setDraft(null); onWorks(helper); });
  return (
    <section className="card">
      <Relay busy={trying} />
      <p>Claude can read a bag that your phone can't, and look for recipes on the web. You can always ask it in the Claude app yourself. With a helper of your own, one tap does it.</p>
      <ul className="points">
        <Point icon="lock">The helper is a small program on your own Cloudflare account, which is free. It keeps your key to Claude, so this app never sees it.</Point>
        <Point icon="coin">Each question is paid from your own account at Claude. You can set a monthly limit there.</Point>
      </ul>
      <div className="once"><p>You do this once, and it's easiest on a computer.</p><Out to={HELPER_GUIDE}>Every step explained</Out></div>
      <Steps at={-1} titled>
        <>
          <h2>Get a key to Claude</h2>
          <p>In the Claude Console, add some credit and create a key. Where it says Scope, pick a workspace. The key is shown only once, so keep that page open.</p>
          <div className="buttons"><Out button to={CLAUDE_KEYS}>Claude Console</Out><Out button to={CLAUDE_LIMIT}>Monthly limit</Out></div>
        </>
        <>
          <h2>Put the helper on Cloudflare</h2>
          <p>The form there asks for your key, and for this passcode.</p>
          {form.passcode}
          <div className="buttons"><Out button to={HELPER_DEPLOY}>Open Cloudflare</Out></div>
        </>
        <>
          <h2>Connect it</h2>
          <p>When it's done, Cloudflare shows the address of your helper.</p>
          {form.rest}
        </>
      </Steps>
    </section>
  );
}

function Connected({ helper, tried, onChange, onForget }: { helper: MyHelper; tried: boolean; onChange: (helper: MyHelper) => void; onForget: () => void }) {
  const [state, setState] = useState<'trying' | 'works' | ClaudeProblem>(tried ? 'works' : 'trying');
  const [draft, setDraft] = useState<Helper>(helper);
  const { trying, form } = useConnect(draft, setDraft, (next) => { setState('works'); onChange(next); });

  async function check() {
    setState('trying');
    try {
      const model = await tryHelper(helper);
      setState('works');
      if (model !== helper.model) onChange({ ...helper, model });
    } catch (e) {
      setState(ClaudeProblem.from(e));
    }
  }
  const first = useRef(check);
  useEffect(() => { if (!tried) void first.current(); }, [tried]);
  const says = trying || state === 'trying' ? 'Trying it' : state === 'works' ? 'It works.' : null;

  function forget() {
    if (window.confirm('Forget your helper? To connect it again, you need its address and its passcode.')) onForget();
  }
  return (
    <>
      <section className="card">
        <Relay busy={says === 'Trying it'} works={says === 'It works.'} />
        <p role="status">{says && <strong>{says}</strong>}{says === 'It works.' && ` ${helper.model} answers.`}</p>
        {state instanceof ClaudeProblem && !trying && <><ClaudeTrouble problem={state} here /><div className="buttons"><button type="button" className="button small" onClick={() => void check()}>Try again</button></div></>}
      </section>
      <section className="card">
        <Heading icon="chat">What one tap does</Heading>
        <ul className="points">
          <Point icon="camera">Add a bag with a photo. If something in it is wrong, tap "Ask Claude to read it" under the photo.</Point>
          <Point icon="search">Open a coffee, then its recipes. Tap "Find a recipe" and "Search with Claude".</Point>
          <Point icon="coin">Each question is paid from your own account at Claude. <Out to={CLAUDE_LIMIT}>Set a monthly limit</Out></Point>
        </ul>
      </section>
      <details className="card">
        <summary>Its address and passcode</summary>
        {form.passcode}
        {form.rest}
        <div className="once"><p>You change the key, or which Claude answers, in Cloudflare.</p><Out to={HELPER_GUIDE}>How to do that</Out></div>
        <button type="button" className="link" onClick={forget}>Forget this helper</button>
      </details>
    </>
  );
}

// The two fields and the button that tries them
function useConnect(draft: Helper, setDraft: (draft: Helper) => void, onWorks: (helper: MyHelper) => void): { trying: boolean; form: { passcode: ReactNode; rest: ReactNode } } {
  const [trying, setTrying] = useState(false);
  const [trouble, setTrouble] = useState<ClaudeProblem | null>(null);
  const [asked, setAsked] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const address = helperAddress(draft.address);
  const passcode = draft.passcode.trim();
  const short = passcode.length < PASSCODE_MIN;

  async function connect(e: FormEvent) {
    e.preventDefault();
    setAsked(true);
    setTrouble(null);
    if (!address || short) return;
    setTrying(true);
    try {
      const model = await tryHelper({ address, passcode });
      onWorks({ address, passcode, model });
    } catch (problem) {
      setTrouble(ClaudeProblem.from(problem));
    }
    setTrying(false);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(passcode);
      setCopied(true);
    } catch {
      box.current?.select(); // the phone then offers to copy it
    }
  }
  const plain = { autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const;
  return {
    trying,
    form: {
      passcode: (
        <Field label="Passcode" error={asked && short ? `It needs at least ${PASSCODE_MIN} letters.` : undefined} mark={<button type="button" className="button small paste" onClick={() => void copy()}><Icon name="copy" />{copied ? 'Copied' : 'Copy'}</button>}>
          {(p) => <input {...p} {...plain} ref={box} type="text" className="secret" value={draft.passcode} onChange={(e) => { setCopied(false); setDraft({ ...draft, passcode: e.target.value }); }} />}
        </Field>
      ),
      rest: (
        <form onSubmit={(e) => void connect(e)}>
          <Field label="Address of your helper" hint="It ends in .workers.dev" error={asked && !address ? "This isn't an address. Copy the whole line, from https:// on." : undefined}>
            {(p) => <input {...p} {...plain} type="text" inputMode="url" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />}
          </Field>
          {trouble && <ClaudeTrouble problem={trouble} here />}
          <button type="submit" className="button primary" disabled={trying}>{trying ? 'Trying it' : 'Connect'}</button>
        </form>
      ),
    },
  };
}

const Point = ({ icon, children }: { icon: IconName; children: ReactNode }) => <li><Icon name={icon} /><span>{children}</span></li>;

// A link to a page outside the app
const Out = ({ to, button = false, children }: { to: string; button?: boolean; children: ReactNode }) => <a className={button ? 'button small' : 'link'} href={to} target="_blank" rel="noreferrer">{button && <Icon name="link" />}{children}</a>;
