using UnityEngine;
using UnityEngine.InputSystem;

/// <summary>
/// The example game: one character on a small island. A tap, a click, the space bar or A on a controller makes it hop.
/// It is here to show a bought look on a character: the page's line of state gives the body's colour and the hat
/// (NanoPage.Changed), and the game says back what it shows (the "worn" line). When the page gives a body (the
/// nano133 kit's character: the one a player has on Nanoterra), the game draws that in place of its own (NanoBody.cs).
/// Change or replace all of it.
/// </summary>
public class StarterGame : MonoBehaviour
{
    // The four hat words of the kit's looks ("none" for no hat). The game leaves out a word that it does not know.
    static readonly string[] Hats = { "cap", "beanie", "crown", "tophat" };

    Material paint;
    Transform character, head, hatRoot;
    Renderer bodyPaint;
    Renderer[] ownParts;
    NanoBody nanoBody;
    Color body = new Color32(0x4a, 0xa8, 0xff, 0xff), hatColor = UnityEngine.Color.white;
    string hat = "none";
    bool sheet;
    float hop, hopSpeed;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot() { new GameObject("StarterGame").AddComponent<StarterGame>(); }

    void Awake()
    {
        paint = Resources.Load<Material>("NanoPaint");
        Part(PrimitiveType.Cylinder, null, new Vector3(0, -0.15f, 0), new Vector3(7, 0.15f, 7), new Color32(0x6f, 0xbf, 0x73, 0xff));

        character = new GameObject("Character").transform;
        bodyPaint = Part(PrimitiveType.Capsule, character, new Vector3(0, 0.75f, 0), new Vector3(0.8f, 0.75f, 0.8f), body);
        head = Part(PrimitiveType.Sphere, character, new Vector3(0, 1.75f, 0), Vector3.one * 0.84f, new Color32(0xff, 0xd9, 0xb3, 0xff)).transform;
        foreach (float x in new[] { -0.2f, 0.2f })
            Part(PrimitiveType.Sphere, head, new Vector3(x, 0.08f, -0.45f), Vector3.one * 0.14f, new Color32(0x22, 0x24, 0x2e, 0xff));
        ownParts = character.GetComponentsInChildren<Renderer>();
        hatRoot = new GameObject("Hat").transform;
        hatRoot.SetParent(head, false);
        // The page's body, as tall as the game's own. The kit's character faces +z; this game's faces the camera.
        nanoBody = NanoBody.Make(character, paint, 2.17f);
        nanoBody.transform.localRotation = Quaternion.Euler(0, 180, 0);
        nanoBody.ShownChanged += ShowBody;

        var cam = Camera.main;
        if (cam != null)
        {
            cam.transform.position = new Vector3(0, 2.0f, -6.2f);
            cam.transform.LookAt(new Vector3(0, 1.25f, 0));
        }

        NanoPage.Changed += Read;
        Read(NanoPage.Line);
    }

    void OnDestroy() { NanoPage.Changed -= Read; }

    /// <summary>Reads the page's line: the look, and whether a sheet of the page is open.</summary>
    void Read(string line)
    {
        if (NanoPage.Color(line, "body", out var newBody)) body = newBody;
        string word = NanoPage.Word(line, "hat");
        if (word == "none" || System.Array.IndexOf(Hats, word) >= 0) hat = word;
        hatColor = NanoPage.Color(line, "hatcolor", out var c) ? c : UnityEngine.Color.white;
        sheet = NanoPage.Flag(line, "sheet");

        bodyPaint.material.color = body;
        BuildHat();
        // The game waits while a sheet of the page is open. Update still runs, so it hears "sheet=0".
        Time.timeScale = sheet ? 0 : 1;
        // What the game shows now, in the words of the page's line. The page and the tests read it.
        NanoPage.Tell("worn body=" + NanoPage.Hex(body) + " hat=" + hat + (hat == "none" ? "" : " hatcolor=" + NanoPage.Hex(hatColor)) + " sheet=" + (sheet ? 1 : 0));
    }

