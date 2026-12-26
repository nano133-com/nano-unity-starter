# What went wrong, and each fix

Each line is a fault that we met while we built this starter (Unity 6000.7.0f1, December 2026), with its cause and
its fix. Read it before a change to the page, the bridge or the build.

## The page and the game

| What we saw | Cause | Fix |
|---|---|---|
| On a phone, the first touch shows "SuspendError: Suspending function called outside of a promising() context" (`touchEventHandlerFunc`). Later touches work. | Unity 6000.7 uses the browser's JSPI when it is there. Its touch handler enters the game outside `WebAssembly.promising`, and the game then calls a suspending import. | The page deletes `WebAssembly.promising` and `WebAssembly.Suspending` before the loader runs. Unity then takes its own path with no JSPI. The first lines of the script in `Assets/WebGLTemplates/Nano/index.html`. |
| The canvas goes black behind an open sheet, and the character does not change when the player presses Wear. | A sheet takes the focus from the canvas. Unity stops its loop when the page has no focus, so it never reads the new line. | `Application.runInBackground = true` (`NanoPage.cs` at the start, and `PlayerSettings.runInBackground` in `WebBuild.cs`). The game stops its own clock while the line says `sheet=1`. |
| The keys "Shop" and "Sign in" show two seconds before the game. | The shop's script is ready before the engine's first frame. | The keys show when the game's half of the bridge is on the page (`whenGameIsThere` sets `<html data-game-there>`; `web/src/client/style.css`). |
| The game does not start: the browser says that the `.wasm.br` file is not WebAssembly. | A plain file server gives `Web.wasm.br` with no `Content-Encoding`. | The Worker gives each `.br` file with `Content-Encoding: br` and the type of the file inside (`web/src/worker/game.ts`). The other way is Unity's "Decompression Fallback", which makes the load slower. |
| A 404 for `/favicon.ico` in the console. | The page names no icon. | An empty icon in the template (`<link rel="icon" href="data:,">`). |
| A test waited for Unity's loading bar to hide, and it never did. | The default template's bar is not a sign of a started game. | The page sets `<html data-game-loaded>` when `createUnityInstance` is done. |
| In a test with a stand-in controller, the first press does nothing in the game; each later press works. | Unity takes a controller's state only when its `timestamp` changes. The stand-in changed it at a press and at a release only, so Unity had the new controller and no news of it. | Give the stand-in a new `timestamp` and a small stick movement every few milliseconds, as a real one has. The game needs no change. |
| A controller's hint shows although a rule of the page hides it. | The kit shows a hint with `!important` and the weight of three classes. | A rule that hides one needs `!important` and more weight (`web/src/client/style.css`, `.shop-pad-close`). |
| The page's keys (Test mode, Shop, Sign in) cover a game's own words: a clock at the top right, and on a phone the whole top line. | The page draws its keys over the canvas, at the top right; for a signed-in player the third key is wide. | Move the game's words 70 page pixels down or more in its C# (`AGENTS.md`, "Before you say that it works"). It needs a Unity build, so look before the build. |

## The build

| What we saw | Cause | Fix |
|---|---|---|
| Unity Hub has no command line. | Hub 4 on Windows is a store package, and it refuses `--headless`. | The Unity CLI (`unity`): `unity install <version> -m webgl`, `unity build`. |
| `unity projects create` says that it needs a sign-in. | It wants to make a cloud project. | `--no-cloud`. |
| `unity build --target WebGL` fails. | The web target needs a build method of the project's own. | `--execute-method WebBuild.Run` (`Assets/Editor/WebBuild.cs`). |
| (Not seen: kept from happening.) A material made in code from a shader that no asset names can be missing in a build. | A build takes only the shaders that an asset of the project uses. | `WebBuild.cs` makes `Assets/Resources/NanoPaint.mat` (URP Simple Lit; the built-in pipeline's Standard in a project with no URP), and the game loads it by name. |
| (Not seen: kept from happening.) A build with Gzip files, or with "Decompression Fallback", does not load from the Worker. | The Worker gives only `.br` files the headers that a browser needs. | `WebBuild.cs` sets Brotli and turns the fallback off before each build. |
| A C# fault costs a whole build's wait. | The starter had no step that compiles the scripts and builds nothing. | `WebBuild.Check`: the compile alone. 12 to 18 seconds after a project's first call; `error CS` in the log and exit code 1 with a fault. |
| The disk is nearly full in the middle of the install (19 GB free fell to 3 GB). | The download and the unpacked editor are on the disk at the same time: about 16 GB at the peak, 10 GB after. A project's `Library` is 2.2 GB more. | Have 20 GB free before the install. |

## Cloudflare

| What we saw | Cause | Fix |
|---|---|---|
| The old page for about a minute after a deploy. | Cloudflare keeps its packed copy of a static file for a short time. | Wait, then load again. |
| The deploy ends with a red error about cron triggers (code 10072). | The Workers Free plan gives an account 5 timed jobs. | `"crons": []` in `wrangler.jsonc`; payments are found while the pay screen is open, when anyone opens the game, and by "Check payments" in the admin, each only until 75 minutes after the order's start. |
