// All gameplay tuning lives here. Change numbers, rebuild, play.
// Board coordinates: col 0 = left, row 0 = top.

export const CONFIG = {
  // --- Store / CTA -------------------------------------------------------

  // --- Board -------------------------------------------------------------
  board: {
    cols: 7,
    rows: 7,
  },

  // --- Item chains (tier = colour + size). Shape is per chain. -----------
  // Index 0 = tier 1. The last tier cannot merge further.
  chains: {
    wood: {
      shape: 'box',
      tiers: [
        { name: 'Twig', color: 0xd9b38c },
        { name: 'Stick', color: 0xc08a55 },
        { name: 'Log', color: 0x9a5f2c },
        { name: 'Firewood', color: 0x74401a },
        { name: 'Wood Crate', color: 0x4f2a0e },
      ],
    },
    brick: {
      shape: 'cylinder',
      tiers: [
        { name: 'Pebble', color: 0xbfc4c9 },
        { name: 'Stone', color: 0x939aa3 },
        { name: 'Brick', color: 0xc0553a },
        { name: 'Brick Stack', color: 0x9b3624 },
        { name: 'Stone Block', color: 0x5d2216 },
      ],
    },
    cloth: {
      shape: 'sphere',
      tiers: [
        { name: 'Thread', color: 0xf6c7d8 },
        { name: 'Fabric', color: 0xee93b6 },
        { name: 'Pillow', color: 0xd9608f },
        { name: 'Curtain', color: 0xa93a6c },
        { name: 'Quilt', color: 0x6e1f48 },
      ],
    },
  },

  // Item size on the board: radius = cell * (sizeBase + sizePerTier * tier)
  itemSize: { base: 0.2, perTier: 0.045 },

  // --- Generators ---------------------------------------------------------
  // Tap a generator: spends energy, drops a tier-1 item next to it.
  // `produces` = chain weights (picked by a seeded random).
  generators: [
    { id: 'toolbox', name: 'Toolbox', col: 0, row: 6, color: 0x3d7ea6, produces: { wood: 1, brick: 1 } },
    { id: 'basket', name: 'Sewing Basket', col: 6, row: 6, color: 0xb05fa0, produces: { cloth: 1 } },
  ],
  spawnTier: 1,

  // --- Energy -------------------------------------------------------------
  energy: {
    start: 25,       // taps available for the whole session
    perTap: 1,
  },

  // --- Starting board: [col, row, chain, tier] ----------------------------
  // Two twigs side by side in the middle = the first merge (< 3 s).
  seed: [
    [2, 3, 'wood', 1],
    [3, 3, 'wood', 1],
    [4, 3, 'wood', 2],
    [1, 1, 'brick', 1],
    [5, 1, 'brick', 2],
    [3, 5, 'cloth', 2],
    [5, 4, 'cloth', 1],
    // max-tier filler: takes space, cannot merge (keeps the board feeling busy)
    [0, 0, 'wood', 5],
    [6, 0, 'brick', 5],
    [3, 0, 'cloth', 5],
    [6, 2, 'wood', 1],
  ],

  // --- Orders (filled in sequence; `visibleOrders` shown at once) ---------
  // Each order restores one spot of the room when served.
  orders: [
    { who: 'mom', chain: 'wood', tier: 3, spot: 'fireplace', coins: 10, line: 'Brr... we need wood for the fireplace.' },
    { who: 'girl', chain: 'cloth', tier: 3, spot: 'bed', coins: 10, line: 'My bed is broken. A pillow, please?' },
    { who: 'mom', chain: 'brick', tier: 3, spot: 'wall', coins: 15, line: 'The wind blows through that hole.' },
    { who: 'girl', chain: 'cloth', tier: 4, spot: 'window', coins: 20, line: 'Cover the window, it is freezing!' },
  ],
  visibleOrders: 2,

  // --- Characters ---------------------------------------------------------
  characters: {
    mom: { name: 'Mom', color: 0x3bb39a, height: 1.0 },
    girl: { name: 'Lily', color: 0xe8834a, height: 0.65 },
  },

  // --- Pacing / feel -------------------------------------------------------
  timing: {
    hintFirstDelay: 0.6,   // s before the first tutorial hand
    hintIdleDelay: 3.0,    // s of no input before a hint shows again
    mergeAnim: 0.22,       // s pop on merge
    spawnAnim: 0.25,       // s generator drop flight
    deliverAnim: 0.45,     // s item flight to order
    winDelay: 1.6,         // s from last spot restored to end card
    maxSession: 90,        // s safety: end card appears anyway (0 = off)
    outOfEnergyEndCard: 1.5, // s after energy hits 0 and no merge/serve is possible
  },

  dragThreshold: 8, // px of movement before a press becomes a drag
  rngSeed: 7,
};
