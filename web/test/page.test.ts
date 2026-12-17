// What the Unity page needs from this Worker: a policy that lets the engine run and nothing more, the right answer for
// each file of the build (Unity's Brotli files most of all), and a line of state that the game's C# can read. And the
// admin's page (/admin): the Worker's own answer, with a policy of its own.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readLine } from "@nano133/nanoterra/engine";
import { OUTFITS, stateLine } from "../src/shared/looks";
import { GAME } from "../src/shared/game";
import { adminContentSecurityPolicy, contentSecurityPolicy, headersFile, securityHeaders } from "../src/shared/security";
import { ADMIN_HTML } from "../src/worker/admin-page";
import type { Env } from "../src/worker/env";
import { gamePath, serveGame } from "../src/worker/game";
import worker from "../src/worker/index";
import { unityProject } from "../scripts/unity-project.mjs";

const rules = (policy: string) => new Map(policy.split("; ").map((r) => [r.split(" ")[0]!, r.split(" ").slice(1)]));

describe("the headers", () => {
  it("allow what the game's page does, and nothing more", () => {
    const p = rules(contentSecurityPolicy("abc"));
    expect(p.get("default-src")).toEqual(["'none'"]);
    // The page's own inline blocks by nonce, and WebAssembly; never 'unsafe-inline' or 'unsafe-eval'.
    expect(p.get("script-src")).toEqual(["'self'", "'nonce-abc'", "'wasm-unsafe-eval'", "https://challenges.cloudflare.com"]);
    expect(p.get("style-src")).toEqual(["'self'", "'nonce-abc'"]);
    expect(p.get("connect-src")).toEqual(["'self'"]);
    expect(p.get("frame-ancestors")).toEqual(["'none'"]);
    expect(contentSecurityPolicy("abc")).not.toMatch(/unsafe-inline|'unsafe-eval'/);
  });

  it("give the shop's own files (no nonce) a policy with no inline script at all", () => {
    expect(rules(contentSecurityPolicy(null)).get("script-src")).toEqual(["'self'", "'wasm-unsafe-eval'", "https://challenges.cloudflare.com"]);
  });
});

describe("a game file's address", () => {
  it("is the page, or a file in one of the Unity build's folders", () => {
    expect(gamePath("/")).toBe("index.html");
    expect(gamePath("/index.html")).toBe("index.html");
    expect(gamePath("/Build/Web.wasm.br")).toBe("Build/Web.wasm.br");
    expect(gamePath("/StreamingAssets/a/b.json")).toBe("StreamingAssets/a/b.json");
  });

  it("is never another file of the site, a folder, or a path that climbs", () => {
    for (const p of ["/unity/index.html", "/unity/Build/Web.wasm.br", "/_headers", "/Build/", "/Build/../secret", "/Build/a/..%2f..%2fb", "/Build//x", "/shop/shop.js", "/%E0%A4%A"]) expect(gamePath(p), p).toBeNull();
  });
});

