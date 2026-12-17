using System;
using System.Runtime.InteropServices;
using UnityEngine;

/// <summary>
/// The player's body from the page: the nano133 kit's character (the one a player has on Nanoterra), built in the
/// page with the kit's own code and drawn here. The page gives the shapes once and one matrix a bone each frame
/// (the kit's "@nano133/nanoterra/engine/body" says how the bytes are laid out); this component moves each vertex
/// by its two bones and draws.
///
///   var body = NanoBody.Make(parent, paint, 1.3f);   // 1.3: the height of the kit's first body, in the parent's units
///                                                    // paint: a lit material with a main colour and a main picture; null: see FindPaint
///   body.ShownChanged += shown => ...;               // true: the page's body shows; false: show your own
///   body.Moves(speed, inAir, speedUp);               // each frame, in the parent's units a second
///   body.Head, body.Hand                             // frames that move with the head and the right hand
///
/// A body is a drawing and nothing more: keep the collider, the speed and every rule the same for every body.
/// The page's numbers are in the first engine's space (X forward, Y right, Z up, centimetres); here they become
/// Unity's (x right, y up, z forward, metres).
/// </summary>
public class NanoBody : MonoBehaviour
{
    const int Magic = 0x31444252;   // 'RBD1'
    const int MaxBones = 96, MaxVertices = 90000, Frames = 2;

    /// <summary>True while the page's body shows.</summary>
    public bool Shown { get; private set; }
    public event Action<bool> ShownChanged;
    /// <summary>The middle of the head, with the head's turn and size (a hat or a band hangs on it).</summary>
    public Transform Head { get; private set; }
    /// <summary>The right hand's grip: a held thing stands along +Y here, and +Y points the way the body faces.</summary>
    public Transform Hand { get; private set; }

#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern int NanoPage_BodyVersion();
    [DllImport("__Internal")] static extern int NanoPage_BodySize();
    [DllImport("__Internal")] static extern void NanoPage_BodyCopy(byte[] into, int size);
    [DllImport("__Internal")] static extern int NanoPage_Pose(float[] into, int max);
    [DllImport("__Internal")] static extern void NanoPage_Motion(float speed, int air, float up);
#else
    static int NanoPage_BodyVersion() { return 0; }
    static int NanoPage_BodySize() { return 0; }
    static void NanoPage_BodyCopy(byte[] into, int size) { }
    static int NanoPage_Pose(float[] into, int max) { return 0; }
    static void NanoPage_Motion(float speed, int air, float up) { }
#endif

    Material paint;
    bool noPaint;
    float height = 1.3f, unit = 1f;
    int seen, bones, count;
    Mesh mesh;
    MeshRenderer drawn;
    Vector3[] restPlace, restNormal, place, normal;
    byte[] boneA, boneB;
    float[] weight;
    readonly float[] pose = new float[1 + (MaxBones + Frames) * 12];
    // A bone's matrix in Unity's space: nine numbers of the turn, three of the move.
    readonly float[] turn = new float[(MaxBones + Frames) * 9];
    readonly Vector3[] move = new Vector3[MaxBones + Frames];
    Texture2D colors;

    public static NanoBody Make(Transform parent, Material paint, float height)
    {
        var holder = new GameObject("NanoBody");
        holder.transform.SetParent(parent, false);
        var body = holder.AddComponent<NanoBody>();
        body.paint = paint;
        body.height = height;
        body.Head = new GameObject("Head").transform;
        body.Head.SetParent(holder.transform, false);
        body.Hand = new GameObject("Hand").transform;
        body.Hand.SetParent(holder.transform, false);
        holder.AddComponent<MeshFilter>();
        body.drawn = holder.AddComponent<MeshRenderer>();
        body.drawn.enabled = false;
        return body;
    }

    /// <summary>The body's motion, for the kit's walk: the speed over the ground and upward in the parent's units a second.</summary>
    public void Moves(float speed, bool inAir, float speedUp)
    {
        float scale = Mathf.Max(transform.localScale.y, 0.01f);
        NanoPage_Motion(speed / scale, inAir ? 1 : 0, speedUp / scale);
    }

    void Update()
    {
        int version = NanoPage_BodyVersion();
        if (version != seen)
        {
            seen = version;
            bool ok = Load();
            NanoPage.Tell(ok ? "body ok=1 toon=" + count + " ink=0 bones=" + bones : "body ok=0 toon=0 ink=0 bones=0");
            drawn.enabled = ok;
            if (ok != Shown) { Shown = ok; ShownChanged?.Invoke(ok); }
        }
        if (Shown) Pose();
    }

