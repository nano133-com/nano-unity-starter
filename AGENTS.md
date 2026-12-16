# AGENTS.md

Notes for an AI coding assistant (Claude Code, Codex, Cursor, Gemini and others) that helps a creator change this
game. The creator may not be a programmer: explain each change in plain words, and ask before anything that touches
money, sign-in or secrets.

## What this is

A Unity 6000.7.0f1 game in C# (URP, the Input System), built for the web (WebAssembly and WebGL 2), and a Cloudflare
Worker (TypeScript) with a D1 database. The game sells **looks** (cosmetics) for Nano (XNO) with the nano133 kit, the
npm package `@nano133/nanoterra`. The money goes straight from the player's wallet to the creator's address. The
Worker holds **no key**: it only reads the Nano ledger to see that a payment came.

The kit is JavaScript. It runs in the web page, over the engine's canvas. **No part of the kit is in the C#, and none
may be copied there.**

| Path | What |
|---|---|
| `unity/Assets/Plugins/NanoPage/NanoPage.jslib` | The game's half of the bridge, the browser's side: it puts `window.nanoPage` on the page and sends the `nano-game` event. A game uses it; a game seldom changes it. |
| `unity/Assets/Scripts/NanoPage.cs` | The game's half of the bridge, the C# side: `NanoPage.Changed`, `NanoPage.Line`, `NanoPage.Tell`, and the readers `Word`, `Color`, `Flag`. It makes itself when the game starts. |
| `unity/Assets/Scripts/StarterGame.cs` | The example game. `Read` applies the page's line (the body's colour, the hat, the pause) and says the `worn` line back. Safe to change. |
| `unity/Assets/WebGLTemplates/Nano/index.html` | The game's page. Its first script lines are a fix that Unity 6000.7 needs: see "Never change". |
| `unity/Assets/Editor/WebBuild.cs` | `WebBuild.Run`: the Web build from the command line. It sets the page template and "run in background", and makes the one material. |
| `unity/Packages`, `unity/ProjectSettings` | The project's packages and settings. |
| `unity/Builds/`, `unity/Library/` | Build results. Never commit them. |
| `web/` | The Worker and the page's shop. Its own README says how it fits together. |
| `web/looks.json` | The looks: `id`, `name`, `priceUsd`, `change` (`body`, optional `hat` and `hatColor`). A hat is one of the kit's four words: `cap`, `beanie`, `crown`, `tophat`. |
| `web/src/client/` | The page: `main.ts` (the keys over the canvas, the sheets), `admin.ts` (the admin's panel). The page's half of the bridge is the kit's (`@nano133/nanoterra/engine`). `body.ts` asks the kit for the player's Nanoterra character and hands it to the game (`NanoBody.cs` draws it). |
| `web/src/worker/` | The server. See "Never change". The shop, both sign-ins and the admin **are the package's**: these files only set them up on this game's tables and settings. `game.ts` serves the Unity build. |
| `web/src/shared/` | Code for both sides: the looks and the line of state (`looks.ts`), the game's name (`game.ts`), the security headers (`security.ts`), the passkey scheme (`scheme.ts`: the owner's passkeys for `/admin`; set the game's own domain in it once, before the first passkey, then never edit it). |
| `web/migrations/` | The database tables. Add a new numbered file; never edit an applied one. |
| `web/public/unity/` | A copy of the Unity build (`npm run game` writes it). Never commit it. |

## How to work

There are two builds, and they are very different in cost. **Know which one a change needs before you start.**

| A change to | Needs | Time |
|---|---|---|
| `web/` only (a price, a colour, a sheet, the Worker) | `npm run check` in `web/`, then `npm run deploy` | Under a minute |
| `unity/` (C#, the `.jslib`, the page template, a setting) | The Unity build, then `npm run game` and `npm run check` in `web/` | 5 to 10 minutes |

The Unity build, on a computer with Unity 6000.7.0f1 and its Web Build Support:

```sh
unity build <this folder>/unity --target WebGL --execute-method WebBuild.Run
```

It is done when its log has `WEBBUILD result=Succeeded`. The plain `unity build --target WebGL` with no
`--execute-method` does not work for the web target. Only one Unity process may have the project open: close the
editor's window first.

The page template is copied into the build. A change to `index.html` needs a Unity build to reach
`unity/Builds/Web`; for a fast look, change `web/public/unity/index.html` too, and build the web side.

## The bridge

One line of text each way. The page's line is the kit's words (`stateLine` in `web/src/shared/looks.ts`):

```
body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0
```

The game says what it shows now, in the same words, with the name `worn` in front:

```
worn body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0
```

- A new fact from the game to the page: `NanoPage.Tell("name key=value")` in C#, and `onGame("name", …)` in
  `web/src/client/main.ts`. At most 200 characters.
- A new fact from the page to the game: a new word in the page's line, and one `NanoPage.Word` in the C#. At most
  255 characters for the whole line.
- `web/test/page.test.ts` reads the C# and fails when the words of the two sides differ.

## Never change

- **The money path.** `web/src/worker` sets up the kit's shop on this game's tables. The server decides every price
  and what a player owns. Never let a line of the bridge, or anything from the page, say that something is paid.
- **A look changes how the character looks, and nothing else.** Anyone can type the page's line in the console.
- **Test mode.** `TEST_MODE` is `"on"` and `RECEIVE_ADDRESS` is an example address until the creator sets their own.
  Never turn test mode off for them, and never put an address in that they did not give you.
- **No seed, no secret words, no private key**, in any file or any chat. The game needs none.
- **The tests.** Never weaken one to make it pass. The kit's suites are the kit's rules about money and sign-in.
- **The first lines of the page's script** (`delete WebAssembly.promising; delete WebAssembly.Suspending`). Without
  them the first touch on a phone shows an error (`LEARNED.md`).
- **`Application.runInBackground = true`** (`NanoPage.cs`, `WebBuild.cs`). Without it the game stops while a sheet
  of the shop is open, and never reads the new look.

## Before you say that it works

Run `npm run check` in `web/`. Then look at the game in a browser, as a phone first (portrait and landscape), then a
tablet, then a desktop: the keys "Shop" and "Sign in" show, "Shop" opens the looks, a look with a Wear key changes
the character. `<html data-game-worn>` holds what the game says that it shows. `web/README.md`, "Try a look on this
computer", makes a test player.
