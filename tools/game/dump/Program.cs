using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using CUE4Parse.FileProvider;
using CUE4Parse.UE4.Versions;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

var p = new DefaultFileProvider(new DirectoryInfo(args[0]), SearchOption.AllDirectories,
    new VersionContainer(EGame.GAME_Squad), StringComparer.OrdinalIgnoreCase);
p.Initialize();
p.Mount();
p.PostMount();
p.LoadVirtualPaths();
var files = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
foreach (var k in p.Files.Keys)
{
    var m = Regex.Match(k, @"^SquadGame/(?:Plugins/(?:[^/]+/)*?([^/]+)/)?Content/(.+)\.(?:uasset|umap)$", RegexOptions.IgnoreCase);
    if (m.Success) files[$"/{(m.Groups[1].Success ? m.Groups[1].Value : "Game")}/{m.Groups[2].Value}"] = k;
}
Console.Error.WriteLine($"files {files.Count}");

var seeds = new Regex(args[2], RegexOptions.IgnoreCase);
var follow = new Regex(args[3], RegexOptions.IgnoreCase);
var roots = files.Keys.Select(k => k.Split('/')[1]).Distinct(StringComparer.OrdinalIgnoreCase);
var link = new Regex($"/(?:{string.Join('|', roots.Select(Regex.Escape))})/[A-Za-z0-9_/\\-+]+", RegexOptions.IgnoreCase);
var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
var queue = new Queue<string>(files.Keys.Where(k => seeds.IsMatch(k)));
foreach (var q in queue) seen.Add(q);
Console.Error.WriteLine($"seeds {queue.Count}");
var bad = 0;
var n = 0;
using var zip = new StreamWriter(new GZipStream(File.Create(args[1]), CompressionLevel.Fastest), new UTF8Encoding(false));
while (queue.TryDequeue(out var id))
{
    string text;
    try
    {
        var list = new JArray();
        foreach (var e in p.LoadPackage(files[id]).GetExports())
        {
            e.Properties.RemoveAll(t => t.Name.Text == "BoundaryMaskData");
            var o = JObject.FromObject(e, JsonSerializer.CreateDefault());
            o.Remove("Flags");
            list.Add(o);
        }
        text = list.ToString(Formatting.None);
    }
    catch (Exception e)
    {
        bad++;
        Console.Error.WriteLine($"FAIL {id} {e.GetType().Name} {e.Message.Split('\n')[0]}");
        continue;
    }
    zip.Write(id);
    zip.Write('\t');
    zip.Write(text);
    zip.Write('\n');
    if (++n % 500 == 0) Console.Error.WriteLine($"{n} of {seen.Count}");
    foreach (Match m in link.Matches(text))
        if (follow.IsMatch(m.Value) && files.ContainsKey(m.Value) && seen.Add(m.Value)) queue.Enqueue(m.Value);
}
Console.Error.WriteLine($"done {seen.Count} failed {bad}");
