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
| `unity/Assets/Scripts/NanoBody.cs` | Draws the player's Nanoterra character, which the page builds. See "The player's character". |
| `unity/Assets/Editor/WebBuild.cs` | `WebBuild.Run`: the Web build from the command line. It sets the page template, "run in background" and Brotli compression, and makes the one material. `WebBuild.Check`: a compile check with no build. |
| `unity/Packages`, `unity/ProjectSettings` | The project's packages and settings. |
| `unity/Builds/`, `unity/Library/` | Build results. Never commit them. "In a game of your own" lists what else Unity writes. |
| `web/` | The Worker and the page's shop. Its own README says how it fits together. |
| `web/looks.json` | The looks: `id`, `name`, `priceUsd`, `change` (`body`, optional `hat` and `hatColor`). A hat is one of the kit's four words: `cap`, `beanie`, `crown`, `tophat`. |
| `web/src/client/` | The page: `main.ts` (the keys over the canvas, the sheets), `pad.ts` (a game controller on those keys and sheets), `admin.ts` (the admin's panel). The page's half of the bridge is the kit's (`@nano133/nanoterra/engine`). `body.ts` asks the kit for the player's Nanoterra character and hands it to the game (`NanoBody.cs` draws it). |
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

**Check the C# before the long build.** `WebBuild.Check` compiles every script for the Web target and builds nothing:

```bat
"C:\Program Files\Unity\Hub\Editor\6000.7.0f1\Editor\Unity.exe" -batchmode -quit -projectPath <this folder>\unity -buildTarget WebGL -executeMethod WebBuild.Check -logFile check.log
```

The C# compiles when the log has the line `WEBBUILD check=ok` (exit code 0). With a fault in a script Unity does not
run the method: the log has `error CS` with the file and the line, then `Scripts have compiler errors.`, and the exit
code is 1. On our build computer the first call for a project took 151 seconds (Unity imports the whole project, as
it does before a first build), a later call 12 to 18 seconds, and a call with a fault 7 to 9 seconds. The command
prints nothing: read the log.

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

## In a game of your own

The starter is a model. A game that exists already takes four things from `unity/Assets`, at the same paths under its
own `Assets`, each file with its `.meta` file:

| Copy | What |
|---|---|
| `Plugins/NanoPage/NanoPage.jslib` | The bridge's part for the browser |
| `Scripts/NanoPage.cs` | The bridge's part for the C#. It starts itself: the game calls nothing to start it. |
| `WebGLTemplates/Nano` (the folder) | The game's page |
| `Editor/WebBuild.cs` | The Web build and the compile check |

When a folder is new in the game (`Plugins`, `Editor`), copy the folder's `.meta` file too. When the game has the
folder already, keep the game's own. Unity makes a `.meta` file that is missing.

**Do not copy** `Scripts/StarterGame.cs` (the example game: read `Awake` and `Read`, and write the same in the
game's own script), the scene, `Settings`, `Resources/NanoPaint.mat` (the build makes one for the game's own render
pipeline), `InputSystem_Actions.inputactions`, `Packages` or `ProjectSettings`. `Scripts/NanoBody.cs` is only for a
game that shows the Nanoterra character ("The player's character").

**The `web` folder goes inside the Unity project, beside `Assets`.** It finds the project itself
(`web/scripts/unity-project.mjs`): the folder above it when that folder holds `Assets` and `ProjectSettings`, else
`../unity` (the starter's own layout). `npm run game` then takes `<project>/Builds/Web`, and `test/page.test.ts`
reads `<project>/Assets`. Nothing in `web` needs a change for that.

**What `test/page.test.ts` asks of the game's C#.** It does not run the C#. It reads every `.cs` file under `Assets`
(any folder) as one text, and it looks for exact pieces of text:

1. Each of the eight words of the page's line and of the hats, in quotation marks: `"body"`, `"hat"`, `"hatcolor"`,
   `"sheet"`, `"cap"`, `"beanie"`, `"crown"`, `"tophat"`.
2. The four pieces of the `worn` line, in quotation marks: `"worn body="`, `" hat="`, `" hatcolor="`, `" sheet="`
   (the last three start with a space). So build the line from these pieces with `+`, as `Read` in `StarterGame.cs`
   does. A line made with string interpolation (`$"worn body={...} hat={...}"`) fails the test.
3. `Assets/Plugins/NanoPage/NanoPage.jslib` is there, and it holds `window.nanoPage`, `"nano-game"` and
   `"nano-page"`. The copied file does.

`NanoPage.cs` and `WebBuild.cs` hold none of the pieces of 1 and 2: the game's own script must. These cases only read the source for those
words: they guard no money, progress or account. When a worn look shows in your game, and the game waits while a sheet
is open, but one of these cases fails, delete that case ("Tests").

**The build list.** `WebBuild.Run` builds the scenes that are on, in the project's build list
(`ProjectSettings/EditorBuildSettings.asset`: each scene has `enabled: 1` or `enabled: 0`). With no scene on,
it takes `Assets/Scenes/SampleScene.unity` when that file is there. With neither, it builds nothing: the log has
`WEBBUILD result=Failed reason=no scene in the build list`, and the exit code is 1.

**What the first build writes into a project.** `WebBuild.Run` itself writes:

- `Builds/Web`: the build.
- `Assets/Resources/NanoPaint.mat` (and `.meta` files for it and for a new `Resources` folder), when the project has
  none: one material, with the Universal Render Pipeline's Simple Lit shader, or the built-in pipeline's Standard
  shader in a project with no URP. With neither shader it makes no material and says so in one line of the log
  (`WEBBUILD note=no material: ...`); the build goes on. Only the URP path is tested in a build.
- Four settings in `ProjectSettings/ProjectSettings.asset`: the page template (`PROJECT:Nano`), "run in background"
  (on), the compression (Brotli) and the decompression fallback (off). The Worker gives only `.br` files the headers
  that a browser needs (`web/src/worker/game.ts`), so a Gzip build does not load.

Unity writes more, as it does for every project that it opens. We saw these on the starter's project, sent to the
build computer as git has it (three folders), after the first command (`WebBuild.Check`): the folders `Library`,
`Logs` and `UserSettings` (and `Temp` while Unity runs), the files `.vsconfig`, `Assembly-CSharp.csproj`,
`Assembly-CSharp-Editor.csproj` and `unity.sln` (the folder's name), and a `.meta` file for the one script that had none.
The build then added `Builds` and a folder `Data` (`Data/Plugins/lib_burst_generated.wasm` and `.cpp`). Keep
`Builds`, `Data`, `Library`, `Logs`, `Temp`, `UserSettings` and the log file out of git; commit the new `.meta`
files, the material and `ProjectSettings.asset`.

**`-buildTarget WebGL` leaves the project on the Web platform.** We saw it this way: after the commands above, Unity
started on the same project with no `-buildTarget` (batch mode, a method that prints
`EditorUserBuildSettings.activeBuildTarget`) said `WebGL`, in 12 seconds, with no new import. We did not open the
editor's window on that project, so what the window does at its next start is not known here.

## A game controller

Two programs read the same controller: the engine in play, and the page (the kit's `listenPad`, `web/src/client/pad.ts`)
for its keys and its sheets.

- **In the game**, use the Input System, as `StarterGame.cs` does. `Gamepad.current` is null until the player presses
  a button, so test it first. The names are by place: `buttonSouth` is the lower button (A on an Xbox pad, the cross
  on a PlayStation one), and `leftStick.ReadValue()` is a stick (the starter reads none).
- **While the page's line says `sheet=1`, act on no button and no stick.** The engine still reads the controller then:
  the player moves the focus with it. The starter's `Update` ends at once while a sheet is open; `Time.timeScale = 0`
  alone does not stop an `Update`.
- **The press that closes a sheet is not the game's.** The engine reads the same press. So the page says `sheet=0`
  only when the button is up again, and a tenth of a second later (the kit's `gameWaits()`, in `main.ts`). The game needs no check
  of its own. In our Unreal starter, whose page is the same, the A on the Shop's close key also made the character
  jump 8 times of 10 without this wait. With Unity we saw no such hop, with it or without it. Keep it.
- **`Start` is the page's.** It opens the keys at the top, and the game waits (`sheet=1`). Give it no use in the game.
- **A screen that you add over the game is a sheet too.** Call `sheetOpened({ root, back })` of
  `@nano133/nanoterra/input` when it shows, and the function that it gives when it goes. Then a controller moves in
  it, B closes it, and the game waits: the page counts the sheets (`sheetsOpen`), and no flag of yours is needed.
- A browser shows a controller to a page only after a press on it. Say "press a button", never "move the stick".

## The player's character

With `character: "nanoterra"` in `web/src/shared/game.ts`, the page builds the nano133 kit's character (the one a
player has on Nanoterra, or the kit's first body) and the game draws it. `web/src/client/body.ts` starts it in the
page; `NanoBody.cs` draws it; the `.jslib` carries the bytes between them. With `character: "own"` the page builds no
body, and a `NanoBody` in the game never shows.

- **`NanoBody.Make(parent, paint, height)`** makes a game object `NanoBody` under `parent`, with a mesh that is off
  until the page gives a body, and two empty children, `Head` and `Hand`.
  - `paint`: a material. The body is drawn with a copy of it: white, with a small picture of the body's colours as
    its main picture. So the material needs a main colour and a main picture, and the body is lit as that material
    is. The starter gives `Resources/NanoPaint.mat`. With `null` the body looks for a shader in the build itself
    (URP Simple Lit, then Standard); with neither it shows no body, writes one warning, and the game keeps its own.
  - `height`: how tall the kit's first body stands, in the parent's units. The starter gives 2.17, the height of its
    own character.
- **`ShownChanged`** (and `Shown`): raised with `true` when the page's body comes on the screen, and with `false`
  when a later body is refused. Before the first body `Shown` is `false` and no event comes: show the game's own
  character until `true`. The body also tells the page (`body ok=1 toon=<corners> ink=0 bones=<count>`, or
  `body ok=0 ...`), and the page keeps the newest on `<html data-game-body>`.
- **`Moves(speed, inAir, speedUp)`**: call it each frame. The speed over the ground and the speed upward, in the
  parent's units a second, and whether the character is in the air. They go to the page, for the kit's walk.
- **`Head`**: a transform at the middle of the head, with the head's turn and size. A hat hangs on it.
- **`Hand`**: a transform at the right hand's grip. It moves only when `body.ts` asks for the frame
  (`frames: ["hand"]` in `startBody`); the starter does not, so there it stays at the `NanoBody` object's own place.
- **Which way it faces.** The kit's character faces +z of the `NanoBody` object. The starter's own character faces
  the camera (-z), so `StarterGame.cs` turns the `NanoBody` by 180 degrees round y.
- **The hat's size.** The starter's hats are made for a head that is a ball of size 1. The kit's head is 0.84 wide. `Head` grows with the body's
  height (`NanoBody` scales the whole body), so 0.84 is right at any height.
  `ShowBody` in `StarterGame.cs` moves the hat's root under `Head` with no offset, turned 180 degrees round y, at
  size 0.84, and puts it back under the game's own head at size 1 when the body goes.
- **`head` in `body.ts`.** The kit puts the head's frame at the top of the head by default (`lift`, 0.3). The starter
  gives `head: { lift: 0 }`: the middle of the head, because its hats are made round the middle. The kit also takes
  `head: { scale: ... }`, which makes the frame larger; the starter does not use it, and sizes the hat in the C#.
  `ink: false` is there because the game's one material draws no ink line.

A body is a drawing and nothing more. Keep the collider, the speed and every rule the same for every body. Each
frame the C# moves every corner of the body by its two bones, on the processor; the limits are 96 bones and 90,000
corners.

## Never change

- **The money path.** `web/src/worker` sets up the kit's shop on this game's tables. The server decides every price
  and what a player owns. Never let a line of the bridge, or anything from the page, say that something is paid.
- **A look changes how the character looks, and nothing else.** Anyone can type the page's line in the console.
- **Test mode.** `TEST_MODE` is `"on"` and `RECEIVE_ADDRESS` is an example address until the creator sets their own.
  Never turn test mode off for them, and never put an address in that they did not give you.
- **No seed, no secret words, no private key**, in any file or any chat. The game needs none.
- **The Nanoterra secret.** "Connect my game" keeps it in D1 (`meta`, row `nanoterra-pair`); set by hand it is a Cloudflare
  secret. Never print, show or copy it, and never log `env` after `withNanoterraPair`. That call comes before anything
  reads the two settings (`web/src/worker/index.ts`): keep it so.
- **The money, sign-in, wallet-key and saved-data tests** ("Tests", below). Never delete or weaken one to make a change
  pass.
- **The first lines of the page's script** (`delete WebAssembly.promising; delete WebAssembly.Suspending`). Without
  them the first touch on a phone shows an error (`LEARNED.md`).
- **`Application.runInBackground = true`** (`NanoPage.cs`, `WebBuild.cs`). Without it the game stops while a sheet
  of the shop is open, and never reads the new look.

## Tests

Write a test only when a fault can lose money, lose a player's progress, or open an account. A look, a layout, words,
a sound or a new feature gets no test: play the game and look.

- Before a push or a deploy: `npm run check` in `web/`, then play the path that you changed, one time.
- Add no gate and no browser test script. At most, keep one short script that plays the game.
- After a change to money, sign-in or saved data, one fresh reviewer (a person, or an assistant that did not write the
  change) reads the diff.
- Never delete or weaken a money, sign-in, wallet-key or saved-data test to make a change pass. That holds for a test
  that you add, and for these in `web/test` (with `helpers.ts` and `wallet.ts`):
  - all of `kit.test.ts`, `api.test.ts` and `admin.test.ts` (payments, late payments, owned looks, sessions, and who
    opens `/admin`);
  - all of `purchases.test.ts` (a payment is found after the buyer closed the page; a new migration keeps every
    purchase);
  - all of `nanoterra.test.ts` (Sign in from Nanoterra) and `scheme.test.ts` (the address that a passkey gives; write
    new vectors only when you put your own domain in the scheme, once, before the first passkey);
  - in `page.test.ts`, the cases on the security policy, the security headers and the `/admin` page;
  - in `listing.test.ts`, the cases on the security headers, the creator's address and test mode.
- A change that breaks a test that guards none of the three: delete that test, do not repair it. The other cases of
  `page.test.ts` and `listing.test.ts` (game files, the line of state, the pictures) are of this kind.

## Before you say that it works

Run `npm run check` in `web/`. Then play the path that you changed in a browser, one time, at a phone's size first.
When the change reaches them, see that the keys "Shop" and "Sign in" show, that "Shop" opens the looks, and that a look
with a Wear key changes the character. Look at a tablet's and a desktop's size only when you changed the layout.
`<html data-game-worn>` holds what the game says that it shows. `web/README.md`, "Try a look on this
computer", makes a test player. A hat that no look of `looks.json` uses still needs a look: type the page's line in
the browser's console, as the same part of `web/README.md` shows.

The page's keys ("Test mode", "Shop", "Sign in") sit at the top right, over the game. **Check that they cover none
of the game's own words** (a score, a clock), at a phone's width (390) and at a desktop's. A game that draws words
in the top right corner, or across the top of a narrow screen, must move them in its C#: that needs a Unity build,
so look before the build. The keys reach 58 page pixels down (`web/src/client/style.css`): start the game's words 70
page pixels down or more. Unity counts device pixels, so multiply by the screen's pixel ratio (`Screen.dpi / 96` in a
web build). For a signed-in player the third key shows the address and is wider: at a phone's width the keys then
fill the whole top line, so move the words at the top left too.

The starter's hats (`BuildHat` in `StarterGame.cs`) are made for a character whose face is at -z: the cap's brim is
at z = -0.5. Turn them for a character that faces another way.
