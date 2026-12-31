using System.Globalization;
using System.IO.Compression;
using System.Text.RegularExpressions;
using CUE4Parse.FileProvider;
using CUE4Parse.UE4.Versions;
using CUE4Parse.UE4.Assets;
using CUE4Parse.UE4.Assets.Readers;
using CUE4Parse.UE4.Assets.Exports.Component;
using CUE4Parse.UE4.Assets.Exports.Component.StaticMesh;
using CUE4Parse.UE4.Objects.Core.Math;
using CUE4Parse.UE4.Objects.UObject;

CultureInfo.CurrentCulture = CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture;
ObjectTypeRegistry.RegisterClass("LandscapeHeightfieldCollisionComponent", typeof(Tile));
var p = new DefaultFileProvider(new DirectoryInfo(args[0]), SearchOption.AllDirectories,
    new VersionContainer(EGame.GAME_Squad), StringComparer.OrdinalIgnoreCase);
p.Initialize(); p.Mount(); p.PostMount(); p.LoadVirtualPaths();
var want = new Regex(args[1], RegexOptions.IgnoreCase);
var skip = new Regex(args[2], RegexOptions.IgnoreCase);
var folder = new Regex(@"Plugins/(?:Expansions/)?(\w+)/Content/Maps/|Content/Maps/(\w+)/");
var maps = p.Files.Values.Where(f => f.Path.EndsWith(".umap") && want.IsMatch(f.Path) && !skip.IsMatch(f.Path) && folder.IsMatch(f.Path))
    .GroupBy(f => folder.Match(f.Path) is var m && m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value)
    .OrderBy(g => g.Sum(f => f.Size)).ToList();
foreach (var map in maps)
{
    var file = $"/out/{map.Key}.gz";
    if (File.Exists(file)) continue;
    int tiles = 0, meshes = 0, bad = 0, fail = 0;
    using (var w = new StreamWriter(new GZipStream(File.Create(file + ".part"), CompressionLevel.Fastest)))
        foreach (var f in map.OrderBy(f => f.Size))
            try { Read(f, w, ref tiles, ref meshes, ref bad); }
            catch (Exception e) { fail++; Console.WriteLine($"  {f.Path} {e.GetType().Name}"); GC.Collect(); }
    File.Move(file + ".part", file);
    Console.WriteLine($"{map.Key} files {map.Count()} tiles {tiles} instances {meshes} bad {bad} failed {fail}");
    GC.Collect();
}
Console.WriteLine("done");

void Read(CUE4Parse.FileProvider.Objects.GameFile f, StreamWriter w, ref int tiles, ref int meshes, ref int bad)
{
    var pack = p.LoadPackage(f);
    var io = pack as IoPackage;
    for (var k = 0; k < pack.ExportsLazy.Length; k++)
    {
        if (io != null)
        {
            var name = io.CreateFNameFromMappedName(io.ExportMap[k].ObjectName).Text;
            if (!name.Contains("HeightfieldCollision") && !name.Contains("Instanced") && !name.Contains("Foliage")) continue;
        }
        try
        {
            var value = pack.ExportsLazy[k].Value;
            if (value is Tile t && t.Data.Length > 34)
            {
                var side = (int)Math.Round(Math.Sqrt(BitConverter.ToInt32(t.Data, 30)));
                var at = 34 + side * side * 2 + 52;
                var count = at <= t.Data.Length ? BitConverter.ToInt32(t.Data, at - 4) : 0;
                var cells = (side - 1) * (side - 1);
                var spot = t.GetOrDefault("RelativeLocation", FVector.ZeroVector);
                var up = t.GetOrDefault<USceneComponent>("AttachParent");
                var pos = up?.GetOrDefault("RelativeLocation", FVector.ZeroVector) ?? FVector.ZeroVector;
                var size = up?.GetOrDefault("RelativeScale3D", new FVector(1, 1, 1)) ?? new FVector(1, 1, 1);
                var turn = up?.GetOrDefault("RelativeRotation", FRotator.ZeroRotator) ?? FRotator.ZeroRotator;
                var names = string.Join(",", t.GetOrDefault<FPackageIndex[]>("CookedPhysicalMaterials", []).Select(x => x?.Name ?? "-"));
                var grid = count == cells ? Convert.ToBase64String(t.Data, at, cells) : "";
                w.WriteLine($"T\t{pos.X}\t{pos.Y}\t{size.X}\t{size.Y}\t{turn.Yaw}\t{spot.X}\t{spot.Y}\t{t.GetOrDefault("CollisionScale", 1f)}\t{side}\t{names}\t{grid}");
                tiles++;
            }
            else if (value is UInstancedStaticMeshComponent s)
            {
                var up = s.GetOrDefault<USceneComponent>("AttachParent");
                var a = s.GetOrDefault("RelativeLocation", FVector.ZeroVector) + (up?.GetOrDefault("RelativeLocation", FVector.ZeroVector) ?? FVector.ZeroVector);
                var list = s.GetInstances();
                if (list.Length == 0) continue;
                w.WriteLine($"M\t{s.GetOrDefault<FPackageIndex>("StaticMesh")?.Name ?? "-"}\t{s.ExportType}\t{string.Join(";", list.Select(i => $"{(int)(a.X + i.TransformData.Translation.X)},{(int)(a.Y + i.TransformData.Translation.Y)},{i.TransformData.Scale3D.X:0.00}"))}");
                meshes += list.Length;
            }
        }
        catch (Exception) { bad++; }
    }
}

class Tile : USceneComponent
{
    public byte[] Data = [];
    public override void Deserialize(FAssetArchive Ar, long validPos)
    {
        base.Deserialize(Ar, validPos);
        if (!Ar.ReadBoolean()) return;
        var size = Ar.Read<int>();
        Data = Ar.ReadBytes(size * Ar.Read<int>());
    }
}
