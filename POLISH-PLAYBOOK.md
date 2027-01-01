# Polish playbook

The same process for every browser game here. The aim is a game that feels finished, looks like nothing else in the folder, and makes you want one more try.

Main controls: **laptop trackpad and keyboard**. Mouse, touch and gamepad must keep working.

Run the steps in order. Every check has a number, so it passes or it fails. When a game cannot meet a number because of what it is (a toy has no medals), write down the swap in its `POLISH.md`.

## 0. Before you touch it

- Run the existing tests. Write down the count. It may not go down.
- Play it for five minutes like an impatient stranger. Write down every moment you were confused, bored or cheated.
- Screenshot every screen at 1366x768 and 390x844. Keep them as the "before".
- Work on a branch named `polish-pass`. Small commits. No force-push.

## 1. Human-like bots

Perfect bots prove a level can be won. They say nothing about whether a person can win it. Build a bot that is as bad as a person.

| Bot | Reaction | Spread | Mistakes |
|---|---|---|---|
| New player | 320 ms | 70 ms | wrong key or misread 8 to 12 %, looks away 4 % |
| Regular | 260 ms | 45 ms | 3 to 4 % |
| Skilled | 220 ms | 25 ms | under 1 % |

Trackpad aim: the pointer covers ground in 120 to 180 ms strokes with a lift in between, lands 4 to 8 % off, and never flicks.

| Check | Pass |
|---|---|
| New player's first success | within 60 s, for at least half of the bots |
| New player clears level 1 | 65 % or more |
| Skilled bot takes the top prize | 5 to 15 % of tries, about one day in ten |
| Step between neighbouring levels | the regular bot's win rate never drops more than 15 points |
| Each bot run | has its own seed. Reused seeds give false results |

Keep the bot tests in the repo's own test suite.

## 2. The first 60 seconds

| Check | Pass |
|---|---|
| From Play to something fun | 10 s or less |
| Goal understood without reading | a picture or a demo shows it |
| First small win | within 30 s |
| Restart | under 1 s, one key |
| Screens between a result and the next try | 1 at most |

## 3. One more try

- Show how close it was, in the game's own units: "3 short of silver".
- A near miss (within about 12 %) is celebrated, not just listed.
- The next goal is always on screen, in play and on the results.
- A loss names its cause and one thing to do about it.
- Something moves forward every session: a stage, a best, a collection.
- Streaks are gentle. Missing a day never takes anything away.
- No tricks: no fake scarcity, no timers that nag, no paid anything.

## 4. Feel

| Check | Pass |
|---|---|
| Input to response | under 50 ms |
| Frame rate | 60 fps: median gap 17 ms or less, 95th percentile under 20 ms |
| Hit pause on big moments | 40 to 120 ms |
| Screen shake | 200 ms or less, with an off switch |
| Sound | every action has one, with an off switch |
| Warning before danger | 340 ms or more |
| Interface changes | eased, 120 to 300 ms |
| Reduced motion | respected |

Trackpad rules: no fast precise flicks. Every drag has a keyboard twin. A light aim assist is on by default and can be turned off. Click targets are 40 px or larger.

## 5. Its own identity

The most important step. Fill in this sheet **before** writing any code:

> **World:** the real-world craft or place it is made of
> **Palette:** 4 to 6 named colours
> **Type:** the faces and what each is for
> **Menu:** one sentence on its layout. It must be an object from that world
> **HUD:** where the numbers live and what object shows them
> **Characters:** what makes each one readable as a black silhouette
> **Never:** the two things this game must not do, because another game does them

| Check | Pass |
|---|---|
| Cover the title. Can you name the game from a play screenshot? | yes |
| Shares a menu or HUD layout with another game here | no |
| Shares a display typeface with another game here | no |
| Dominant colour and material | different from every other game |
| Each character as a black silhouette | told apart at 60 px high |

### Who owns what

Taken. Pick something else for a new game.

| Game | World | Dominant colours | Display type | Menu |
|---|---|---|---|---|
| Parry | lamp-lit shadow-puppet theatre | lamp amber, curtain red, ink | Rakkas | tags pinned to the drapes, a drum to begin |
| Dashline | needle and thread on felt | raspberry felt, cream thread, birch | Chango | an embroidery hoop and a card of thread bobbins |
| One Corner | 16-bit arcade racing | pixel asphalt, grass, sunset | bitmap | a race board beside the road |
| Gust | ship's signal flags | flag red, yellow, blue, white | Big Shoulders Stencil | a hoist of flags on a halyard |
| Fathomkin | hydrographic sea chart | chart white, ink, navigator's magenta | Libre Caslon Text | panels of chart paper around a living sea |
| Chalkboard | a coach's slate | slate grey, white and yellow chalk | chalk hand | no menu, the board itself |
| Golden Hour Trails | 35 mm slides, seventies travel poster | dusk violet, straw, persimmon | Shrikhand | mounted slides under a ringed sun |

## 6. Clarity

Screenshot every screen at 1366x768 and 390x844. Grade each from 1 to 10 on clarity, looks, feel and uniqueness, with a reason.

- **Nothing ships below 8.** Fix it and grade it again.
- Body text contrast 4.5:1 or better. Nothing smaller than 13 px.
- Nothing cut off, nothing overlapping, no sideways scroll.
- Finish by putting every game's screenshots side by side. If two could be from the same game, one of them goes back to step 5.

## 7. Function

- Every button on every screen, and every way back.
- Pause, resume, and leaving the window.
- Every setting does what it says and survives a reload.
- Saves survive a reload and an old save still opens.
- No console errors or warnings.
- The launch keyword works from any folder on Windows.
- README install lines for PowerShell are on separate lines, never joined with two ampersands.

## 8. Report card

`POLISH.md` in the repo: the identity sheet, before and after grades with screenshots, the bot numbers, what changed and why, and a short list of things only a person can judge: the sound, the real trackpad, and taste.
