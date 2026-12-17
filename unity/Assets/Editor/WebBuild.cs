using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

// Batch-mode entry points, for a project that is on any render pipeline:
//
//   WebBuild.Run     the Web build:      unity build <project> --target WebGL --execute-method WebBuild.Run
//   WebBuild.Check   a compile check:    Unity.exe -batchmode -quit -projectPath <project> -buildTarget WebGL -executeMethod WebBuild.Check -logFile <log>
//
// Each one writes a line that starts with WEBBUILD into the log.
public static class WebBuild
{
    const string UrpShader = "Universal Render Pipeline/Simple Lit", BuiltInShader = "Standard";

    /// <summary>
    /// A cheap check of the project's C#, with no build. Unity compiles every script for the Web target before it
    /// runs a method. So this line is in the log only when all of the C# compiles. With a fault in a script Unity
    /// never runs this method: it ends with an exit code that is not 0, and the log names the fault ("error CS").
    /// </summary>
    public static void Check()
    {
        Debug.Log("WEBBUILD check=ok");
    }

    public static void Run()
    {
        var args = Environment.GetCommandLineArgs();
        string output = "Builds/Web";
        for (int i = 0; i < args.Length - 1; i++)
            if (args[i] == "-webOutput") output = args[i + 1];

        // The scenes of the project's build list. With none there, a new project's first scene, when it has one.
        const string firstScene = "Assets/Scenes/SampleScene.unity";
        var scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
        if (scenes.Length == 0 && File.Exists(firstScene)) scenes = new[] { firstScene };
        if (scenes.Length == 0)
        {
            Debug.Log("WEBBUILD result=Failed reason=no scene in the build list");
            EditorApplication.Exit(1);
            return;
        }

        // The game's one material. A material asset keeps its shader in the build; a shader that is only found
        // by name at run time can be left out of it. The shader is the Universal Render Pipeline's when the project
        // has that pipeline, and the built-in pipeline's standard shader when it does not. With neither there is no
        // material, and the build goes on: NanoBody.cs then looks for a shader itself, and shows no body without one.
        const string paintPath = "Assets/Resources/NanoPaint.mat";
        if (AssetDatabase.LoadAssetAtPath<Material>(paintPath) == null)
        {
            var shader = Shader.Find(UrpShader);
            if (shader == null) shader = Shader.Find(BuiltInShader);
            if (shader == null)
            {
                Debug.Log($"WEBBUILD note=no material: this project has no shader \"{UrpShader}\" and no shader \"{BuiltInShader}\", so {paintPath} is not made");
            }
            else
            {
                Directory.CreateDirectory("Assets/Resources");
                AssetDatabase.CreateAsset(new Material(shader), paintPath);
                AssetDatabase.SaveAssets();
            }
        }

        PlayerSettings.WebGL.template = "PROJECT:Nano";
        // The game must run while a sheet of the page has the focus (see NanoPage.cs, Boot).
        PlayerSettings.runInBackground = true;
        // The big files of the build end in .br. The Worker (web/src/worker/game.ts) gives a .br file with
        // "Content-Encoding: br" and the type of the file inside, and it does that for no other ending: a Gzip build
        // (.gz) does not load from it. The decompression fallback is off: it is for a server that cannot send
        // that header, and it makes the load slower (LEARNED.md).
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Brotli;
        PlayerSettings.WebGL.decompressionFallback = false;

        var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
        {
            scenes = scenes,
            locationPathName = output,
            target = BuildTarget.WebGL,
            options = BuildOptions.None,
        });
        var s = report.summary;
        Debug.Log($"WEBBUILD result={s.result} seconds={s.totalTime.TotalSeconds:F0} bytes={s.totalSize} errors={s.totalErrors} out={s.outputPath}");
        EditorApplication.Exit(s.result == BuildResult.Succeeded ? 0 : 1);
    }
}
