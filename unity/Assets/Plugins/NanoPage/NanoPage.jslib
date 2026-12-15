// The game's half of the bridge between a Unity web game and its page (the browser side of it).
//
// The page's half is the nano133 kit's: "@nano133/nanoterra/unreal" (the name is from the first engine it was made for;
// the contract is the same here). One line each way, never a command:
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

  // Puts window.nanoPage on the page and says so ('nano-page'): the kit's tellGame() waits for this event.
  NanoPage_Start__deps: ["$NanoPageState"],
  NanoPage_Start: function () {
    window.nanoPage = {
      set: function (state) {
        // Printable ASCII, 255 characters at most: the same limits as the kit states (STATE_LIMIT).
        var line = String(state).slice(0, 255).replace(/[^\x20-\x7e]/g, "?");
        if (line !== NanoPageState.line) {
          NanoPageState.line = line;
          NanoPageState.version++;
        }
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
});
