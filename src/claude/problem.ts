// What can go wrong between the app, K's helper and Claude, and the words for it.
import type { Why as FromHelper } from '../../helper/src/index';

export type Why = FromHelper
  | 'offline'
  | 'address' // nothing there, or not the helper
  | 'lost' // the connection, halfway
  | 'refused' | 'cut' | 'empty'; // the answer

export class ClaudeProblem extends Error {
  constructor(readonly why: Why, detail = '') { super(detail); }

  // Anything else that went wrong, as one of these
  static from(e: unknown): ClaudeProblem {
    return e instanceof ClaudeProblem ? e : new ClaudeProblem('claude', e instanceof Error ? e.message : String(e));
  }
}

export const SAYS: Record<Why, { title: string; text: string }> = {
  offline: { title: "You're offline.", text: 'Claude needs the internet.' },
  address: { title: "Your helper doesn't answer.", text: 'Check its address, and that it still runs in Cloudflare.' },
  lost: { title: 'The connection was lost.', text: 'Keep the app open until the answer is in.' },
  passcode: { title: "Your helper doesn't accept the passcode.", text: 'It has to be the same in the app and in Cloudflare.' },
  origin: { title: 'Your helper works for another address.', text: `In Cloudflare, set APP_ADDRESS to ${globalThis.location?.origin ?? 'the address of this app'}` },
  setup: { title: "Your helper isn't set up yet.", text: 'Something is missing in Cloudflare, under Variables and Secrets.' },
  key: { title: "Claude doesn't accept the key.", text: 'Make a new one in the Claude Console, and put it in Cloudflare.' },
  credit: { title: 'Your credit at Claude is used up.', text: 'Add some in the Claude Console, or raise your monthly limit there.' },
  busy: { title: 'Claude is too busy right now.', text: 'Try again in a minute.' },
  size: { title: 'This is too much to send.', text: 'Try it with fewer photos.' },
  question: { title: "Your helper doesn't understand the app.", text: 'It may be an older one. Deploy it again.' },
  refused: { title: 'Claude stopped before it was done.', text: "A safety check got in the way. It's rarely about the coffee, so try again." },
  cut: { title: 'The answer got too long and broke off.', text: 'Try again.' },
  empty: { title: 'Claude came back without an answer.', text: 'Try again.' },
  claude: { title: "Claude couldn't do this.", text: 'Try again, or ask in the Claude app.' },
};
