using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

// Batch-mode entry point: unity build <project> --target WebGL --execute-method WebBuild.Run
public static class WebBuild
{
    public static void Run()
    {
        var args = Environment.GetCommandLineArgs();
        string output = "Builds/Web";
        for (int i = 0; i < args.Length - 1; i++)
            if (args[i] == "-webOutput") output = args[i + 1];

        // The game's one material. A material asset keeps its shader in the build; a shader that is only found
        // by name at run time can be left out of it.
        const string paintPath = "Assets/Resources/NanoPaint.mat";
        if (AssetDatabase.LoadAssetAtPath<Material>(paintPath) == null)
        {
            Directory.CreateDirectory("Assets/Resources");
            AssetDatabase.CreateAsset(new Material(Shader.Find("Universal Render Pipeline/Simple Lit")), paintPath);
            AssetDatabase.SaveAssets();
        }

        PlayerSettings.WebGL.template = "PROJECT:Nano";
        // The game must run while a sheet of the page has the focus (see NanoPage.cs, Boot).
        PlayerSettings.runInBackground = true;

        var scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
        if (scenes.Length == 0) scenes = new[] { "Assets/Scenes/SampleScene.unity" };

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