    void BuildHat()
    {
        foreach (Transform old in hatRoot) Destroy(old.gameObject);
        // Places are in the head's own space: the head is a ball of size 1, its top is at y = 0.5.
        switch (hat)
        {
            case "cap":
                Part(PrimitiveType.Sphere, hatRoot, new Vector3(0, 0.3f, 0), new Vector3(1.04f, 0.6f, 1.04f), hatColor);
                Part(PrimitiveType.Cylinder, hatRoot, new Vector3(0, 0.32f, -0.5f), new Vector3(0.7f, 0.025f, 0.6f), hatColor);
                break;
            case "beanie":
                Part(PrimitiveType.Sphere, hatRoot, new Vector3(0, 0.26f, 0), new Vector3(1.06f, 0.8f, 1.06f), hatColor);
                Part(PrimitiveType.Sphere, hatRoot, new Vector3(0, 0.72f, 0), Vector3.one * 0.22f, UnityEngine.Color.white);
                break;
            case "crown":
                Part(PrimitiveType.Cylinder, hatRoot, new Vector3(0, 0.5f, 0), new Vector3(0.8f, 0.09f, 0.8f), hatColor);
                for (int i = 0; i < 6; i++)
                {
                    float a = i * Mathf.PI / 3;
                    Part(PrimitiveType.Cube, hatRoot, new Vector3(Mathf.Sin(a) * 0.36f, 0.68f, Mathf.Cos(a) * 0.36f), new Vector3(0.1f, 0.2f, 0.1f), hatColor);
                }
                break;
            case "tophat":
                Part(PrimitiveType.Cylinder, hatRoot, new Vector3(0, 0.44f, 0), new Vector3(1.2f, 0.02f, 1.2f), hatColor);
                Part(PrimitiveType.Cylinder, hatRoot, new Vector3(0, 0.76f, 0), new Vector3(0.74f, 0.32f, 0.74f), hatColor);
                break;
        }
    }

    /// <summary>The page's body shows, or the game's own does. The hat hangs on the head that shows. Only the drawing changes.</summary>
    void ShowBody(bool shown)
    {
        foreach (var part in ownParts) part.enabled = !shown;
        // The page gives the middle of the kit's head, which is 0.84 wide: the hats are made for a ball of size 1.
        hatRoot.SetParent(shown ? nanoBody.Head : head, false);
        hatRoot.localPosition = Vector3.zero;
        hatRoot.localRotation = shown ? Quaternion.Euler(0, 180, 0) : Quaternion.identity;
        hatRoot.localScale = Vector3.one * (shown ? 0.84f : 1f);
    }

    Renderer Part(PrimitiveType shape, Transform parent, Vector3 place, Vector3 size, Color color)
    {
        var part = GameObject.CreatePrimitive(shape);
        Destroy(part.GetComponent<Collider>());
        part.transform.SetParent(parent, false);
        part.transform.localPosition = place;
        part.transform.localScale = size;
        var renderer = part.GetComponent<Renderer>();
        renderer.material = new Material(paint) { color = color };
        return renderer;
    }

    void Update()
    {
        if (sheet) return;
        bool pressed = (Pointer.current != null && Pointer.current.press.wasPressedThisFrame) || (Keyboard.current != null && Keyboard.current.spaceKey.wasPressedThisFrame);
        // A controller's lower button (A on an Xbox pad). The page's sheets use it too; while one is open, this game waits.
        if (Gamepad.current != null && Gamepad.current.buttonSouth.wasPressedThisFrame) pressed = true;
        if (pressed && hop <= 0) hopSpeed = 5.5f;
        hopSpeed -= 16f * Time.deltaTime;
        hop = Mathf.Max(0, hop + hopSpeed * Time.deltaTime);
        if (hop <= 0) hopSpeed = 0;
        character.position = new Vector3(0, hop, 0);
        nanoBody.Moves(0, hop > 0, hopSpeed);
        character.rotation = Quaternion.Euler(0, Mathf.Sin(Time.time * 0.8f) * 28f, 0);
    }
}
