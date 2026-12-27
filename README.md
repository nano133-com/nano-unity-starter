# nano133 Unity starter

A small Unity 6 web game that sells looks (cosmetics) for Nano (XNO) with the nano133 kit
([`@nano133/nanoterra`](https://www.npmjs.com/package/@nano133/nanoterra)). It is the model for a Unity game, as the
[nano133 Unreal starter](https://github.com/nano133-com/nano-unreal-starter) is for an Unreal game and the
[nano133 game starter](https://github.com/nano133-com/nano-game-starter) is for a three.js game.

The money goes straight from the player's wallet to the creator's address. No server holds a key. nano133 takes no cut.

**A live game of ours on this engine:** [Ananos](https://ananos.party). It uses the same kit and takes real Nano.

**What it is good for today:** a Unity 6000.7.0f1 project (URP, the Input System), built for the web on Windows or
macOS from the command line. Another Unity version, and a build made in the editor's window, are not tested.

**A game controller** was checked with a stand-in (a script in place of the browser's pad), in Chrome 159 and in
Playwright's WebKit. Not checked: a real controller, and Safari itself.

**What went wrong while we built it, and each fix:** [`LEARNED.md`](LEARNED.md).

## How it fits together

In a web build the game is a canvas inside a web page. The nano133 kit is JavaScript, and it runs in that page, over
the canvas. The game and the page tell each other a few facts, and no more.

```
the browser
  the page (the project's own template: unity/Assets/WebGLTemplates/Nano)
    the canvas            Unity: the game (WebAssembly, WebGL 2)
    over the canvas       the kit: the Looks sheet, the pay sheet, the sign-in sheet   (web/src/client)
    between them          one line each way   (the game's half: unity/Assets/Plugins/NanoPage; the page's half: the kit)

Cloudflare
  a Worker                serves the build from its own static files, with the headers that a browser needs
                          the kit's shop, sign-in and admin on a database (D1)          (web/src/worker)
```

| Folder | What | For your own game |
|---|---|---|
| `unity/Assets/Plugins/NanoPage`, `unity/Assets/Scripts/NanoPage.cs` | The game's half of the bridge: a browser plugin (`.jslib`) and one C# class | Copy both into your project |
| `unity/Assets/WebGLTemplates/Nano` | The game's page: a canvas as large as the window, and one fix that Unity 6000.7 needs (see `LEARNED.md`) | Copy the folder |
| `unity/Assets/Editor/WebBuild.cs` | Makes the Web build from the command line | Copy it |
| `unity/Assets/Scripts/NanoBody.cs` | Draws the player's Nanoterra character. The kit builds it in the page (`web/src/client/body.ts`), and the game only draws it. | Copy it if your game shows that character |
| `unity/Assets/Scripts/StarterGame.cs` | The example game: a character on a small island. Tap to hop, or press A on a controller. | Read how it uses the bridge. Do not copy it. |
| `web/` | The Cloudflare Worker, and the kit's shop over the game's page | Copy the folder into your Unity project, beside `Assets`; set its names |

[`AGENTS.md`](AGENTS.md), "In a game of your own", has the whole list: what to copy, what not to copy, what the tests
ask of the game's C#, and what the first build writes into a project.

## The bridge: one line each way

```csharp
// The game: NanoPage makes itself when the game starts. Read the page's newest line when it changes:
NanoPage.Changed += line => {
    // "body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0": NanoPage.Color, Word and Flag read one word each
};

// The game, when something happened:
NanoPage.Tell("worn body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0");
```

```ts
// The page. Its half of the bridge is the kit's: import { tellGame, onGame } from "@nano133/nanoterra/engine".
tellGame("body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0");
onGame("round", (w) => ({ result: Number(w.result) }), (round) => { /* show it */ });
```

Two rules keep this safe:

1. **A line never decides money.** The page's line says what to show. Anyone can type it in the browser's console
   (`window.nanoPage.set("...")`), so a look may never change a rule of the game, and the game never tells the
   page that something is paid. The server alone decides what a player owns.
2. **A line is short, plain text.** 255 characters to the game, 200 to the page, ASCII words with `key=value`. No
   JSON, no code, and nothing from a player's hand goes into it.

The game keeps running while a sheet is open (`Application.runInBackground`), and it stops its own clock while the
line says `sheet=1`: a player who reads the shop loses nothing.

**A game controller** works. In play the engine reads it (the Input System's `Gamepad.current`, `StarterGame.cs`: A
makes the character hop). On the page the kit reads it (`web/src/client/pad.ts`): Start opens the keys at the top and
the game waits, the D-pad or the left stick moves along them, A presses one, and B goes back, in the shop and the
sign-in too. The press that closes a sheet does not act in the game: the page says `sheet=0` when the button is up
again (`AGENTS.md`, "A game controller").

## Build it

On a computer with Unity 6000.7.0f1 and its Web Build Support (the [Unity CLI](https://unity.com) installs both:
`unity install 6000.7.0f1 -m webgl`):

```sh
unity build <this folder>/unity --target WebGL --execute-method WebBuild.Run
```

Unity's own command line does the same on a computer with no Unity CLI (the editor closed):

```bat
"C:\Program Files\Unity\Hub\Editor\6000.7.0f1\Editor\Unity.exe" -batchmode -quit -projectPath <this folder>\unity -buildTarget WebGL -executeMethod WebBuild.Run -logFile build.log
```

On macOS the program is `/Applications/Unity/Hub/Editor/6000.7.0f1/Unity.app/Contents/MacOS/Unity`, with the same
parameters.

The first build takes about 10 minutes, and a later one 5 to 6 (on an Apple silicon Mac: 73 seconds for the first
call of `WebBuild.Check`, then 3 minutes for the build). The build is in `unity/Builds/Web`: about 10.6 MB,
with Brotli applied. The log has one line `WEBBUILD result=Succeeded seconds=… bytes=…`.

Good to know about the `Unity.exe` command:

- **It prints nothing.** Its words go to the log file. Wait until the process ends, then read the log.
- **A fault in the C# is `error CS` in the log**, with the file and the line, then `Scripts have compiler errors.`
  Unity then runs no method and makes no build, and the exit code is 1.
- **A Unity licence must be active on the computer.** Open the Unity Hub and sign in one time. The log of a good
  command can still hold lines such as `[Licensing::Module] Error: Access token is unavailable` and `LicensingClient
  has failed validation; ignoring`: they are not a fault. Go by the `WEBBUILD` line.
- **Web Build Support is installed when the editor's folder holds `Data\PlaybackEngines\WebGLSupport`**
  (`C:\Program Files\Unity\Hub\Editor\6000.7.0f1\Editor\Data\PlaybackEngines\WebGLSupport`; on our build computer
  it is there beside `windowsstandalonesupport`, and it holds `WebGLPlayerBuildProgram.exe`). With no Unity CLI, the
  Unity Hub adds it: Installs, then Add modules for 6000.7.0f1, then Web Build Support.
- **A compile check with no build.** The same command with `-executeMethod WebBuild.Check` compiles every script for
  the Web target and writes `WEBBUILD check=ok` into the log. With a fault it writes `error CS` and ends with exit
  code 1. After a project's first call (about two and a half minutes on our build computer) it takes under 20
  seconds: run it before the long build.
- **The material and the compression.** `WebBuild.cs` makes its one material with the Universal Render Pipeline's
  shader, or with the built-in pipeline's Standard shader in a project that has no URP (only the URP path is tested
  in a build). It sets Brotli compression before each build, which the Worker needs.

Then the web side (Node 22.19 or newer; any computer):

```sh
cd web
npm install
npm run game        # copies the Unity build (unity/Builds/Web) into the site's files
npm run check       # the type checks, the tests and the build
npm run up          # the game on this computer: http://localhost:8787
```

[`web/README.md`](web/README.md) has the rest: a test player, how to put the game online, how to sell for real, the
admin.

## An older copy of this starter

A game made from an older copy of this starter does not get new tool versions by itself. Vite 8.3.0 to 8.3.6 has a
critical fault in its development server ([GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)). In `web/`, run this line, then
`npm run check`, then deploy:

```sh
npm install -D --save-exact vite@8.3.8 wrangler@4.177.0 miniflare@5.20261217.1 @cloudflare/workers-types@5.20261217.1
```

Wrangler 4.177.0 needs Node 22.19 or newer.

## Licence

MIT, for this repository's own files. Unity's engine, and the files that a Unity build writes, are Unity's: they are
not in this repository.
