# Parry

A 90 second duel in a lamp-lit shadow-puppet theatre, in your browser. Wait for the glint, parry, strike back.

**Install** (needs [Node.js](https://nodejs.org) 20 or newer):

On Windows, in PowerShell, one line at a time:

```powershell
git clone https://github.com/sbharatwaj3/parry.git
cd parry
npm install
npm install -g .
```

On Mac or Linux:

```sh
git clone https://github.com/sbharatwaj3/parry.git
sh parry/install.sh
```

**Play**, from any folder:

```sh
parry
```

That builds the game if it has to, serves it on your own computer, and opens your browser. Press Ctrl+C to stop.
No terminal? Double-click `Parry.bat` (Windows), `Parry.command` (Mac) or `Parry.desktop` (Linux) in `launchers/`.

![A perfect parry](docs/duel.jpg)

## Controls

| | Keys | Touch | Mouse | Gamepad |
|---|---|---|---|---|
| Parry left | ← or A | tap left half | click left half | D-pad left, X |
| Parry right | → or D | tap right half | click right half | D-pad right, B |
| Block low | ↓ or S | swipe down | right-click | D-pad down, A |
| Dodge back | Space | tap both sides | middle-click | D-pad up, Y |
| Pause | Esc or P | pause button | pause button | Start |

Keys can be changed in Settings. If your screen or headphones lag, run the tap test there too.

## How it works

Every attack glints, then a colored ring closes on a black one. Press as they meet.

| Press | Result |
|---|---|
| within 40 ms | Perfect. Combo +1, and the attacker is open: press the same side again to strike |
| up to 140 ms early or 110 ms late | Good. Blocked, combo kept |
| up to 165 ms late | Late block. Costs a quarter heart, combo gone |
| nothing | A hit. Costs a heart, combo gone. Nothing else can take a heart for one second |

Ten clean blocks in a row win a lost heart back.
A hollow black star is a feint. Do nothing and wait for the solid one.

Score runs from 0 to 10,000. Bronze from 2,000, silver from 5,000, gold from 7,200.
The Mirror medal needs all 90 seconds, no hits, and at most four parries short of perfect.
After a round the game says how far off the next medal was and which puppet hurt you. A failed stage can be tried again at 85% speed, for bronze.

**Modes:** Daily (same duel for everyone, three tries, harder from Monday to Sunday), Campaign (20 stages, a boss every fifth), Endless, Boss Rush, Dojo (any enemy, slowed down), Archive (past days), Weekly Ladder (against made-up computer rivals), and 2 Players on one keyboard. Medals open new sashes and blades.

## Add an enemy

Enemies are data. A new one takes four small edits:

1. **Name it.** Add the name to `EnemyKind` in `src/core/types.ts`.
2. **Describe it.** Add an entry to `ENEMIES` in `src/core/enemies.ts`:

   ```ts
   lancer: {
     kind: 'lancer',
     name: 'Lancer',
     hint: 'One long thrust. Shown in the dojo and in Help.',
     lane: 'near',              // 'far' stands back, like the archer
     weight: (x) => 1 + x,      // how often it turns up; x is 0 (calm) to 1.2 (frantic)
     string(rng, x) {           // the strikes it makes, in order
       const lead = leadFor(460, x); // glint to hit, in ms
       return [{ move: 'thrust', gap: 0, windup: lead + rng.int(350, 500), lead }];
     },
   },
   ```

   Moves are `slash`, `overhead`, `sweep` (block low), `arrow` and `thrust`. Add `fakes: [ms before the hit]` for a feint, `cross: true` to switch sides. Use only `rng` for chance, so a seed always gives the same round.
3. **Dress it.** Add a line to `LOOKS` in `src/render/scene.ts`: an animal head, two dyes, a weapon and a size. Copy a neighbor to start.
4. **Send it in.** Add it to the default list in `addNext` in `src/core/pattern.ts`, or to a stage's `kinds` in `src/core/campaign.ts`. The dojo and Help pick it up by themselves.

Then run `npm test`. The tests check that every glint is long enough to read, that no two hits ask for the impossible, and that a perfect player still clears every daily. Changing the default list changes past and future dailies, so do it before you share scores.

## Work on it

```sh
npm install
npm run dev      # live reload
npm run check    # types, lint, tests, build
npm run build    # static files in dist/, ready for any web host
```

| Folder | What is in it |
|---|---|
| `src/core` | The whole game as plain TypeScript: timing, enemies, patterns, score, saves. No browser code |
| `src/render` | The shadow puppets and their theatre, drawn on a canvas |
| `src/game` | Clock, sound, input, the frame loop |
| `src/ui` | Every screen |
| `tests` | Unit, property, screen and launcher tests |
| `e2e` | Scripts that play the game in a real browser. They need [Playwright](https://playwright.dev) |

The round runs in fixed 5 ms steps from a seed, and presses are recorded with the time the device gave them. That is why replays, ghosts and the daily duel match exactly on every machine.

Everything stays in your browser: no accounts, no network calls. The launcher tries the same few ports each time because browsers keep saves per port.

Code is under the [MIT license](LICENSE). The fonts are under the SIL Open Font License, see `src/assets/FONT-LICENSES.txt`.
