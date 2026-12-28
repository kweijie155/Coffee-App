# Coffee-App

A phone app for dialing in coffee at home, for espresso and filter. It runs in the browser and can be put on the Home Screen, works offline, and keeps its data on the phone.

**Open it:** https://kweijie155.github.io/Coffee-App/

![Three phones: the collection and a coffee's page, the map of the shots on Dial in, and a shot from the timer to the next step](docs/screenshots/motion.gif)

## What it does

- **Add a coffee** with a photo of the bag, by pasting the label text, or by typing.
- **Take a photo of the beans.** On white paper, the app sees about how dark they are roasted, and puts them in a row with the others, from light to dark.
- **Keep a collection of beans.** A card for each coffee, in the colour of its bag and with your own photo of it, shows how fresh it is and what worked.
- **Get a first recipe** for one particular set of gear: Rocket Appartamento TCA, Timemore Sculptor 064S, Hario V60 Switch 02.
- **Use a recipe from elsewhere.** 48 published ones come with the app, each with its source. One from the bag or a website can be pasted. All are carried over to that gear.
- **Time the shot or brew, say how it tasted,** and get one change for the next one, with the reason.
- **See where the shots are going.** A small map over the grinder dial shows each one by its grind and its taste.
- **Go back to what worked.** Every shot is linked to its coffee, and "Use again" puts its recipe back on Dial in.
- It learns the grinder from what is logged.

![The Beans tab, a coffee's page, Dial in with the map of the shots, and a shot](docs/screenshots/beans-and-dial-in.jpg)

![A photo of a bag fills in its details, a photo of the beans shows how dark they are, recipes from roasters and baristas, and one of them carried over to this gear](docs/screenshots/photo-and-recipes.jpg)

## Work on it

Needs Node 22.12 or newer, and Python 3 for `npm run golden`.

```
npm install
npm run dev      # opens on localhost
npm test
npm run build
```

Every push to `main` runs the tests and then publishes the app.

| Where | What |
|---|---|
| `SPEC.md` | What the app does and why, screen by screen |
| `docs/knowledge-bank/` | The coffee knowledge, and every number the app uses (`data/*.json`) |
| `src/engine/` | From a coffee to a recipe, and from a taste to the next change |
| `src/parser/` | Reads labels and recipes out of text |
| `src/reader/` | Reads the text on a photo, on the phone itself |
| `src/claude/`, `helper/` | Asking Claude to read a difficult bag, which is optional. `helper/README.md` is the guide for setting it up |
| `src/screens/`, `src/ui/`, `src/app/` | The screens and what they need |
| `src/storage/` | What is kept on the phone, backup and import |

The text reader's models are from PaddleOCR (Apache License 2.0), see `public/reader/README.md`.
