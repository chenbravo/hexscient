# Snake Eyes Skating

A physics-based 2D side-scrolling skateboarding game where you control a skateboarder made of stacked dice. Perform tricks, grind rails, and navigate a skatepark. When you bail, your dice scatter and roll — the sum determines a random effect that changes gameplay until your next bail.

## How to Play

Open `index.html` in a browser. No build step or dependencies required.

### Controls

| Key | Action |
|---|---|
| Arrow Right / D | Push (accelerate) |
| Arrow Left / A | Brake / Spin trick (in air) |
| Space / W | Jump (hold S first to charge) |
| S | Crouch (charge jump) |
| F | Kickflip (while airborne) |
| G | Grind (near a rail) |

Touch controls are also supported (tap left half to jump, right half to push).

### Gameplay Loop

1. **Skate** — push right, hit ramps, gain speed
2. **Tricks** — jump off ramps, press F for kickflips, spin with A/Left in the air, press G near rails to grind
3. **Bail** — if you lean too far or fall into a gap, you bail. Your dice tumble and roll.
4. **Effect** — the sum of your dice (3-18) triggers an effect ranging from punishing (Snake Eyes) to incredible (Yahtzee!)
5. **Resume** — get back on the board with the new effect active

### Dice Effects

| Sum | Effect | Tier |
|---|---|---|
| 3 | Snake Eyes Plus (tiny board) | Bad |
| 4 | Butter Feet (no friction) | Bad |
| 5 | Lead Dice (heavy gravity) | Bad |
| 6 | Reverse (mirrored controls) | Chaos |
| 7 | Wobble (swaying stack) | Chaos |
| 8 | Bouncy (extreme bounce) | Chaos |
| 9 | Magnet Grind (auto-rail lock) | Neutral |
| 10 | Double or Nothing (2x or bail) | Neutral |
| 11 | Dice Swap (restack) | Neutral |
| 12 | Ghost Mode (phase through) | Neutral |
| 13 | Rocket Push (speed boost) | Good |
| 14 | Sticky Feet (can't bail) | Good |
| 15 | Extra Die (4th die) | Good |
| 16 | Slow Motion | Jackpot |
| 17 | Fire Trail (destroy + bonus) | Jackpot |
| 18 | YAHTZEE! (10x multiplier) | Jackpot |

Doubles = 50% longer effect duration. Triples = maximum power!

## Tech

Pure HTML5 Canvas + JavaScript. No external dependencies. Custom 2D physics. Web Audio API for synthesized sound effects.
