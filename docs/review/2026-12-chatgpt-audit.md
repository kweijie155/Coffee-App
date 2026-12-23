# ChatGPT audit: what was checked, fixed and left out

K pasted an audit of the app written by ChatGPT on 23 December 2026. It was about commit 14183bc, which was still the live version, so nothing in it was out of date. Every finding was tried on that version first, in the tests and in a browser with made-up coffees, before anything was changed.

## Findings

| # | Finding | On 14183bc | Decision |
|---|---|---|---|
| 1 | A first drip or brew time K cleared comes back on resume | Confirmed | Fixed. The timer writes a time into the form only when it measures one |
| 2 | A log typed by hand isn't offered again when only a used setting was changed, and a new start replaces it | Confirmed for all 12 fields | Fixed. Any edit counts, and starting another one asks first. That also covers a timed one that isn't saved |
| 3 | A resumed log takes the basket, puck screen, paper, room, freezer and open date from the settings at save time | Confirmed. A typed log also took the date it was saved, so it could land after a gear change | Fixed. The gear and the beans are kept from Pull shot or Start brew. The date is when the timer started, or when K chose to type the time |
| 4 | Reading the process depends on the order of the label's lines | Confirmed | Fixed for every label with a process line. An experimental step wins, and two others that disagree are left for K to pick. See the review below for labels without one |
| A | An unsaved shot survives an import that replaced its log | Confirmed | Fixed. It goes only after the import worked, and the import check warns first |
| B | A failed save leaves the button dead | Confirmed in all three forms. Nothing was half saved | Fixed. A message, everything kept, and Save works again |
| C | An unreadable export date is accepted, and an incomplete draft breaks a screen | Confirmed | Fixed. The file is refused, and such a draft is ignored |

One suggestion was not followed as written. The audit wanted the Save button switched on again after every save. After a save that worked, that would keep the finished shot as a draft once more, so it only happens after one that failed.

## Wording

Done: what a recipe needs on Add a bag, "at least one" at Species, the taste check mentioned before the setup starts, a flush box that no longer says the seconds twice, and error messages that say what to do, with the technical text under Details.

Left out, both optional in the audit: keeping a half-filled bag form, and a filter on History.

The points the audit itself rejected were not touched.

## Independent review

A second reviewer (a separate Claude agent that had no part in the fixes) got the code and was asked to prove it wrong. They ran both versions in a browser, shuffled 6,000 made-up labels, and undid 17 pieces of the change to see whether a test noticed. No blocker. Their points, each checked before it was accepted:

| Point | Decision |
|---|---|
| "Infused", "yeast" and "lactic" gave no warning, and two processes on one line or without a process line were still taken in order | Accepted and fixed |
| "Drying process: Sun dried" now contradicted "Process: Washed" | Accepted. New rule `drying_not_process` in `bean_glossary.json`, tagged heuristic |
| The messages about two processes contradicted each other | Accepted and fixed |
| A process word could run on into the next line | Accepted. Process lines are read on their own |
| A log typed after the timer screen stayed open overnight got yesterday's date | Accepted, it was new in this change. The date is now when K chose to type the time |
| A draft typed on the live version got the date it was saved | Accepted. It takes the date of its recipe |
| Without an open bag, Today didn't offer the unsaved shot | Accepted, though older than this change |
| Three sentences that were unclear | Accepted and rewritten |
| Phone storage that refuses a write could still leave the button dead after a bag was saved | Accepted |
| 11 of the 17 undone pieces went unnoticed | Partly. How drafts are made moved into tested code. The screens themselves (the question before replacing, the messages) are checked in a browser, not by `npm test`, because the project has no tests for screens |
| An update between "Keep timing" and "Lever down" loses the first drip | Left. It can happen once, in those few seconds, and K sees the field is empty |
| A draft or backup damaged by hand in other ways can still break a form | Left. The app never writes one |

**Still open:** a label without a process line. There, how close a word is to "process" decides whether it counts, which is the knowledge bank's own rule, so the layout of the label can still matter. In a last shuffle of 1,632 labels the process changed with the order in 60. None of those had a process line, and in none did the app fill in washed for one order and natural or honey for another without a warning.

## Not checked

Only a real iPhone can tell: opening offline after an update, when the update message shows, the screen staying on, cancelling the share sheet, the feel of the grinder ring and the vibration, and VoiceOver.