    static readonly int[] Axis = { 1, 2, 0 };   // Unity's x, y, z are the page's Y, Z, X

    bool Load()
    {
        int size = NanoPage_BodySize();
        if (size < 64) return false;
        var bytes = new byte[size];
        NanoPage_BodyCopy(bytes, size);
        if (BitConverter.ToInt32(bytes, 0) != Magic || BitConverter.ToInt32(bytes, 4) != size) return false;
        int b = BitConverter.ToInt32(bytes, 8), n = BitConverter.ToInt32(bytes, 12);
        float unitHeight = BitConverter.ToSingle(bytes, 20);
        if (b < 1 || b > MaxBones || n < 3 || n > MaxVertices || n % 3 != 0 || !(unitHeight > 1f)) return false;
        int at = 64;
        int places = at, normals = places + n * 12, colorAt = normals + n * 12, boneAt = colorAt + Pad(n * 4), weightAt = boneAt + Pad(n * 2);
        if (weightAt + Pad(n) > size) return false;
        if (paint == null && !FindPaint()) return false;

        restPlace = new Vector3[n]; restNormal = new Vector3[n]; place = new Vector3[n]; normal = new Vector3[n];
        boneA = new byte[n]; boneB = new byte[n]; weight = new float[n];
        var uv = new Vector2[n];
        var triangles = new int[n];
        // The colours: one small picture with a dot for each colour, so that the game's one material paints them all.
        var palette = new System.Collections.Generic.List<Color32>();
        var indexOf = new System.Collections.Generic.Dictionary<int, int>();
        var dot = new int[n];
        for (int i = 0; i < n; i++)
        {
            restPlace[i] = new Vector3(BitConverter.ToSingle(bytes, places + i * 12 + 4), BitConverter.ToSingle(bytes, places + i * 12 + 8), BitConverter.ToSingle(bytes, places + i * 12)) * 0.01f;
            restNormal[i] = new Vector3(BitConverter.ToSingle(bytes, normals + i * 12 + 4), BitConverter.ToSingle(bytes, normals + i * 12 + 8), BitConverter.ToSingle(bytes, normals + i * 12));
            byte red = bytes[colorAt + i * 4], green = bytes[colorAt + i * 4 + 1], blue = bytes[colorAt + i * 4 + 2];
            int key = red << 16 | green << 8 | blue;
            if (!indexOf.TryGetValue(key, out dot[i]))
            {
                dot[i] = palette.Count;
                indexOf[key] = dot[i];
                palette.Add(new Color32(red, green, blue, 255));
            }
            boneA[i] = bytes[boneAt + i * 2];
            boneB[i] = bytes[boneAt + i * 2 + 1];
            if (boneA[i] >= b || boneB[i] >= b) return false;
            weight[i] = bytes[weightAt + i] / 255f;
            // Each triangle is turned round: the page's order is for a space that is this one in a mirror (x goes the other way).
            triangles[i] = i % 3 == 1 ? i + 1 : i % 3 == 2 ? i - 1 : i;
        }
        if (palette.Count > 4096) return false;
        for (int i = 0; i < n; i++) uv[i] = new Vector2((dot[i] + 0.5f) / palette.Count, 0.5f);
        if (colors != null) Destroy(colors);
        colors = new Texture2D(palette.Count, 1, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp };
        colors.SetPixels32(palette.ToArray());
        colors.Apply();

        if (mesh == null) { mesh = new Mesh { name = "NanoBody" }; mesh.MarkDynamic(); GetComponent<MeshFilter>().sharedMesh = mesh; }
        mesh.Clear();
        mesh.indexFormat = n > 65535 ? UnityEngine.Rendering.IndexFormat.UInt32 : UnityEngine.Rendering.IndexFormat.UInt16;
        Array.Copy(restPlace, place, n);
        Array.Copy(restNormal, normal, n);
        mesh.vertices = place;
        mesh.normals = normal;
        mesh.uv = uv;
        mesh.triangles = triangles;
        // A box that holds every pose, so that the camera never drops the body.
        unit = unitHeight * 0.01f;
        mesh.bounds = new Bounds(new Vector3(0, unit * 0.5f, 0), Vector3.one * unit * 2.5f);
        if (drawn.sharedMaterial == null) drawn.sharedMaterial = new Material(paint) { color = Color.white };
        drawn.sharedMaterial.mainTexture = colors;
        transform.localScale = Vector3.one * (height / unit);
        bones = b;
        count = n;
        return true;
    }