/** The site's files in memory: the Unity build is the folder /unity of them. */
function siteFiles(files: Record<string, string>): { fetcher: Fetcher; asked: string[] } {
  const asked: string[] = [];
  const fetcher = {
    async fetch(req: Request) {
      const path = new URL(req.url).pathname;
      asked.push(path);
      if (!(path in files)) return new Response(null, { status: 404 });
      const etag = `"${path.length}-${files[path]!.length}"`;
      if (req.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
      return new Response(req.method === "HEAD" ? null : files[path]!, { status: 200, headers: { ETag: etag, "Content-Type": "application/octet-stream", "Content-Length": String(files[path]!.length) } });
    },
  } as unknown as Fetcher;
  return { fetcher, asked };
}

describe("a game file's answer", () => {
  const PAGE = "<!DOCTYPE html><html><head><style>a{}</style></head><body><script>1</script><script src=\"Build/Web.loader.js\"></script></body></html>";
  const site = siteFiles({ "/unity/index.html": PAGE, "/unity/Build/Web.wasm.br": "BR-WASM", "/unity/Build/Web.data.br": "BR-DATA", "/unity/Build/Web.framework.js.br": "BR-JS", "/unity/Build/Web.loader.js": "LOADER", "/secret.txt": "no" });
  const env = { ASSETS: site.fetcher } as unknown as Env;
  const get = (path: string, headers: Record<string, string> = {}, method = "GET") => serveGame(new Request(`http://game.test${path}`, { method, headers }), env);

  it("says that a Unity .br file is Brotli, with the type of the file inside (a browser needs both to start the game)", async () => {
    for (const [path, type] of [["/Build/Web.wasm.br", "application/wasm"], ["/Build/Web.data.br", "application/octet-stream"], ["/Build/Web.framework.js.br", "text/javascript"]] as const) {
      const r = await get(path);
      expect(r.status, path).toBe(200);
      expect(r.headers.get("Content-Encoding"), path).toBe("br");
      expect(r.headers.get("Content-Type"), path).toBe(type);
      expect(r.headers.get("Cache-Control"), path).toBe("no-cache, no-transform");
    }
    expect(await (await get("/Build/Web.wasm.br")).text()).toBe("BR-WASM");
  });

  it("gives a plain file with no encoding, and a short answer when the browser has the file", async () => {
    const r = await get("/Build/Web.loader.js");
    expect(r.headers.get("Content-Encoding")).toBeNull();
    expect(r.headers.get("Content-Type")).toBe("text/javascript");
    expect((await get("/Build/Web.loader.js", { "If-None-Match": r.headers.get("ETag")! })).status).toBe(304);
  });

  it("is 404 outside the build, and 405 for anything but a read", async () => {
    expect((await get("/Build/nope.js")).status).toBe(404);
    expect((await get("/secret.txt")).status).toBe(404);
    expect((await get("/unity/index.html")).status).toBe(404);
    expect((await get("/Build/Web.wasm.br", {}, "POST")).status).toBe(405);
  });

  it("only ever reads the build's own folder of the site's files", async () => {
    site.asked.length = 0;
    // (The page itself is not asked here: its answer needs HTMLRewriter, which only the Workers runtime has.)
    for (const p of ["/Build/Web.wasm.br", "/Build/Web.loader.js", "/secret.txt", "/Build/../secret.txt", "/unity/index.html"]) await get(p);
    for (const asked of site.asked) expect(asked.startsWith("/unity/"), asked).toBe(true);
  });
});

// The game's own C#, whatever its files are named and wherever they are: every .cs file under the Unity project's
// Assets, as one text. The project is the folder above this one in a game of the owner's own, and ../unity in the
// starter (scripts/unity-project.mjs). The tests below name no file of the game, so they hold for a game that copied
// this folder.
const project = unityProject();
const sourceFiles = (dir: string, kind: RegExp): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sourceFiles(`${dir}/${e.name}`, kind) : kind.test(e.name) ? [`${dir}/${e.name}`] : []));
const gameCs = () => sourceFiles(`${project}/Assets`, /\.cs$/).map((f) => readFileSync(f, "utf8")).join("\n");

describe("the line of state for the game", () => {
  // The game's reader (the starter's: StarterGame.cs) takes these words, and the game's half keeps 255 characters.
  const line = /^body=[0-9a-f]{6} hat=(none|cap|beanie|crown|tophat)( hatcolor=[0-9a-f]{6})? sheet=[01]$/;
  it("is one short ASCII line for every look of looks.json", () => {
    for (const look of OUTFITS)
      for (const open of [true, false]) {
        const text = stateLine(look, open);
        expect(text, look.id).toMatch(line);
        expect(text.length).toBeLessThan(255);
      }
  });
  it("names only the words that the game's C# reads", () => {
    const cs = gameCs();
    for (const word of ['"body"', '"hat"', '"hatcolor"', '"sheet"', '"cap"', '"beanie"', '"crown"', '"tophat"']) expect(cs, word).toContain(word);
  });
});

describe("the lines that the game tells the page", () => {
  it("are read as a name and words", () => {
    expect(readLine("  worn body=none hat=cap  hatcolor=1c6e4f sheet=1 ")).toEqual({ name: "worn", words: { body: "none", hat: "cap", hatcolor: "1c6e4f", sheet: "1" } });
    expect(readLine("")).toEqual({ name: "", words: {} });
  });
  it("say the worn look back in the words that the page's reader reads", () => {
    // The game writes: "worn body=" ... " hat=" ... " hatcolor=" ... " sheet=" ...
    const cs = gameCs();
    for (const word of ['"worn body="', '" hat="', '" hatcolor="', '" sheet="']) expect(cs, word).toContain(word);
  });
  it("go through the names that the game's half puts on the window (the kit's page half uses exactly these)", () => {
    const half = readFileSync(`${project}/Assets/Plugins/NanoPage/NanoPage.jslib`, "utf8");
    for (const name of ["window.nanoPage", '"nano-game"', '"nano-page"']) expect(half, name).toContain(name);
    const kit = readFileSync("node_modules/@nano133/nanoterra/src/engine/index.ts", "utf8");
    for (const name of ["nanoPage", '"nano-game"', '"nano-page"']) expect(kit, name).toContain(name);
  });
});

