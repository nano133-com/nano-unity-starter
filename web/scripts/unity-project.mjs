// Where the Unity project is, seen from this folder (the commands and the tests run here).
//
//   a game of your own    web is inside the project, beside Assets            ->  ..
//   the starter           web is beside the project, which is the folder unity ->  ../unity
//
// One rule, for every file of this folder that reads the project: put-game.mjs and test/page.test.ts.

import { existsSync } from "node:fs";

export const unityProject = () => (existsSync("../Assets") && existsSync("../ProjectSettings") ? ".." : "../unity");
