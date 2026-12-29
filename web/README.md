# The web side of the nano133 Unity starter

A Cloudflare Worker that serves a Unity 6 web build and sells looks for Nano (XNO) with the nano133 kit
(`@nano133/nanoterra`). The money goes straight from the player's wallet to the creator's address. The server holds no
key.

It starts in **test mode**: every pay screen says "TEST MODE: DO NOT PAY", and no real address is shown.

## How it fits together

```
the browser
  GET /                 -> the Worker: the build's index.html, with a nonce and the shop's two lines added
  GET /Build/*          -> the Worker: the build's files, the .br ones with "Content-Encoding: br" and their real type
  GET /shop/*           -> Cloudflare's static files (this folder's build), no Worker
  /api/*                -> the Worker: the kit's shop and player sign-in, on D1
  GET /admin            -> the Worker: the admin's page, a small page of its own with its own policy
  GET /admin/*          -> Cloudflare's static files (the admin's script and stylesheet), no Worker
  /api/admin/*          -> the Worker: the kit's admin, behind the kit's guard
  /api/admin-signin/*   -> the Worker: the kit's admin sign-in (the owner's wallet, passkey or Nanoterra account)
  /nanoterra/*          -> the Worker: the kit's Sign in from Nanoterra
  GET /nano-game.json   -> the Worker: the listing file that Nanoterra's "Launch my game" reads

the page
  the engine's canvas   (Unity, WebAssembly, one thread)
  the kit's sheets      (the Looks sheet, the pay sheet, the sign-in sheet: over the canvas)
  the bridge            one line each way (the page's half is the kit's; the game's half is Assets/Plugins/NanoPage of the Unity project)
```

**Where the Unity project is.** This folder works in two layouts, and it finds the project itself
(`scripts/unity-project.mjs`). In a game of your own, this folder is inside the Unity project, beside `Assets`: the
project is the folder above (`..`), when that folder holds `Assets` and `ProjectSettings`. In the starter, this
folder is beside the project, which is the folder `unity`: the project is `../unity`. Below, `<project>` is that
folder.

**Where the build is.** `npm run game` copies Unity's Web build into `public/unity`, and this folder's build copies
it to `dist/client/unity`. So the game is part of the site's static files: no bucket. One static file of a Worker may
be 25 MiB; the starter's whole build is 10.6 MB, and `npm run game` stops at a file that is too big.

**Why the Worker serves it all the same.** Unity writes its big files with Brotli already applied
(`Build/Web.wasm.br`). A browser can use one only when the answer says `Content-Encoding: br` and has the type of the
file inside (`application/wasm`). Cloudflare's static files do not say that, so the Worker runs first for `/unity/*`
(`wrangler.jsonc`, `run_worker_first`), answers "not found" there, and gives the files at `/` and `/Build/...` itself
(`src/worker/game.ts`).

**Why the page is not in this folder's build.** The game's page is the Unity project's own template
(`<project>/Assets/WebGLTemplates/Nano/index.html`), a file of the Unity build. The Worker adds two lines to it as it
goes out (`HTMLRewriter`): the shop's stylesheet and the shop's script, and a nonce on the page's own inline blocks.
So a new shop needs no new Unity build, and a new Unity build needs no change here.

**The headers.** The build runs on one thread, so the page needs no cross-origin isolation. The security policy has
one addition for the engine: `'wasm-unsafe-eval'` for scripts (`src/shared/security.ts`).

## Run it on this computer

```sh
npm install
npm run game        # copies <project>/Builds/Web (Unity's Web build) into public/unity: a second
npm run up          # starts the game's server and keeps it running: it prints the address (http://127.0.0.1:8787)
npm run down        # stops it
npm run check       # the type checks, the tests and the build: run it before a push or a deploy (under a minute on a fast computer; 3 to 4 minutes on our Windows build PC)
```

The server prints its address as `http://127.0.0.1:8787` on Windows and as `http://localhost:8787` on a Mac. On
Windows it listens on `127.0.0.1` only (IPv4), so a program that forwards a port to it must name `127.0.0.1`, not
`localhost`. In a browser on the same computer both addresses open the game.