describe("the admin's page", () => {
  /** Site files that count their reads. The admin's page must never come from them. */
  const reads: string[] = [];
  const files = { fetch: async (req: Request) => (reads.push(new URL(req.url).pathname), new Response(null, { status: 404 })) } as unknown as Fetcher;
  const env = { DB: undefined as unknown as D1Database, ASSETS: files } satisfies Env;
  const ask = (path: string, method = "GET") => worker.fetch(new Request(`http://game.test${path}`, { method }), env);

  it("is the Worker's own answer at /admin: a page with no data, that loads the admin's two files", async () => {
    reads.length = 0;
    const r = await ask("/admin");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(r.headers.get("Cache-Control")).toBe("no-cache");
    const html = await r.text();
    expect(html).toBe(ADMIN_HTML);
    expect(html).toContain('<link rel="stylesheet" href="/admin/admin.css" />');
    expect(html).toContain('<script type="module" src="/admin/admin.js"></script>');
    expect(html).toContain('<div id="admin-panel"></div>');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    // The game's name is text, never markup: an apostrophe in it is written as a code.
    expect(html).toContain(`<title>Admin · ${GAME.name.replace(/'/g, "&#39;")}</title>`);
    // No inline script, no inline style and no address: the page's policy allows no inline block, and the page holds no data.
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)|<style|\sstyle=|\son[a-z]+=|nano_/);
    expect(reads).toEqual([]);
  });

  it("names the two files as the admin's build writes them", () => {
    const build = readFileSync("vite.admin.config.ts", "utf8");
    expect(build).toContain('input: { admin: "src/client/admin.ts" }');
    expect(build).toContain('entryFileNames: "admin/[name].js"');
    expect(build).toContain('"admin/admin.css"');
    expect(readFileSync("package.json", "utf8")).toContain('"build": "vite build && vite build --config vite.admin.config.ts"');
  });

  it("has a policy of its own: this site's files only, and nothing that the game's page needs", async () => {
    const r = await ask("/admin");
    const policy = r.headers.get("Content-Security-Policy")!;
    expect(policy).toBe(adminContentSecurityPolicy());
    const p = rules(policy);
    expect(p.get("default-src")).toEqual(["'none'"]);
    expect(p.get("script-src")).toEqual(["'self'", "https://challenges.cloudflare.com"]);
    expect(p.get("style-src")).toEqual(["'self'"]);
    expect(p.get("img-src")).toEqual(["'self'"]);
    expect(p.get("connect-src")).toEqual(["'self'"]);
    expect(p.get("frame-src")).toEqual(["https://challenges.cloudflare.com"]);
    expect(p.get("base-uri")).toEqual(["'none'"]);
    expect(p.get("form-action")).toEqual(["'self'"]);
    expect(p.get("frame-ancestors")).toEqual(["'none'"]);
    expect(policy).not.toMatch(/unsafe|nonce-|blob:|data:|sha256-/);
  });

  it("has the other security headers of every answer of the Worker", async () => {
    const r = await ask("/admin");
    for (const [name, value] of Object.entries(securityHeaders())) if (name !== "Content-Security-Policy") expect(r.headers.get(name), name).toBe(value);
    expect(r.headers.get("X-Frame-Options")).toBe("DENY");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(r.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  });

  it("answers a HEAD with no body, and refuses anything but a read", async () => {
    const head = await ask("/admin", "HEAD");
    expect(head.status).toBe(200);
    expect(head.headers.get("Content-Security-Policy")).toBe(adminContentSecurityPolicy());
    expect(await head.text()).toBe("");
    const post = await ask("/admin", "POST");
    expect(post.status).toBe(405);
    expect(post.headers.get("Allow")).toBe("GET, HEAD");
  });

  it("has one address: another spelling is a file that the game does not have", async () => {
    for (const path of ["/admin/", "/admin.html", "/Admin", "/admin/index.html"]) expect((await ask(path)).status, path).toBe(404);
  });

  it("is not the game's policy: the game's page may compile WebAssembly, the admin's may not", () => {
    const game = rules(contentSecurityPolicy("abc"));
    const admin = rules(adminContentSecurityPolicy());
    expect(game.get("script-src")).toContain("'wasm-unsafe-eval'");
    expect(admin.get("script-src")).not.toContain("'wasm-unsafe-eval'");
    // The _headers file (the shop's and the admin's static files) carries the game's list with no nonce.
    expect(headersFile()).toContain(`  Content-Security-Policy: ${contentSecurityPolicy(null)}\n`);
    expect(headersFile()).not.toContain(adminContentSecurityPolicy());
  });

  it("gives the admin's two files the shop's rule in the _headers file: ask each time, and keep a chunk for a year", () => {
    expect(headersFile()).toContain("/admin/*\n  Cache-Control: no-cache\n");
    expect(headersFile()).toContain("/admin/chunks/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n");
  });
});
