# Dumpster Baby Death Match: art and digital prototype

This repo holds the game art and a playable digital prototype that uses it.

## Play

Open `game/index.html` in a browser. The game runs entirely in the page, so there is no install or server.

- 4 to 6 babies. Any seat can be a human or a bot, so several people can play on one device by passing it around.
- It plays rulebook v4 in full: card draft, dice draft, fights, the Trash-Man round, Events, Diaper Down and knockouts, Dumpster Rats, all 20 special powers and scoring.
- Tap a glowing card on another baby's board to attack it. Every fight shows both green d20 rolls and every bonus.

To put it online, turn on GitHub Pages for this repo and open `/game/`.

## Folders

| Folder | What it is |
| --- | --- |
| `CHARACTER IMAGES`, `OBJECT IMAGES`, `SCENE IMAGES`, `BOARD IMAGES`, `CARD BACK IMAGES`, `CARD FRONT FRAME`, `ACTION IMAGES` | The full-size art, as generated |
| `data/art-map.json` | Which image is which card. The images are named by time, so this is the only link between a file and a card |
| `data/*.csv` | Card data: fighters, the 101 gear cards, Trash-Man weapons, Events. Copied from SITECRAFT-PRODUCT `docs/dumpster-baby/data` |
| `game/` | The game: `index.html`, `style.css`, `engine.js` (rules and bots), `ui.js` (table and screens), `data.js` (generated) |
| `game/assets/` | Web-sized WebP copies of the art (generated, about 4 MB) |
| `tools/` | The two build scripts |

## Adding art

1. Add the image to its folder.
2. Add a line for it in `data/art-map.json` under the right section, using the card's `id` from the CSV.
3. Run the builds (needs Node and ImageMagick):

```sh
node tools/build-assets.js
node tools/build-data.js
```

`build-data.js` prints how many cards in each group have art. A card without art shows a coloured stand-in in the game.

## Art still to make

Every image in the folders is used except the three contact sheets, one duplicate toilet brush, one duplicate pair of roach motel shoes, one duplicate pair of soy sauce slippers, a duplicate pizza box vest, and two violet-glow pieces that match no card (a fork bundle by a dumpster and an "Acid Rain" sprayer).

Missing:

- **Fighter:** Jean-Luc Pierre.
- **Events (6):** Garbage Strike, Block Party, Rent Day, Rat Nap, Heat Wave, Construction Noise. These show the Event card back for now.
- **Gear (43):** Flattened cardboard shield, Cracked hard hat, and all 41 signature gear cards.