`npm run up` runs `npm run dev` (the build of the shop and the admin, the local database's tables, the Worker) as a
process of its own: it still runs after the command window, or the AI helper, that started it ends. It stops this game's
older server first, so there is one server and it has the newest build. Its output is in `.wrangler/dev-server.log`.
`npm run down -- --port 8787` stops the server on that port, also one that another window started. Use it only when that
server is this game's. `npm run dev` alone still works: it runs in the window, and it ends with it.

**After `npm run game`, `npm run build` or `npm run check`, start the server again (`npm run up`).** The server gives
the files of `dist/client`, which only a build writes. A second server of one game gets the next port (8788) and
shares the local database with the first: keep one.

`npm run game` takes the folder that the Unity build makes (`WebBuild.Run`; the top README has the command):
`../Builds/Web` in a game of your own (this folder inside the Unity project), and `../unity/Builds/Web` in the
starter. It prints the folder that it took. `npm run game -- --from <folder>` takes a build from another folder, for
example one copied from a build computer.
The build is not in git: it is a build result, and it holds Unity's engine. `npm run build` is two builds: the
shop's (`vite.config.ts`), then the admin's (`vite.admin.config.ts`) into the same folder. Neither one is the engine's
build.

The tests need no engine build, no network and no wallet.

### Try a look on this computer

Signing in needs a wallet app on a phone, and a phone cannot reach `localhost`. So on this computer nobody can sign
in, and a look with a price has no Wear key. Two ways to see a look on the character all the same:

**A test player.** It is a signed-in player in the local database, with the looks that you name.

```sh
npm run player -- --all        # or: npm run player -- <look id> <look id>
npm run player -- --remove     # takes the test players out again
```

It prints one line to paste into the browser's console on the game's page. Then open the shop: each look that the
test player owns has a Wear key. A test player of `--all` has no Buy key. To see the pay screen, make a test player
with no look (`npm run player`) and press Buy two times: the order is a test order, and the local server reads the
XNO price from the internet for it (the tests never do). `--remove` takes the test players' orders out too. The script writes only to the database on this computer (`.wrangler`). It cannot
write to the database on Cloudflare, where only a paid order gives a look.

**One line in the console.** The page tells the game the look as one line, and anyone can type that line:

```js
window.nanoPage.set("body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0")
```

The character changes at once. This tests the game's C# alone, not the shop. It is also why a look may never change
a rule: every player can type it.

### For a browser that a program drives

- `<html data-game-loaded>`: the engine has started. `<html data-game-there>`: the game ran its first frame and its
  half of the bridge is on the page; the page's keys show from then on.
- `<html data-game-body>`: what the game answered for the Nanoterra character, as JSON (`"ok":1` when it took the
  body). It is the same for every body, so a picture tells which one shows.
- `<html data-bar="1">`: a controller's Start opened the page's keys, and the game waits. `<html data-n133-input="pad">`:
  the controller was the last input (the kit sets it). A program has no controller: put one mapped pad in place of
  `navigator.getGamepads` before the page loads, then dispatch `gamepadconnected`. Change its `timestamp` every few
  milliseconds, as a real one does: Unity reads nothing from it otherwise (the top `LEARNED.md`).
- `<html data-game-worn>`: the newest `worn` line that the game told the page, as JSON. It proves what the character
  shows.
- The page's own keys are in `#shop-ui`, with the class `shop-key`. The kit's sheets have the kit's own classes
  (`n133s-...`): read them from the page, they are not this folder's. In the kit's 0.41: a look's key (Wear or Buy)
  is `.n133s-look:nth-child(n) .n133s-btn`, the offer's second Buy is `.n133s-offer-key`, and a sheet's close key
  is `.n133s-close`.
- Wait for `data-game-there` before a click on "Shop". A click before the first frame finds no key.
- A headless Chrome draws the game with WebGL 2. On a Mac, `--use-angle=metal --enable-gpu` gives it the real GPU.

### What a player clicks

The Shop key opens the looks, each with its price. Buy on a look shows that look's offer, with a second Buy key. The
second Buy makes the order and shows the pay screen: in test mode it says "TEST MODE: DO NOT PAY" and has no address
(where the QR code would be, there is a grey blur with the stamp over it).
A player who is not signed in sees the offer after the first Buy, and the sign-in choices after the second. The
stamp's words are on two lines in the page's text ("TEST MODE:", then "DO NOT PAY"). The key at the top right shows
the signed-in player's own address: the pay screen itself has none. The local server reads the XNO price from the
internet (CoinGecko) for a test order: it sends nothing else out of this computer.

### Keep the server running

`npm run up`, above. On Windows it starts the server through Windows' own process service
(`Invoke-CimMethod -ClassName Win32_Process -MethodName Create`), because a child process ends with the session or
the job of the program that started it. Two lab runs proved that way by hand before the script had it: the server
still answered after the helper's own program ended. `npm run down` stops the server with every process that it
started (on Windows: `taskkill /PID <id> /T /F`).

On Windows, PowerShell shows a red "NativeCommandError" for a program that writes to its error stream while its
output goes to a file (`git pull`, vite's `[EVAL]` warning). That is not a failure: read the exit code.

## Put it online

Before the first time: run the check (`npm run check`), and save the game in a git history. If the game's server runs
on this computer, start it again after the check (`npm run up`): the check writes `dist/client` again, and a server
that ran through that can answer 404 for the admin's files. The game's `.gitignore` keeps the build folders and the
secret files out of the history: use it as it is. Two things look like a secret and are not: the public test numbers
in `src/worker/warm.ts`, and the keys and tokens that the tests make new at each run. `npm install` can print a count of vulnerabilities (with
`npm audit fix --force`) and a warning about install scripts: do not run the audit fix, which changes the packages.
Go on to the check.

Once:

```sh
npx wrangler whoami                     # is this computer connected to a Cloudflare account already?
npx wrangler login                      # only if it is not: it opens Cloudflare's page in a browser
npx wrangler d1 create <your-game>
```

`whoami` prints the account's email address and its id: keep both out of a file and out of a chat. It also prints the
path of the file that holds the sign-in: do not open that file. Other commands print the id too (a failed deploy has
it in an address and in a link), so mask an email address and a 32-digit id before a command's output goes into a
file. When nobody is
signed in, `whoami` still ends with exit code 0: read its words ("You are not authenticated"). Wrangler then offers
`wrangler deploy --temporary`, which puts a Worker in a temporary account that is not yours. **Never use
`--temporary`:** the game belongs in your own account. `wrangler login` needs one click in a browser on this
computer, and it waits 2 minutes for that click: if it ends with "Timed out waiting for authorization code", run it
one more time. With nobody there to click, stop: nothing is online, and the check and the history are done. After each
`create`, wrangler asks "Would you like Wrangler to add it on your behalf?". Say no: `wrangler.jsonc` has the
database already, and a yes adds a second, wrong one. Copy only the database's id into the file. In a shell
with no keyboard (an AI helper's), wrangler answers its questions itself, and says so ("Using fallback value in
non-interactive context"): no for the `create`, and yes for the tables question of the first deploy. Read each answer
in the output, and check after the `create` that `wrangler.jsonc` has no new lines.

Then put your own names in two places: `name` and the database's name and id in `wrangler.jsonc`; the game's words in `src/shared/game.ts` (its name, one line, the creator's name). The game's own domain goes in the three texts of `src/shared/scheme.ts`, once, before your first passkey (then `npm test` prints the two vectors for `test/scheme.test.ts`).
The two pictures of the listing (`public/art/wide.jpg` and `tall.jpg`) are the starter's own game: make your game's
own before you send the game to Nanoterra. The rule, which `test/listing.test.ts` checks: a JPEG under 1 MB each, the
wide one 960 x 540 or more, the tall one 540 x 720 or more. 1600 x 900 and 900 x 1600 are good sizes. To take them
from the game: a browser window of the picture's size, the page's own keys hidden (`#shop-ui`), saved as JPEG.
The names can be set before the game goes online. The database's id cannot: `wrangler d1 create` prints it, so leave
the zeros until then (zeros there mean: this game is not online yet). The `name` in `package.json` shows only in
npm's own output: change it or leave it.

For each new Unity build:

```sh
npm run game                            # the Unity build into public/unity
npm run deploy                          # the web side's build (with the game in it), new database tables, the Worker
```

The first `npm run deploy` asks if it may apply the database's tables ("About to apply 4 migration(s)"): yes. The
deploy uploads the game's files with the rest of the site (10.6 MB for the starter: some seconds). For about a
minute after a deploy, Cloudflare can still give the older page. After `wrangler.jsonc` changed (the database's id),
run the check one more time before you save the file in the history.

A change to the web side alone needs only `npm run deploy`: no Unity build.

The game works on the free `workers.dev` address. The Workers Free plan gives an account 5 timed jobs (cron
triggers), so the starter asks for none: `"crons": []` in `wrangler.jsonc`. A payment is found while the pay screen
is open, when anyone opens the game, and by "Check payments" in the admin's Sales tab: each only until 75 minutes after
the order's start. With a free cron trigger in your account, write `["*/10 * * * *"]` there: the Worker then looks for
payments every 10 minutes too. A deploy that asks for a timed job in an account with none left ends with a red `ERROR`
(code 10072) and exit code 1, after it deployed the Worker.

To check the live game: `/api/config` must say `"testMode": true` and the page must show the red "Test mode" mark
until the creator turns test mode off. The pay screen opens only for a signed-in player, and `npm run player` makes a
player on this computer only: on the live address a person signs in with a wallet. There the session cookie's name is
`__Host-session`, not `session`. On the pay screen the words "TEST MODE:" and "DO NOT PAY" are on two lines. A new
browser takes about 10.6 MB from the network for the first load of a game of the starter's size, and shows the first
frame after 4 to 5 seconds on a fast line.

To take a game offline, delete two things: the Worker (`npx wrangler delete`) and the database
(`npx wrangler d1 delete <name>`). Cloudflare's page deletes the Worker alone: the database stays until it is deleted
too.

## Sell for real

1. Put your own Nano address in `RECEIVE_ADDRESS` (`wrangler.jsonc`). It is public. Never put a seed, secret words or
   a private key in any file or any chat: the game needs none.
2. Play it in test mode on the live address.
3. Set `TEST_MODE` to `"off"` and deploy.

## The looks

`looks.json` holds them: an `id`, a `name`, a price in US dollars (`priceUsd`) and a `change` (a `body` colour, an
optional `hat` and `hatColor`). One look must be free. The page sends the worn look to the game as one line
(`stateLine` in `src/shared/looks.ts`: the kit's words), and the game paints the body and builds the hat (in the starter:
`unity/Assets/Scripts/StarterGame.cs`, `Read`).

A hat is one of the kit's four words: `cap`, `beanie`, `crown`, `tophat`. The list is the kit's
(`@nano133/nanoterra/looks`), and a game cannot add a word to it. The game's C# decides what shape each word builds,
so the shape is the game's own; a new shape needs a new Unity build. A new colour or price needs only
`npm run deploy`.

A look changes how the character looks, and nothing else.

## The admin (`/admin`)

A private page for the owner: the money, the looks, the sales, the players and the settings. It is the
kit's admin, used as it is. The wallet of `RECEIVE_ADDRESS` opens it (Berry Wallet or Nautilus), for one day. It
works on the live address only: a wallet app on a phone cannot reach `localhost`.

- **Two more ways in, after the wallet.** A passkey: the owner signs in with the wallet once, then Settings, "Passkeys", "Add a passkey" (set the
  game's own domain in `src/shared/scheme.ts` first: "Put it online"). It
  belongs to one address for good, so the owner adds a new one when the game moves to its own domain. "Continue with Nanoterra": the person
  who is signed in at nanoterra.party with a passkey as this game's creator, when `RECEIVE_ADDRESS` is that account's address or a wallet linked
  to it. It shows when the game has `NANOTERRA_CLIENT_ID` and `NANOTERRA_SECRET`, and it trusts Nanoterra with `/admin`, never with the
  money. An owner who does not want it takes the `nanoterra` line out of `adminSigninOf` (`src/worker/admin.ts`).
- The Worker answers `/admin` itself, with a policy that allows this site's own files, the kit's person check
  (Cloudflare Turnstile, named in the policy when it is off too) and nothing that the engine's page needs. The engine's
  page and its policy are not changed by it.
- The Looks tab shows the kit's flat picture of each look. The engine draws the game's character, so this page cannot.
- The Looks tab never changes the game. "Copy for my AI" in its Draft bar gives a text for an AI helper, which changes
  `looks.json`.
- Game switches (Settings, "Set once") has five switches: the character (`nanoterra` or `own`), Sign in from
  Nanoterra (`exchange`, `ticket` or `none`), the friends list (`nanoterra`, `own` or `off`), the Nanoterra emotes and
  free play (`on` or `off`). The kit's `dist/admin/switches.d.ts` has the words. Four of them start from
  `gameDefaults` in `src/worker/admin.ts`, and free play starts as `on`. The starter's words are right for a game that
  copied this folder. A test reads `gameDefaults` itself, so a game with another word changes that one line and no
  test.
- **A press in Game switches is saved, and it changes nothing.** No route of this starter reads the switches. Their
  own words say that two of them are part of the listing file; in this starter the listing file's words are fixed in
  `src/worker/index.ts` (`listing`). Tell the owner so.

The five tabs, for a helper who cannot sign in on this computer:

| Tab | What it holds |
|---|---|
| Home | The setup steps (each "Done" or with "How to fix") until the game can sell; then the money, one To do, the latest sales and the best sellers |
| Looks | Each look as a tile with its name, its price and its colour, a sheet to change it, and the Draft bar. No Rounds: this game sells no rounds |
| Sales | "Send back" (each with "I sent it"), each sale, the key "Check payments", and "Payment with no sale" with its key "Check the address" |
| Players | The looks that each player owns, with a search, filters and Copy |
| Settings | "Sometimes": the admin's sign-ins and Theme. "Set once": Game switches and Game details (the address, the nodes, the price) |

While `RECEIVE_ADDRESS` is the example address, the page says "No owner address yet" and `/api/admin/summary` answers
403: nobody holds that address, so nobody can sign in.

Good to know on this computer:

- Only the sign-in screen shows. A wallet app on a phone cannot reach `localhost`, and the starter has no test login
  for the admin, on purpose (`npm run player` makes a player, never an admin).
- A clean load of `/admin` prints two errors in the browser's console: 401 for `/api/admin/summary` (the guard at
  work) and 404 for `/favicon.ico`. Neither is a fault.
- The timed job (`crons`) does not run under `npm run dev`. It runs online.
- The owner's passkeys use the scheme of `src/shared/scheme.ts`, which is frozen after its first use (put your own name in it first). The players have no passkey yet.
- Both builds print an `[EVAL]` warning for `nanocurrency-web`. It is that package's own, and it did no harm.
- If the game's page answers 404, `public/unity` is empty or the server ran through a build: `npm run game`, then
  `npm run up`.

## The tests

| File | What it holds |
|---|---|
| `test/kit.test.ts` | The kit's own money rules and the store rules of the player's sign-in and of the admin's, run on this game's D1 tables. |
| `test/api.test.ts` | The API: a visitor, another site, a signed-in player; test mode has no address; a paid order gives the look once. |
| `test/purchases.test.ts` | A payment is found after the buyer closed the page, and a new migration keeps every purchase. |
| `test/page.test.ts` | The security policy, a game file's address, the Brotli answers, the lines of the bridge, and the admin's page. |
| `test/admin.test.ts` | The kit's admin rules on this Worker: its conformance suite, its sign-in chain contract and its store contract. |
| `test/nanoterra.test.ts` | The kit's rules of Sign in from Nanoterra on this Worker, and that `/api/me` gives the player's character. |
| `test/listing.test.ts` | The listing file (`/nano-game.json`) by Nanoterra's rules, its two pictures, and that a real address keeps test mode. |
| `test/scheme.test.ts` | The passkey scheme is the one of the first day: two fixed vectors. |

Write a new test only when a fault can lose money, lose a player's progress, or open an account: a look, a layout,
words, a sound or a new feature gets none. Never delete or weaken a money, sign-in, wallet-key or saved-data test to
make a change pass. Those are all of `kit`, `api`, `admin`, `purchases`, `nanoterra` and `scheme`, and in `page` and `listing` the
cases on the security policy and headers, `/admin`, the creator's address and test mode. When a change breaks any other
test, delete it: do not repair it.

**The tests name no game.** They take the game's name from `src/shared/game.ts`, the looks from `looks.json`, and the
game's C# from every `.cs` file under `<project>/Assets`. A game that copied this folder changes no test. What
`test/page.test.ts` asks of that C#: the four words of the page's line and the four hat words, each in quotation
marks, and the pieces of the line `worn body=… hat=… hatcolor=… sheet=…` that the game says back. The top
`AGENTS.md`, "In a game of your own", has the exact pieces.

## Sign in from Nanoterra

The kit's part is `src/worker/nanoterra.ts`. A player who is signed in at nanoterra.party presses Play there and arrives
here signed in. The game needs a client id and a secret for that. Until it has them `/nanoterra/start` answers 503 "not
set up", and that is right. The listing file says `signin: "exchange"` before the two exist.

**Connect my game** (kit 0.41.0). After the game is online and sent, press **Connect my game** on
[nanoterra.party/launch](https://nanoterra.party/launch). The game makes its own secret, keeps it in its database (D1)
and sends Nanoterra only a hash of it. You copy nothing. Press it again to make a new secret. `/admin` then offers
"Continue with Nanoterra" too: your game trusts Nanoterra with its admin page, never with your money. (If you do not want
that, take the `nanoterra` line out of `adminSigninOf` in `src/worker/admin.ts`.)

**By hand**, if you want to: get the client id and the secret on the same page, put the id in `NANOTERRA_CLIENT_ID`
(`wrangler.jsonc`) and add the secret with `npx wrangler secret put NANOTERRA_SECRET` (never in a file). A secret that you
set by hand wins over Connect my game.

This part cannot be tried on this computer: Nanoterra calls your live game.

## Not here

The Nanoterra friends window and emotes, passkeys for the players, plays that cost money, and the try-on stage of the kit's shop.
