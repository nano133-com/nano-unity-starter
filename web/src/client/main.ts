// The shop on the Unity page. The Worker adds this script to the game's page (src/worker/game.ts); the game itself is
// the engine's canvas, and nothing here draws in it.
//
// The parts are the nano133 kit's, mounted as the nano133 game starter mounts them (its src/client/main.ts): the Looks sheet
// and the pay sheet (`mountShop`) and the player's sign-in sheet (`mountPlayerSignin`). This file gives them what is this
// game's: what the player owns and wears, and the line of state that shows a look on the character in the engine (looks.ts; the bridge is the kit's).

import "@nano133/nanoterra/shop/style.css";
import "@nano133/nanoterra/player-signin/style.css";
import "./style.css";
import { mountPlayerSignin } from "@nano133/nanoterra/player-signin/panel";
import { mountShop, qrSvg } from "@nano133/nanoterra/shop/panel";
import { GAME } from "../shared/game";
import { FREE_LOOK, isOutfit, LOOKS, outfitById, stateLine, type Outfit } from "../shared/looks";
import { get, post, type Config, type Me } from "./api";
// The page's half of the bridge is the kit's. Its path says "unreal" (the first engine it was made for); the contract is
// the same for Unity: window.nanoPage.set(line) to the game, a 'nano-game' event from it (the game's half: NanoPage.jslib).
import { onWorn, tellGame, whenGameIsThere } from "@nano133/nanoterra/unreal";
import { personCheck } from "./turnstile";

const WORN_KEY = "worn.v1";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}
const shortAddress = (a: string) => `${a.slice(0, 10)}…${a.slice(-6)}`;

// ---- the page's own parts: a bar with two keys, over the engine's canvas ----

const testFlag = el("span", { class: "shop-pill", hidden: "" }, "Test mode");
const shopKey = el("button", { class: "shop-key", type: "button" }, "Shop");
const accountKey = el("button", { class: "shop-key", type: "button", "aria-haspopup": "true" }, "Sign in");
const menuAddress = el("p", { class: "shop-menu-address" });
const signOutKey = el("button", { class: "shop-key shop-key-wide", type: "button" }, "Sign out");
const menu = el("div", { class: "shop-menu", role: "group", "aria-label": "Your account", hidden: "" }, el("p", {}, "Signed in as"), menuAddress, signOutKey);
const bar = el("div", { class: "shop-bar" }, testFlag, shopKey, accountKey);
/** The sheets' parent. The kit's colour tokens are set on it (style.css). */
const root = el("div", { id: "shop-ui", class: "shop-ui" }, bar, menu);
document.body.append(root);

let config: Config = { name: GAME.name, testMode: true, turnstileSiteKey: null };
let me: Me = { address: null, owned: [], admin: false };
let shopOpen = false;
let signinOpen = false;

// ---- the look ----

const owns = (look: Outfit) => look.priceUsd === 0 || me.owned.includes(look.id);

/** The look that the player wears: the one they chose, while they own it; else the free one. */
function wornLook(): Outfit {
  let id: string | null = null;
  try {
    id = localStorage.getItem(WORN_KEY);
  } catch {
    // Storage may be off (a private window).
  }
  const look = outfitById(id);
  return look && owns(look) ? look : FREE_LOOK;
}

/** Tells the game what to show: the worn look, and that it waits while a sheet is open. */
function showInGame() {
  const sheetOpen = shopOpen || signinOpen || !menu.hidden;
  tellGame(stateLine(wornLook(), sheetOpen));
}

function wear(look: Outfit) {
  try {
    localStorage.setItem(WORN_KEY, look.id);
  } catch {
    // The look then lasts for this visit only.
  }
  showInGame();
}

/** Reads the player again (`/api/me`): a payment may have been found while the shop was closed (the scan runs every 10 minutes too). */
async function refreshMe() {
  if (!me.address) return;
  const fresh = await get<Me>("/api/me").catch(() => null);
  if (!fresh) return;
  const changed = fresh.owned.join() !== me.owned.join() || fresh.address !== me.address;
  me = fresh;
  if (changed) {
    renderAccount();
    shop.refresh();
    showInGame();
  }
}

