# The helper: one tap to Claude

The coffee app can ask Claude to read a bag, or to look for recipes on the web. Asking Claude costs a little and needs a key, and a key must never be inside a web app: everyone who opens the app could read it.

So the key lives here, in a small program on your own Cloudflare account. The app sends its question to the helper with a passcode, the helper adds the key and passes the question on to Claude, and the answer comes back the same way. The helper stores nothing.

You don't need it. Without it the app reads bags on your phone, and you can ask Claude in the Claude app and paste the answer.

## What you need

- **A Claude Console account with some credit.** It is separate from the Claude app. If you have a Max, Ultra or Team plan, look on claude.ai (in a browser) under Settings > Billing > API credits first: those plans come with credit for this each month. Otherwise you buy credit, from $5.
- **A Cloudflare account.** The free plan should be enough.
- **Your GitHub account.** Cloudflare puts its own copy of this folder there.

It is easiest on a computer, with the coffee app open on your phone.

## Set it up

1. **Get a key to Claude.** Open [API keys](https://platform.claude.com/keys/api-keys) and choose **Create key**. If it offers other ways to connect first, choose **Somewhere else**. Then:
   - Name: anything, such as "coffee app".
   - Expires: when this date has passed, the app can't ask Claude any more until you make a new key. "Never" is fine, because you can delete the key at any time.
   - Scope: a workspace, such as Default. Not "Organization", because that kind of key doesn't work here.

   The key is shown only once, so leave the page open until step 4 is done.
2. **Set a monthly limit.** Open [Spend limits](https://platform.claude.com/spending/spend-limits) and set the most you want to pay in a month. When it is reached, Claude stops answering until the next month.
3. **Copy the passcode.** In the coffee app: Settings, Claude, **Set up**. The app made one up for you. It keeps others from using your credit.
4. **Put the helper on Cloudflare.**

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/kweijie155/Coffee-App/tree/main/helper)

   Sign in, and connect your GitHub account when it asks. Paste the key at `ANTHROPIC_API_KEY` and the passcode at `PASSCODE`. Leave the rest as it is and deploy.
5. **Connect the app.** When it is done, Cloudflare shows the address of your helper. It ends in `.workers.dev`. Type it into the coffee app and tap **Connect**. The app says "It works." when the address, the passcode and the key are all right. That check costs nothing.

## What it costs

You pay Claude for each question. Cloudflare costs nothing. The prices are Anthropic's, per million tokens (a token is about three quarters of a word), as of December 2026. The last two columns are estimates, not measurements: look at your first few questions in the Claude Console to see the real figure.

| `MODEL` | In / out | One bag | One search for recipes |
| --- | --- | --- | --- |
| `claude-opus-5-6` (set now) | $4 / $20 | about 6 cents | about 20 to 40 cents |
| `claude-sonnet-5-6` | $2 / $10 | about 3 cents | about 12 to 22 cents |
| `claude-haiku-5-5` | $0.10 / $0.50 | under 1 cent | about 4 to 6 cents |

All in US dollars. A search for recipes looks things up at most five times, at 1 cent each, whichever model does it. Opus is the most careful of the three, which matters most for small or curved print and for telling a good recipe from a bad one.

## Change something

In the [Cloudflare dashboard](https://dash.cloudflare.com), open your helper (`coffee-helper`), then Settings, **Variables and Secrets**.

- **Another Claude:** change `MODEL` to a name from the table.
- **Another key:** change `ANTHROPIC_API_KEY`, then delete the old key in the Claude Console.
- **Another passcode:** change `PASSCODE` (at least 12 characters), then change it in the app too, under Settings, Claude, "Its address and passcode".
- **The app has moved to another address:** change `APP_ADDRESS`. The helper only answers the app at this address.

When the helper itself gets better in this project, your copy stays as it is. To renew it, replace `src/index.ts` in the copy that Cloudflare made on your GitHub account. Cloudflare then deploys it again, and what you set above stays.

## Good to know

- **What is sent to Claude:** the photos you took of the bag. For recipes: what the app knows about the coffee (roaster, name, origin, process, roast, tasting notes) and which machine, basket, brewer and grinder you use. Never your shots, brews or notes.
- **What Anthropic keeps:** Claude Opus 5.6 only works when Anthropic may keep what is sent for 30 days.
- **A second Claude steps in** when a safety check stops the first one by mistake. That is switched on (`fallbacks` in `src/index.ts`). Haiku doesn't have it.
- **Your passcode stays on your phone** and isn't in the app's backup. On a new phone, connect again with the same address and passcode.
- **The most one question can cost** is limited in `src/index.ts`, at `LIMITS`.
- **If "Your helper doesn't answer" keeps coming back** although the address is right: Cloudflare's free plan allows 10 milliseconds of computing per question, and lets it go over now and then. In a test here, a question took 2 to 24 milliseconds (waiting for Claude doesn't count). Two large photos take the most, so try one.

## For whoever works on it

`src/index.ts` is the whole program. Its tests run with the app's: `npx vitest run helper` in the main folder. To run it on your own computer, put the two secrets in a file called `.dev.vars` (never commit it), then `npm install` and `npm run dev` in this folder.
