# Parry: polish report

Run against [POLISH-PLAYBOOK.md](POLISH-PLAYBOOK.md). Grades are the reviewer's own, from screenshots and bot runs. Nobody else has played this version yet.

## Identity

- **World:** a lamp-lit shadow-puppet theatre. Everything is cut from leather and held up on rods.
- **Palette:** ink `#1f0a10`, paper `#ffe7ac`, curtain red `#c9102f`, brass `#e9a62a`, lamp white `#fff6d8`
- **Type:** Rakkas for names and numbers, Alegreya Sans for reading
- **Menu:** the stage is the menu. Shows are tags pinned to the drapes, and a drum starts the play
- **HUD:** three oil lamps for hearts, a sun on a rod for time, the combo on a hanging plaque
- **Characters:** jointed puppets with animal heads. Jackal, Great Ox, Two-Faced Fox, Crocodile, Hoopoe, Lion, and four bosses
- **Never:** glowing lines on navy, brush-stroke ink. Dashline had the first and every duel game has the second

## Before and after

![Before](docs/polish/before.jpg)
![After](docs/polish/after.jpg)
![On a phone](docs/polish/after-phone.jpg)

| | Clarity | Looks | Feel | Uniqueness |
|---|---|---|---|---|
| Before | 6 | 6 | 6 | 3 |
| After | 8 | 9 | 8 | 9 |

| Screen | Clarity | Looks | Feel | Unique | Why |
|---|---|---|---|---|---|
| Title | 8 | 9 | 8 | 10 | One obvious drum to hit, and a live fight shows what the game is |
| Duel | 8 | 9 | 9 | 9 | Each enemy reads from its head alone. Rings and stars stay brighter than the scenery |
| Boss | 8 | 9 | 9 | 9 | Twice the size, posture bar above, no clutter |
| Results | 9 | 8 | 8 | 8 | Says how far off the next medal was and who hurt you |
| Campaign, Dojo | 8 | 8 | 8 | 8 | The next stage is lit. Every foe has a portrait |
| Daily, Endless, Rush | 8 | 8 | 8 | 8 | One button each |
| Stats, Ladder, Profile, Settings, Help | 8 | 8 | 8 | 8 | Plain lists on drapes |
| 2 Players | 8 | 9 | 8 | 9 | Lives are lamps, one row each |

## Difficulty, measured with human-like bots

Share of bots that clear each campaign stage, 250 to 300 runs each. The bots have human reactions, wrong keys, lapses and one pair of eyes (`src/core/human.ts`).

| | Before | After |
|---|---|---|
| New player clears stage 1 | 28 % | 78 % |
| Regular, stage 1 to stage 20 | 70 % down to 5 % | 95 % down to about 65 % |
| Biggest drop into the next stage, regular | a wall from stage 11 | 15 points or less |
| New player survives a Monday daily | 0 % | bronze on roughly half of tries |
| Skilled player earns the Mirror | 27 % of tries | 10 % of tries |

## What changed and why

- **The wall is gone.** One hit used to become three, because the next blows landed while you were still reeling. Now nothing else can take a heart for a second, a wrong key is a short stumble, and ten clean blocks relight a lamp.
- **Kinder timing.** Good blocks count from 140 ms early to 110 ms late. Perfect is still 40 ms, so mastery is worth the same.
- **Smoother campaign.** Stages climb in even steps. A failed stage offers a go at 85 % speed, for bronze.
- **One more try.** Results show a bar toward the next medal, call out a near miss, and name the puppet that got you with one tip.
- **New characters, stage, menu and HUD.** Nothing is left of the look it shared with Dashline.

## Checks

| Check | Result |
|---|---|
| Tests | 476 pass (457 before) |
| Frame rate at 1366x768 | 16.7 ms median gap, 17.4 ms at the 95th percentile, 0.9 ms of work a frame |
| Key press to judged parry | 0.5 ms median, 1.7 ms at the 95th percentile, plus the screen's own delay |
| Page errors while playing every mode | none |
| Old saves | still open. The ghost of your old best daily is dropped, because the timing changed |

## Try by hand

1. Sound on: is the drum loop pleasant for ten minutes?
2. Trackpad: click the left half for left, the right half for right, two-finger click for low. Is that better or worse than the arrow keys?
3. Play stages 1 to 5. Does any stage feel like a wall?
4. Lose on purpose. Is the tip useful?
5. Taste: do you like the puppets?