// ---- the shop: the kit's Looks sheet and pay sheet ----
// The server decides every price. In test mode the pay sheet says "TEST MODE: DO NOT PAY", with no QR code and the wallet key off.

const shop = mountShop(root, {
  looks: LOOKS,
  key: false,
  owned: () => me.owned,
  signedIn: () => Boolean(me.address),
  // Buy when nobody is signed in: the sign-in sheet first. The shop's sheet is a modal dialog, so it closes while the sign-in sheet is open.
  signIn: async () => {
    shop.close();
    return signIn();
  },
  worn: (look) => wornLook().id === look.id,
  wear: (look) => {
    if (isOutfit(look)) wear(look);
  },
  // A paid order gave this look: it is the player's now, and they wear it.
  onOwned: (lookId, look) => {
    if (!me.owned.includes(lookId)) me = { ...me, owned: [...me.owned, lookId] };
    if (isOutfit(look)) wear(look);
    void refreshMe();
  },
  personCheck: (box) => personCheck(config.turnstileSiteKey, box),
  // The server refused an order with 401: the session ended. The player is signed out here too.
  onSessionEnd: () => {
    me = { address: null, owned: [], admin: false };
    renderAccount();
    showInGame();
  },
  onOpen: () => {
    shopOpen = true;
    showInGame();
    void refreshMe();
  },
  onClose: () => {
    shopOpen = false;
    showInGame();
  },
});

// ---- the account ----

function renderAccount() {
  // A player who came from Nanoterra sees the name that Nanoterra sent (as text, never as HTML).
  accountKey.textContent = me.address ? (me.username ?? shortAddress(me.address)) : "Sign in";
  accountKey.setAttribute("aria-label", me.address ? `Signed in as ${me.username ?? me.address}` : "Sign in with Nano");
  menuAddress.textContent = me.address ?? "";
  if (!me.address) menu.hidden = true;
}

// The player's sign-in: the kit's sheet, with the three wallet apps. No passkey for now.
const signinSheet = mountPlayerSignin(root, {
  name: GAME.name,
  passkey: false,
  qr: (text) => el("div", { class: "shop-qr" }, qrSvg(text, "QR code to sign in with your wallet")),
  personCheck: (box) => personCheck(config.turnstileSiteKey, box),
});
const signinRoot = root.querySelector<HTMLElement>(".n133-signin.n133s-sheet");
if (signinRoot)
  new MutationObserver(() => {
    signinOpen = signinRoot.dataset.open === "true";
    showInGame();
  }).observe(signinRoot, { attributes: true, attributeFilter: ["data-open"] });

/** Opens the sign-in sheet. True when a player is signed in after it (the page has read them again). */
async function signIn(): Promise<boolean> {
  const player = await signinSheet.open();
  if (!player) return false;
  me = await get<Me>("/api/me").catch(() => ({ address: player.address, owned: [], admin: false, via: player.via }));
  renderAccount();
  showInGame();
  return Boolean(me.address);
}

shopKey.addEventListener("click", () => {
  menu.hidden = true;
  shop.open();
});
accountKey.addEventListener("click", () => {
  if (!me.address) return void signIn();
  menu.hidden = !menu.hidden;
  showInGame();
});
signOutKey.addEventListener("click", async () => {
  await post("/api/signout").catch(() => null);
  me = { address: null, owned: [], admin: false };
  renderAccount();
  shop.refresh();
  showInGame();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !menu.hidden) {
    menu.hidden = true;
    showInGame();
    accountKey.focus();
  }
});

// ---- what the game says back ----
// The newest "worn" line is on <html data-game-worn> (the kit writes it there): a test reads what the game shows.

onWorn(() => {});
// The game runs its first frame: show the keys (style.css).
whenGameIsThere(() => void (document.documentElement.dataset.gameThere = "1"));

// ---- start ----

renderAccount();
showInGame();
(async () => {
  try {
    [config, me] = await Promise.all([get<Config>("/api/config"), get<Me>("/api/me")]);
  } catch {
    // The game still plays without the server; buying waits until it answers.
  }
  testFlag.hidden = !config.testMode;
  renderAccount();
  shop.refresh();
  showInGame();
})();
