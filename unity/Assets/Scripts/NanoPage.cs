using System;
using System.Runtime.InteropServices;
using UnityEngine;

/// <summary>
/// The game's half of the bridge to the web page (the page's half is the nano133 kit's, in JavaScript).
/// One line each way, never a command.
///
///   NanoPage.Changed += line => ...;   // the page's line of state, as "body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0"
///   NanoPage.Tell("worn body=ff8a3d hat=cap hatcolor=1c6e4f sheet=0");   // a fact for the page to show
///
/// A player can type any line into the browser's console. So a line only says how things LOOK, or that a sheet of
/// the page is open. Never let a word change a rule, a score or a speed, and never give a prize or a sale on a line.
/// </summary>
public class NanoPage : MonoBehaviour
{
    /// <summary>The page's newest line of state ("" before the page said one).</summary>
    public static string Line { get; private set; } = "";

    /// <summary>Raised on the game's own thread, in Update, each time the line changes. It runs in a pause too.</summary>
    public static event Action<string> Changed;

#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern void NanoPage_Start();
    [DllImport("__Internal")] static extern int NanoPage_Version();
    [DllImport("__Internal")] static extern string NanoPage_Line();
    [DllImport("__Internal")] static extern void NanoPage_Tell(string line);
#else
    // In the editor and in other builds there is no page: the game keeps its first look.
    static void NanoPage_Start() { }
    static int NanoPage_Version() { return 0; }
    static string NanoPage_Line() { return ""; }
    static void NanoPage_Tell(string line) { Debug.Log("NanoPage.Tell: " + line); }
#endif

    int seen;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Boot()
    {
        // A Unity web game stops its whole loop when the canvas loses the keyboard focus, unless this is on. A sheet
        // of the page (the shop, the sign-in) takes the focus. With the loop stopped the game would not show a look
        // that the player tries on behind the sheet, and it would not read the page's line. The game still waits
        // while a sheet is open: it reads "sheet=1" and pauses itself.
        Application.runInBackground = true;
        var holder = new GameObject("NanoPage");
        holder.AddComponent<NanoPage>();
        DontDestroyOnLoad(holder);
    }

    // Start, not Awake: every listener of the first scene has added itself by now, so none misses the first line.
    void Start() { NanoPage_Start(); }

    // Update runs while Time.timeScale is 0, so the game still hears "sheet=0" in a pause.
    void Update()
    {
        int version = NanoPage_Version();
        if (version == seen) return;
        seen = version;
        Line = NanoPage_Line() ?? "";
        Changed?.Invoke(Line);
    }

    /// <summary>Tells the page a line: a name, then words of key=value. 200 characters at most.</summary>
    public static void Tell(string line) { NanoPage_Tell(line); }

    // ---- readers of one word. A line is another program's text: a reader never throws. ----

    /// <summary>The value of "key=value" in the line, or null when the line has no such word.</summary>
    public static string Word(string line, string key)
    {
        foreach (var word in (line ?? "").Split(' '))
        {
            int at = word.IndexOf('=');
            if (at > 0 && word.Substring(0, at) == key) return word.Substring(at + 1);
        }
        return null;
    }

    /// <summary>True for a word of six hex digits, as "body=ff8a3d". The colour is in `color`.</summary>
    public static bool Color(string line, string key, out Color color)
    {
        color = default;
        string word = Word(line, key);
        if (word == null || word.Length != 6) return false;
        foreach (char c in word) if (!Uri.IsHexDigit(c)) return false;
        return ColorUtility.TryParseHtmlString("#" + word, out color);
    }

    /// <summary>True only for a word that is exactly "1", as "sheet=1".</summary>
    public static bool Flag(string line, string key) { return Word(line, key) == "1"; }

    /// <summary>A colour as the line says it: six hex digits in lower case, with no "#".</summary>
    public static string Hex(Color color) { return ColorUtility.ToHtmlStringRGB(color).ToLowerInvariant(); }
}
