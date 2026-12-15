// Serves the Unity web build, and puts the shop into the game's page.
//
// The build is a folder of the site's own files: public/unity (index.html and Build/), which the build copies to
// dist/client/unity. Cloudflare would answer those files by itself, but two things need the Worker, so the Worker
// runs first for every address under /unity (wrangler.jsonc, "run_worker_first") and answers "not found" there:
//
//   - Unity writes its big files with Brotli already applied (Build/*.wasm.br, *.data.br, *.framework.js.br). A
//     browser can use one only when the answer says "Content-Encoding: br" and carries the type of the file inside
//     (a browser compiles .wasm while it downloads only with application/wasm).
//   - The page gets two lines as it goes out (the shop's stylesheet and script) and a nonce on its own inline
//     blocks, so the policy can stay strict. A new shop needs no new Unity build.
//
// So the game's page is "/", and its files are "/Build/...", as the page itself names them.

import { securityHeaders } from "../shared/security";
import type { Env } from "./env";

/** The folder of the Unity build in the site's files. */
const FOLDER = "/unity";

const TYPES: Record<string, string> = {
  wasm: "application/wasm",
  js: "text/javascript",
  data: "application/octet-stream",
  json: "application/json",
  html: "text/html; charset=utf-8",
  css: "text/css",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
};

/** The path of a game file in the build ("index.html", "Build/Web.wasm.br"), or null when the address is not one. */
export function gamePath(pathname: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (path === "/" || path === "/index.html") return "index.html";
  if (path.includes("..") || path.includes("\\") || path.includes("//") || path.endsWith("/")) return null;
  // Only the folders that a Unity web build has. Nothing else of the site's files is a game file.
  return /^\/(Build|StreamingAssets|TemplateData)\/[A-Za-z0-9._\-/]+$/.test(path) ? path.slice(1) : null;
}

/** The type of the file inside a packed file: "Web.wasm.br" is a .wasm file. */
function typeOf(path: string): { type: string; brotli: boolean } {
  const brotli = path.endsWith(".br");
  const name = brotli ? path.slice(0, -3) : path;
  return { type: TYPES[name.split(".").pop()!.toLowerCase()] ?? "application/octet-stream", brotli };
}

const nonceText = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));

/** What the Worker adds to the game's page: the shop's stylesheet and script. Their files are the build's (dist/client/shop). */
const SHOP_TAGS = '<link rel="stylesheet" href="/shop/shop.css"><script type="module" src="/shop/shop.js"></script>';

const notHere = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** The game's page, with the shop in it and the security headers of a page. */
async function page(req: Request, env: Env): Promise<Response> {
  const file = await env.ASSETS.fetch(new Request(new URL(`${FOLDER}/index.html`, req.url), { method: "GET" }));
  if (file.status !== 200) return notHere();
  const nonce = nonceText();
  const headers = new Headers({ "Content-Type": TYPES.html!, "Cache-Control": "no-cache" });
  for (const [k, v] of Object.entries(securityHeaders(nonce))) headers.set(k, v);
  const out = new HTMLRewriter()
    // The page's own inline blocks: a nonce on each, so the policy needs no 'unsafe-inline'. A script with a src is covered by 'self'.
    .on("script:not([src])", { element: (e) => void e.setAttribute("nonce", nonce) })
    .on("style", { element: (e) => void e.setAttribute("nonce", nonce) })
    .on("head", { element: (e) => void e.append(SHOP_TAGS, { html: true }) })
    .transform(new Response(file.body, { headers }));
  return req.method === "HEAD" ? new Response(null, { status: 200, headers: out.headers }) : out;
}

/** Answers a GET or a HEAD for a file of the game. */
export async function serveGame(req: Request, env: Env): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const path = gamePath(new URL(req.url).pathname);
  if (!path) return notHere();
  if (path === "index.html") return page(req, env);

  // The same request (its method and its If-None-Match), for the file's place in the site's files.
  const file = await env.ASSETS.fetch(new Request(new URL(`${FOLDER}/${path}`, req.url), req));
  if (file.status !== 200 && file.status !== 304) return notHere();

  const { type, brotli } = typeOf(path);
  const headers = new Headers();
  for (const name of ["ETag", "Content-Length"]) if (file.headers.has(name)) headers.set(name, file.headers.get(name)!);
  headers.set("Content-Type", type);
  // The file names have no hash in them, so every address must ask again; the ETag makes that a short answer.
  headers.set("Cache-Control", "no-cache, no-transform");
  headers.set("X-Content-Type-Options", "nosniff");
  if (brotli) headers.set("Content-Encoding", "br");
  // encodeBody "manual": a .br body is Brotli already, and the Worker must not pack it again.
  return new Response(file.body, { status: file.status, headers, ...(brotli ? { encodeBody: "manual" as const } : {}) });
}