    static int Pad(int n) { return (n + 3) & ~3; }

    /// <summary>
    /// The game gave no material (null: for example WebBuild.cs made none). Takes a shader that this build holds, the
    /// Universal Render Pipeline's or the built-in pipeline's. With neither there is no body: the game keeps its own.
    /// </summary>
    bool FindPaint()
    {
        if (noPaint) return false;
        var shader = Shader.Find("Universal Render Pipeline/Simple Lit");
        if (shader == null) shader = Shader.Find("Standard");
        if (shader != null) { paint = new Material(shader); return true; }
        noPaint = true;
        Debug.LogWarning("NanoBody: no material and no shader to make one from. The page's body does not show.");
        return false;
    }

    void Pose()
    {
        int got = NanoPage_Pose(pose, pose.Length);
        if (got < 1) return;
        int matrices = (int)pose[0];
        if (matrices < bones || got < 1 + matrices * 12) return;   // the pose of another body: the next one fits
        int all = Mathf.Min(matrices, bones + Frames);
        for (int m = 0; m < all; m++)
        {
            int from = 1 + m * 12;
            for (int row = 0; row < 3; row++)
            {
                for (int column = 0; column < 3; column++) turn[m * 9 + row * 3 + column] = pose[from + Axis[row] * 4 + Axis[column]];
            }
            move[m] = new Vector3(pose[from + Axis[0] * 4 + 3], pose[from + Axis[1] * 4 + 3], pose[from + Axis[2] * 4 + 3]) * 0.01f;
        }
        for (int i = 0; i < count; i++)
        {
            Vector3 p = restPlace[i], q = restNormal[i];
            int a = boneA[i] * 9, c = boneB[i] * 9;
            float w = weight[i], v = 1f - w;
            Vector3 ma = move[boneA[i]], mb = move[boneB[i]];
            place[i] = new Vector3(
                w * (turn[a] * p.x + turn[a + 1] * p.y + turn[a + 2] * p.z + ma.x) + v * (turn[c] * p.x + turn[c + 1] * p.y + turn[c + 2] * p.z + mb.x),
                w * (turn[a + 3] * p.x + turn[a + 4] * p.y + turn[a + 5] * p.z + ma.y) + v * (turn[c + 3] * p.x + turn[c + 4] * p.y + turn[c + 5] * p.z + mb.y),
                w * (turn[a + 6] * p.x + turn[a + 7] * p.y + turn[a + 8] * p.z + ma.z) + v * (turn[c + 6] * p.x + turn[c + 7] * p.y + turn[c + 8] * p.z + mb.z));
            normal[i] = new Vector3(
                w * (turn[a] * q.x + turn[a + 1] * q.y + turn[a + 2] * q.z) + v * (turn[c] * q.x + turn[c + 1] * q.y + turn[c + 2] * q.z),
                w * (turn[a + 3] * q.x + turn[a + 4] * q.y + turn[a + 5] * q.z) + v * (turn[c + 3] * q.x + turn[c + 4] * q.y + turn[c + 5] * q.z),
                w * (turn[a + 6] * q.x + turn[a + 7] * q.y + turn[a + 8] * q.z) + v * (turn[c + 6] * q.x + turn[c + 7] * q.y + turn[c + 8] * q.z)).normalized;
        }
        mesh.vertices = place;
        mesh.normals = normal;
        if (matrices > bones) Place(Head, bones);
        if (matrices > bones + 1) Place(Hand, bones + 1);
    }

    /// <summary>Puts a frame where its matrix says: the place, the turn, and one size (the length of its up axis).</summary>
    void Place(Transform frame, int m)
    {
        var up = new Vector3(turn[m * 9 + 1], turn[m * 9 + 4], turn[m * 9 + 7]);
        var forward = new Vector3(turn[m * 9 + 2], turn[m * 9 + 5], turn[m * 9 + 8]);
        float size = up.magnitude;
        if (size < 0.0001f || forward.sqrMagnitude < 0.00000001f) return;
        frame.localPosition = move[m];
        frame.localRotation = Quaternion.LookRotation(forward, up);
        frame.localScale = Vector3.one * size;
    }
}
