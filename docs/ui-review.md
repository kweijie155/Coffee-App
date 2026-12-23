# UI and UX review

22 December 2026, app version 0.1.0. This was step 1 of the polish pass: findings only.

**Update, step 2:** findings 1 to 13 are fixed. See [After the fixes](#after-the-fixes) for the results. Everything between here and that section describes the app before the fixes.

**Update, 23 December 2026:** the last three are done too, together with a second UI/UX review ([report](review/2026-12-uiux.md)).

- 14: the app now remembers espresso or filter and the drink for each bag, so changing to another bag takes 4 taps, or 5 with Machine on. There is no extra button beside Pull shot.
- 15: the big button after a shot is "See the next recipe", and Pull shot is one tap further. That one stays, because the grinder has to be turned to the new number first.
- 16: all small items are done. The blank moment while your data loads stays: it is too short to see.

## In short

The app's bones are good. You can start the shot timer in 2 taps, the timer stays right when the phone locks, everything works offline, and the text contrast passes in light and dark.

It falls short exactly where you use it: at the machine, mid-shot, with one busy hand. The biggest problem is that missing the first drip makes the app save the wrong shot time. I also found two plain bugs (3 and 8).

**To approve:** tell me "all", or the numbers you want. I suggest 1 to 13. Each fix says how big the job is.

| # | Finding | Impact | Job |
|---|---|---|---|
| 1 | Miss the first drip and the app saves the wrong shot time | High | Small |
| 2 | Dose, yield, time and preset are too small at arm's length | High | Medium |
| 3 | Bug: a screen can open part-way down, with the grind out of sight | High | Small |
| 4 | "Still fresh" and "Low confidence" are more than a screen down | High | Small |
| 5 | One stray tap on Cancel or Start again erases a running shot | High | Small |
| 6 | One stray tap on a tab erases a half-filled shot form | High | Small |
| 7 | The taste rows don't help a beginner tell sour from bitter | High | Medium |
| 8 | Bug: "Machine on" can take 15 seconds to react | High | Small |
| 9 | The yield has to be typed on the keyboard | Medium | Small |
| 10 | "In the window" and "past the window" look alike at a glance | Medium | Small |
| 11 | Long names hide which coffee you picked | Medium | Small |
| 12 | On a 360 px phone the taste rows turn into two long lists | Medium | Small |
| 13 | Large text: the stop button and the grind get cut off | Medium | Medium |
| 14 | Some controls sit out of thumb reach, and a full change takes 7 taps | Medium | Medium |
| 15 | An extra tap between one shot and the next | Low | Small |
| 16 | Small polish items | Low | Small |

## High impact

### 1. Miss the first drip and the app saves the wrong shot time

The big button means "Lever up", then "First drip", then "Lever down". If you miss the first drip, it still says "First drip" when you want to stop. Tap it at 28 seconds and the app records 28 as the first drip, and the clock keeps running.

In my test the shot was saved as 31.3 seconds instead of 28. That is outside the 25-30 second window, so the app can suggest the wrong next grind and learn from a wrong number. The way out is a small text link at the bottom of the screen.

![The big button records a first drip when you want to stop](screenshots/ui-review/missed-drip.jpg)

**Fix:** once the shot is running, the big button always stops it. "First drip" becomes a second, smaller button that you can ignore.

### 2. Dose, yield, time and preset are too small at arm's length

For easy reading, a character should fill about 20 to 22 arc minutes of your view ([handbook chapter](https://www.taylorfrancis.com/books/e/9781315098128/chapters/10.1201/b22361-52)). An arc minute is a way to measure how big something looks from where you stand. I worked it out for an iPhone 14 held 70 cm away.

| Number | Height on the phone | At 70 cm | Good enough? |
|---|---|---|---|
| Timer | 16 mm | 79 | Yes |
| Grind | 7.8 mm | 38 | Yes |
| "Stop at" yield and "Aim for" time, on the timer | 3.5 mm | 17 | No |
| Dose, yield, time | 3.1 mm | 15 | No |
| TCA preset | 2.5 mm | 12 | No |
| Flush instruction, taste words | about 2.2 mm | 11 | No |

The timer has a lot of empty space around the yield, which is the number you watch mid-shot.

![Today: what you see first, the warnings further down, and after a shot](screenshots/ui-review/today.jpg)

**Fix:** make dose, yield, time and preset about 36 px, up from 18 to 24. Make the yield the second biggest thing on the timer. Give the preset its own large number, and shorten the flush instruction to one bold line. The card needs rearranging to fit this.

### 3. Bug: a screen can open part-way down

A new screen can open at the point where the last one was scrolled. I scrolled the add-a-bag form 500 px down and tapped Save bag, and Today opened 500 px down with the grind out of sight. The same happened going from Next shot to Today (300 px) and from Today to Settings (500 px).

**Fix:** every new screen starts at the top.

### 4. "Still fresh" and "Low confidence" are more than a screen down

With the app on the Home Screen of an iPhone 14, about 640 px shows above the Pull shot button. "Still fresh" starts at 962 px and "Low confidence" at 1212 px. So you can pull a shot on day-old beans without seeing the warning. "Uncalibrated" does show at the top, next to the grind.

**Fix:** show all three as short tags at the top of the recipe. Tap one to read the reason.

### 5. One stray tap on Cancel or Start again erases a running shot

I tapped each at 15 seconds. The shot was gone, with no question and no way back. Both sit in the top corners, where a wet hand holding the phone can touch them. (Swiping back is safe: the app offers the shot again.)

**Fix:** keep the shot and show "Shot cancelled. Undo" for a few seconds. That is quicker than an "Are you sure?" question.

### 6. One stray tap on a tab erases a half-filled shot form

The tab bar sits 10 px below Save shot. I typed the time, yield and taste, tapped Bags, and came back. All three were gone. (A time from the timer is kept.)

**Fix:** save the answers as you give them, and hide the tab bar on this screen.

### 7. The taste rows don't help a beginner tell sour from bitter

These are the two "sliders". They are really two rows of five buttons, which is a good choice for wet hands. But:

- The two rows look the same, so "sour to bitter" and "weak to strong" are easy to mix up.
- What sour and bitter feel like is behind a link, "What do these mean?". A beginner needs it at the moment of choosing.
- The words are 15 px, and the buttons are only 4 px apart. 8 px is the usual advice.

![The taste rows on iPhone and on a small Android phone, and the help](screenshots/ui-review/shot-form.jpg)

**Fix:** put the two clues that are already in `tasting.json` under the ends of the row: "Right away, at the front of the mouth" under sour, and "Late, after you swallow" under bitter. Mark the middle as the goal, make the words and gaps bigger, and give strength a different look.

### 8. Bug: "Machine on" can take 15 seconds to react

The tap is saved at once, but the screen only redraws every 15 seconds. I measured 14.7 and 8.0 seconds. It looks broken, so you tap again.

A related trap: tap "Machine off" by mistake after 40 minutes, turn it back on, and the warm-up count starts again from 0.

**Fix:** redraw straight away, and offer Undo after "Machine off".

## Medium impact

### 9. The yield has to be typed on the keyboard

This is the slowest step with wet hands: tap the field, type two digits, close the keyboard.

**Fix:** add a "36 g, as planned" button, plus - and + buttons for 1 g steps. You still have to choose, so nothing is filled in for you. With fix 1 and this one, a full loop goes from 12 taps to 8.

### 10. "In the window" and "past the window" look alike at a glance

Words do say which is which, so colour is not the only signal. But the words are small, and without colour the two big numbers are the same grey (contrast 1.1 to 1).

![The timer in and past the window, with and without colour](screenshots/ui-review/timer-colour.jpg)

**Fix:** fill the whole background when the shot enters the window, change it again when it passes, and make the words bigger.

### 11. Long names hide which coffee you picked

The roaster comes first and the line is cut off. Two bags from the same long-named roaster look identical on Today.

![A long name, and 200% text on the recipe and the timer](screenshots/ui-review/names-and-large-text.jpg)

**Fix:** put the coffee name first, on up to two lines, with the roaster in smaller text below.

### 12. On a 360 px phone the taste rows turn into two long lists

The form grows from 2063 to 2481 px, and strength needs a scroll. Your iPhone is not affected, unless you use Display Zoom, which makes the screen narrower.

**Fix:** keep the five buttons side by side at 360 px, and use the list only on narrower screens.

### 13. Large text: the stop button and the grind get cut off

At 200% text nothing scrolls sideways and everything can be reached. But the grind is hidden behind Pull shot, and the bottom 67 px of the timer button is off the screen.

There is a second part. iPhones don't pass their text size setting to web text sized the way this app does it ([WebKit bug 260880](https://bugs.webkit.org/show_bug.cgi?id=260880)). So the setting probably does nothing in the app today. I could not check this without a real iPhone.

**Fix:** follow the iPhone's text size, and let the timer shrink its spacing before its button.

### 14. Some controls sit out of thumb reach, and a full change takes 7 taps

Pull shot and the timer button are well placed at the bottom. The bag switch, Espresso/Filter and Machine on are in the top quarter of the screen.

| From opening the app to a running timer | Taps |
|---|---|
| Same bag as last time | 2 |
| Another bag | 4 |
| Another bag, and Machine on | 5 |
| Another bag, Machine on, and another drink | **7, over your limit of 5** |

**Fix:** put a "Change bag or drink" button next to Pull shot. It opens one panel at the bottom of the screen with the open bags, the drinks and Machine on. That makes 6 taps at worst, all within reach, and 4 for the usual bag change. To reach 5, the app would have to remember the drink for each bag. I'd wait on this one until you have used the other fixes for a week.

## Low impact

### 15. An extra tap between one shot and the next

After saving, the only big button is "Back to Today", and then you tap Pull shot. **Fix:** make the big button "Pull next shot", and keep "Back to Today" as a link.

### 16. Small polish items

- A strip of text shows between Pull shot and the tab bar while you scroll.
- "Edit" is 30 px wide, and the "From label" tags are 32 px high. The target is 44 px.
- The screen is blank while your data loads. It took 0.1 seconds here, so you may never see it.
- The app opens with a light flash in dark mode.
- Three setup and settings screens skip a heading level, which matters for screen readers.
- With a keyboard attached, the selected field can hide behind the bottom bars.

## What works well

- The order on Today is right: next move, grind, then dose, yield and time.
- The small drawing of the grinder dial shows which way to turn it. It makes the app feel made for your gear.
- Every suggestion changes one thing and says why.
- Error messages say what to do, sit next to the field, and use words as well as red.
- Dark mode is a real design, not just inverted colours.

![Dark mode](screenshots/ui-review/dark.jpg)

## Check results

I ran the built app in Chromium with Playwright, going through 41 screens and states five times: 390x844 and 360x800, each in light and dark, plus 200% text.

| Check | Result |
|---|---|
| Whole loop, open to next recipe | 12 taps, counting 2 digits on the keyboard. 1 scroll on 360x800, none on 390x844 |
| Tap targets | All at least 44 px, except the two in finding 16. The timer button is 358x253 px |
| Text contrast | Lowest is 5.4 to 1 in light and 5.9 to 1 in dark. The minimum is 4.5 to 1 |
| Field borders | 3.3 to 1 on cards in light. The minimum is 3 to 1 |
| axe, accessibility rules | One rule fails: small targets. These are controls half hidden behind the bottom bars at that scroll position, and they clear when you scroll. axe could not judge text on drop-down menus, so I checked those colours by hand |
| axe, good practice | Skipped heading levels on 3 screens. The blank loading screen has no heading or main area |
| 200% text | No sideways scroll. See finding 13 |
| Colour as the only signal | None. Tags, errors, timer phases and chosen answers all have words or a filled shape too |
| Can be installed | Yes, no problems reported |
| Offline | Setup, adding a bag and starting the timer all work with the network off |
| Timer with the page paused for 7 s, as when the screen locks | Showed 8.9 s, real time 8.9 s |
| Timer after closing the app and opening it again | Showed 12.4 s, real time 12.5 s |

### What I couldn't check here

I used Chromium at iPhone size, not a real iPhone. Please try these on your phone:

1. Start the timer and lock the screen for 10 seconds. Is the time still right?
2. Start the timer and wait a minute. Does the screen stay on? This needs iOS 18.4 or newer ([Safari 18.4 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes.md)).
3. Does the keyboard cover Save shot when you type the yield?
4. Change the text size in the iPhone's settings. Does the app change?

## After the fixes

I ran the same steps through the old and the new app. The new one is shown at 17 px text, the iPhone's normal size, because it now follows that setting.

![Stopping the shot, and Undo after Cancel](screenshots/ui-fixes/1-timer-stop.jpg)
![Today after a shot, and with three warnings](screenshots/ui-fixes/2-today.jpg)
![In and past the time window](screenshots/ui-fixes/3-timer-window.jpg)
![The shot form](screenshots/ui-fixes/4-form.jpg)
![A small phone, and large text on the timer](screenshots/ui-fixes/5-small-and-large.jpg)

| # | Before | After |
|---|---|---|
| 1 | One tap at 28 s, first drip missed: 31.3 s saved | 28.2 s saved, first drip left empty |
| 2 | Dose, yield and time 24 px, preset 18 px | All 36 px. "Stop at" is 64 px. Preset and flush stay above Pull shot, also after a shot |
| 3 | Today opened up to 500 px down | Every new screen opens at 0 |
| 4 | Warnings at 962 and 1212 px | Tags beside the grind. A tap goes to the reason |
| 5 | Cancel and Start again lost the shot | Undo for 10 s. The clock doesn't lose time |
| 6 | Tapping a tab lost the answers | Answers are kept, even if the app closes. No tab bar on the form |
| 7 | Words 15 px, buttons 4 px apart | Words 17 px, buttons 8 px apart, with clues under both ends |
| 8 | Machine on took up to 14.7 s to show | 0.03 s. Undo after Machine off keeps the warm-up count |
| 9 | Whole loop 12 taps | 8 taps, or 9 if you mark the first drip |
| 10 | In and past the window: contrast 1.1 to 1 without colour | 3.9 to 1, and the whole screen changes |
| 11 | Roaster first, cut off | Coffee first, on up to two lines |
| 12 | 360 px phone: two long lists | Five buttons side by side |
| 13 | 200% text: 67 px of the timer button cut off | The whole button is on screen, up to the iPhone's largest text |

I also added one thing that finding 1 made necessary. The big button now stops the shot at any time, so a mis-tap could end it early. If a shot stops before its time window, the form offers "Keep timing this shot" for a minute.

The accessibility check found no new kinds of problem in 43 screens and states, run five times. What is left is in finding 16, plus controls half hidden behind the bottom bars until you scroll.

Two limits. With text set much larger than normal, you have to scroll to see the flush line. And the iPhone text size setting needs a check on your real phone, because I only have Chromium here.

## How the review was done

- **ui-ux-pro-max:** its guidelines for tap size, spacing, undo, colour and forms. It had nothing on thumb reach or reading distance, so I used the source linked in finding 2 and my own judgement.
- **impeccable:** its critique and audit scoring, plus its automatic code scan, which found nothing. I ran it with the network off, so nothing was sent anywhere.
- **frontend-design:** I first thought it wasn't installed. It turned up during step 2, so I used it for the fixes, not for the review.

Degraded: single-context. impeccable asks for two independent reviewers. I did both parts myself, so the scores below are one opinion, and I also built the app.

| impeccable critique | Score out of 4 | Main reason |
|---|---|---|
| Shows what is going on | 2 | Finding 8 |
| Speaks your language | 3 | Clear words, but sour and bitter need clues |
| Control and undo | 2 | Findings 5 and 6 |
| Consistent | 3 | Same parts everywhere, but the two taste rows look the same |
| Prevents mistakes | 1 | Findings 1, 5 and 6 |
| No need to remember things | 3 | The targets are repeated on the timer |
| Quick for regular use | 3 | 2 taps to start, but a lot to fill in after |
| Focused | 3 | Good on Today, long on the shot form |
| Helps you recover from errors | 3 | Clear messages |
| Help | 3 | Good text, but behind a link |
| **Total** | **26 of 40** | "Acceptable" |

Mental load: 3 of 8 checks fail, all on the shot form. It asks many things at once, shows more than four choices at a time, and always shows "What you used" although it is already filled in.

| impeccable audit | Score out of 4 |
|---|---|
| Accessibility | 3 |
| Speed | 3 |
| Light and dark | 3 |
| Screen sizes | 3 |
| Code quality | 2 |
| **Total** | **14 of 20, "Good"** |

## Every screen

- [iPhone, light](screenshots/ui-review/all-iphone-light.jpg)
- [iPhone, dark](screenshots/ui-review/all-iphone-dark.jpg)
- [360x800 Android, light](screenshots/ui-review/all-android-light.jpg)
- [360x800 Android, dark](screenshots/ui-review/all-android-dark.jpg)
- [iPhone, 200% text](screenshots/ui-review/all-iphone-200-percent-text.jpg)

All coffees and roasters in the pictures are made up.
