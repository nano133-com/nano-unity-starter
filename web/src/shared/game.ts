// The game's public words.

export const GAME = {
  name: "Unity Starter",
  line: "Hop on a small island. Wear a new look.",
  // What the listing file (/nano-game.json) says about the game: Nanoterra's "Launch my game" reads it.
  creator: { name: "Your name" },
  // The two pictures of the listing, in public/art (a wide one and a tall one).
  art: { wide: "/art/wide.jpg", tall: "/art/tall.jpg" },
  // The player's body is the game's own: Unity draws it, and a look gives it a colour and a hat (the line of state,
  // src/shared/looks.ts). The admin's Game tab shows this word.
  character: "nanoterra" as "nanoterra" | "own",
  multiplayer: false,
  regions: ["Global"],
  ages: "18+",
} as const;
