// Copies a Unity web build into the site's files (public/unity), where the Worker serves it from.
//
//   npm run game                       # from the Unity project's Builds/Web
//   npm run game -- --from <folder>    # from another folder
//
// The Unity project is the folder above this one when that folder holds Assets and ProjectSettings (a game of your
// own, with web inside the project), and ../unity when it does not (the starter): unity-project.mjs.
//
// The folder is the one that Unity's Web build writes: index.html at its top, and Build/ beside it. Run `npm run
// build` (or `npm run up`, or `npm run deploy`) after it: the build copies public/ into dist/client.

import { cp, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { unityProject } from "./unity-project.mjs";

const at = process.argv.indexOf("--from");
const from = at > 0 && process.argv[at + 1] ? process.argv[at + 1] : `${unityProject()}/Builds/Web`;
const to = "public/unity";

await stat(join(from, "index.html")).catch(() => {
  throw new Error(`${from} has no index.html: make the Unity build first (WebBuild.Run), or give the folder of Unity's Web build with --from`);
});
await stat(join(from, "Build")).catch(() => {
  throw new Error(`${from} has no Build folder: it is not a Unity Web build`);
});

await rm(to, { recursive: true, force: true });
let bytes = 0;
let count = 0;
await cp(from, to, {
  recursive: true,
  filter: async (source) => {
    if (source.endsWith(".DS_Store")) return false;
    const s = await stat(source);
    if (s.isFile()) {
      // One file of a Worker's static files may be 25 MiB at most.
      if (s.size > 25 * 1024 * 1024) throw new Error(`${source} is ${(s.size / 1048576).toFixed(1)} MiB: one file may be 25 MiB at most. Turn on Brotli compression in Unity's Player settings, or make the game's data smaller.`);
      bytes += s.size;
      count += 1;
    }
    return true;
  },
});
console.log(`${count} files, ${(bytes / 1e6).toFixed(1)} MB, from ${from} in ${to}`);
