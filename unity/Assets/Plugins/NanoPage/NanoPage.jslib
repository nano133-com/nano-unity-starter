// The game's half of the bridge between a Unity web game and its page (the browser side of it).
//
// The page's half is the nano133 kit's: "@nano133/nanoterra/engine" (and "/engine/body" for the player's character). One line each way, never a command:
//
//   The page to the game: ONE line of state, window.nanoPage.set("body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0").
//     The newest line wins. The game reads it once a frame (NanoPage.cs).
//   The game to the page: a line too, a name and then words of key=value, as "worn body=ff8a3d hat=cap sheet=0".
//     Each one arrives in the page as a 'nano-game' window event.
//
// No part of the kit is in the game, and the game holds no key. A player can type any line into the browser's
// console, so no word may change a rule, a score or a speed, and no line alone may give a sale or a prize.
mergeInto(LibraryManager.library, {
  $NanoPageState: { line: "", version: 0 },
  // 96 bones and 4 frames at most, 12 numbers each, after the count.
  // The build keeps only plain values of this object: the two buffers are made in NanoPage_Start.
  $NanoBodyState: { bytes: null, version: 0, pose: null, poseCount: 0, motion: [0, 0, 0] },

  // Puts window.nanoPage on the page and says so ('nano-page'): the kit's tellGame() waits for this event.
  NanoPage_Start__deps: ["$NanoPageState", "$NanoBodyState"],
  NanoPage_Start: function () {
    NanoBodyState.bytes = new Uint8Array(0);
    NanoBodyState.pose = new Float32Array(1 + 100 * 12);
    window.nanoPage = {
      set: function (state) {
        // Printable ASCII, 255 characters at most: the same limits as the kit states (STATE_LIMIT).
        var line = String(state).slice(0, 255).replace(/[^\x20-\x7e]/g, "?");
        if (line !== NanoPageState.line) {
          NanoPageState.line = line;
          NanoPageState.version++;
        }
      },
      // The body: the kit's character, built in the page ("@nano133/nanoterra/unreal/body" says how). The page gives
      // the shapes once (bytes; none: the game shows its own body again) and the pose each frame; the game gives
      // its motion. A body is a drawing and nothing more.
      bodyLimit: 4 * 1024 * 1024,
      poseLimit: NanoBodyState.pose.length,
      body: function (bytes) {
        if (!(bytes instanceof Uint8Array) || bytes.length > 4 * 1024 * 1024) return false;
        NanoBodyState.bytes = bytes.slice();
        NanoBodyState.version++;
        return true;
      },
      pose: function (numbers) {
        if (!(numbers instanceof Float32Array) || numbers.length > NanoBodyState.pose.length) return;
        NanoBodyState.pose.set(numbers);
        NanoBodyState.poseCount = numbers.length;
      },
      motion: function () {
        return NanoBodyState.motion;
      },
    };
    window.dispatchEvent(new Event("nano-page"));
  },

  // A number that grows each time the line changes: the game asks for the text only then.
  NanoPage_Version__deps: ["$NanoPageState"],
  NanoPage_Version: function () {
    return NanoPageState.version;
  },

  NanoPage_Line__deps: ["$NanoPageState"],
  NanoPage_Line: function () {
    var size = lengthBytesUTF8(NanoPageState.line) + 1;
    var buffer = _malloc(size); // Unity frees the buffer of a returned string
    stringToUTF8(NanoPageState.line, buffer, size);
    return buffer;
  },

  // 200 characters at most (the kit's TOLD_LIMIT).
  NanoPage_Tell: function (linePtr) {
    window.dispatchEvent(new CustomEvent("nano-game", { detail: UTF8ToString(linePtr).slice(0, 200) }));
  },

  // ---- the body ----

  // A number that grows each time the page gives other shapes.
  NanoPage_BodyVersion__deps: ["$NanoBodyState"],
  NanoPage_BodyVersion: function () {
    return NanoBodyState.version;
  },

  NanoPage_BodySize__deps: ["$NanoBodyState"],
  NanoPage_BodySize: function () {
    return NanoBodyState.bytes.length;
  },

  NanoPage_BodyCopy__deps: ["$NanoBodyState"],
  NanoPage_BodyCopy: function (into, size) {
    HEAPU8.set(NanoBodyState.bytes.subarray(0, size), into);
  },

  // The newest pose: copies it and answers how many numbers it has (0: none yet).
  NanoPage_Pose__deps: ["$NanoBodyState"],
  NanoPage_Pose: function (into, max) {
    var count = NanoBodyState.poseCount;
    if (count < 1 || count > max) return 0;
    HEAPF32.set(NanoBodyState.pose.subarray(0, count), into >> 2);
    return count;
  },

  // The speed over the ground in the body's own metres a second, in the air or not, the speed upward.
  NanoPage_Motion__deps: ["$NanoBodyState"],
  NanoPage_Motion: function (speed, air, up) {
    NanoBodyState.motion[0] = speed;
    NanoBodyState.motion[1] = air;
    NanoBodyState.motion[2] = up;
  },
});
