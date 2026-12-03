# Merge-2 playable - gameplay prototype (primitives only)

A bare gameplay prototype of a merge-2 playable ad. Everything is a coloured primitive on purpose:
the game works, the look is your job.

## Run

```bash
npm install
npm run dev      # local dev server with hot reload
npm run build    # -> dist/index.html (one self-contained file, no external requests)
```

`prototype.html` is a copy of the current build. Open it straight in a browser.

## The game

A cold, broken room at the top, two characters (Mom and Lily) with orders, and a 7x7 merge board at the bottom.

1. Drag an item onto an **identical** item (same shape and colour) to merge it into the next tier.
2. Tap a **generator** (the cones on tinted cells, bottom corners) to drop a new tier-1 item. Each tap costs 1 energy.
3. When the item an order needs is on the board, the card turns green and shows **SERVE**. Tap the card, or drag the item onto it.
4. Each order you fill restores one spot of the room (fireplace, bed, wall, window) and warms the room up.
5. When all 4 are restored, "Home restored!" shows, then the end card with **PLAY NOW**.

You get the end card early if energy runs out with no move left, or after `maxSession` seconds.
A tutorial hand shows the next useful move at the start and again after a few idle seconds.
A **PLAY NOW** button stays in the top bar the whole time.

Item chains (the shape is the chain; tier is shown by colour and size):

| Chain | Shape | Tiers 1 to 5 | Generator |
|---|---|---|---|
| wood | cube | Twig, Stick, Log, Firewood, Wood Crate | Toolbox (blue, bottom left) |
| brick | hex prism | Pebble, Stone, Brick, Brick Stack, Stone Block | Toolbox |
| cloth | sphere | Thread, Fabric, Pillow, Curtain, Quilt | Sewing Basket (pink, bottom right) |

Orders, filled in sequence, 2 on screen at a time:

| # | Who | Wants | Restores | Coins |
|---|---|---|---|---|
| 1 | Mom | Log (wood T3) | fireplace | 10 |
| 2 | Lily | Pillow (cloth T3) | bed | 10 |
| 3 | Mom | Brick (brick T3) | wall | 15 |
| 4 | Lily | Curtain (cloth T4) | window | 20 |

## Controls

- Touch or mouse. Pointer events cover both.
- Drag an item to merge, move it to an empty cell, or swap it with a different item.
- Tap a generator to spawn. Tap a green order card to serve it.
- Works in portrait and landscape and re-lays out on resize. In landscape the room is on the left and the board on the right.

## Game values (`src/config.js`): fixed

These numbers ARE the game. They are fixed: don't change them.

| Key | Default | What it does |
|---|---|---|
| `board.cols` / `board.rows` | 7 / 7 | Board size |
| `chains.*.tiers` | 5 per chain | Names and colours per tier. The last tier cannot merge |
| `chains.*.shape` | box / cylinder / sphere | Primitive used for the chain |
| `itemSize.base` / `perTier` | 0.2 / 0.045 | Item radius = cell x (base + perTier x tier) |
| `generators[]` | Toolbox (0,6), Basket (6,6) | Cell, colour, and chain weights (`produces`) |
| `spawnTier` | 1 | Tier a generator drops |
| `energy.start` / `perTap` | 25 / 1 | Energy for the whole session and the cost per tap |
| `seed[]` | 11 items | Starting board `[col,row,chain,tier]`. The two twigs in the middle are the first merge |
| `orders[]` | 4 orders | Who, chain, tier, spot restored, coins, speech line |
| `visibleOrders` | 2 | Orders on screen at once |
| `characters` | Mom, Lily | Name, colour, relative height |
| `timing.hintFirstDelay` | 0.6 s | Time before the first tutorial hand |
| `timing.hintIdleDelay` | 3.0 s | Idle time before the hand shows again |
| `timing.mergeAnim` / `spawnAnim` / `deliverAnim` | 0.22 / 0.25 / 0.45 s | Animation lengths |
| `timing.winDelay` | 1.6 s | Time from the last restore to the end card |
| `timing.maxSession` | 90 s | The end card shows anyway after this (0 = off) |
| `timing.outOfEnergyEndCard` | 1.5 s | Wait before the end card once energy is 0 and no move is left |
| `dragThreshold` | 8 px | Movement that turns a press into a drag |
| `rngSeed` | 7 | Seed for generator rolls, so every session plays the same |

Pacing with the defaults: the first merge is ready on screen, the first order can be served after 2 merges,
and a full run is about 13 merges, 10 generator taps and 4 serves, roughly 35 to 50 seconds for a human player.

## Code map

- `src/config.js`: every game value (fixed).
- `src/main.js`: board, items, generators, merge, orders, hints, input, layout, end states.
- `src/room.js`: the room to restore, the characters and the snow.
- `src/ui.js`: flat HTML UI (HUD, order labels, speech bubble, hint hand, toast, end card).
- `window.__game` gives a read-only state snapshot and a `next()` helper.

