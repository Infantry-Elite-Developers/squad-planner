3164 /tmp/land.cs
using System.IO.Compression;
using CUE4Parse.FileProvider;
using CUE4Parse.UE4.Versions;
using CUE4Parse.UE4.Assets;
using CUE4Parse.UE4.Assets.Readers;
using CUE4Parse.UE4.Assets.Exports.Component;
using CUE4Parse.UE4.Objects.Core.Math;
ObjectTypeRegistry.RegisterClass("LandscapeHeightfieldCollisionComponent", typeof(Tile));
var p = new DefaultFileProvider(new DirectoryInfo(args[0]), SearchOption.AllDirectories, new VersionContainer(EGame.GAME_Squad), StringComparer.OrdinalIgnoreCase);
p.Initialize(); p.Mount(); p.PostMount(); p.LoadVirtualPaths();
var skip = new System.Text.RegularExpressions.Regex(args[1], System.Text.RegularExpressions.RegexOptions.IgnoreCase);
var want = new System.Text.RegularExpressions.Regex(args[2], System.Text.RegularExpressions.RegexOptions.IgnoreCase);
var min = long.Parse(args[3]);
foreach (var f in p.Files.Values.Where(f => f.Path.EndsWith(".umap") && want.IsMatch(f.Path) && !skip.IsMatch(f.Path) && (f.Size > min )).OrderBy(f => f.Size).ToList())
{
    Console.Error.WriteLine(f.Path + " " + f.Size / 1000000);
    var name = f.Path.Replace("SquadGame/", "").Replace("Content/", "").Replace(".umap", "").Replace((char)47, (char)126);
    var file = $"/out/{name}.gz";
    if (File.Exists(file)) continue;
    try
    {
        var n = 0; var says = new HashSet<string>();
        var mem = new MemoryStream();
        using (var w = new BinaryWriter(new GZipStream(mem, CompressionLevel.Fastest, true)))
        foreach (var e in p.LoadPackage(f).ExportsLazy)
        {
            Tile? t = null;
            try { t = e.Value as Tile; } catch { continue; }
            if (t == null || t.Data.Length == 0) continue;
            var at = t.GetOrDefault("RelativeLocation", FVector.ZeroVector);
            var up = t.GetOrDefault<USceneComponent>("AttachParent");
            var pos = up.GetOrDefault("RelativeLocation", FVector.ZeroVector);
            var size = up.GetOrDefault("RelativeScale3D", new FVector(1, 1, 1));
            var rot = up.GetOrDefault("RelativeRotation", FRotator.ZeroRotator);
            says.Add($"{t.GetOrDefault("CollisionSizeQuads", 0)} x{t.GetOrDefault("CollisionScale", 1f)} pos {pos} scale {size} rot {rot}");
            foreach (var v in new[] { pos.X, pos.Y, pos.Z, size.X, size.Y, size.Z, at.X, at.Y, at.Z, rot.Yaw }) w.Write((float)v);
            w.Write(t.GetOrDefault("CollisionSizeQuads", 0)); w.Write(t.GetOrDefault("CollisionScale", 1f));
            w.Write(t.Data.Length); w.Write(t.Data); n++;
        }
        if (n > 0) { File.WriteAllBytes(file, mem.ToArray()); Console.WriteLine($"{f.Path} {f.Size / 1000000}MB плиток {n}"); foreach (var s in says.Take(3)) Console.WriteLine("  " + s); }
    }
    catch (Exception e) { Console.WriteLine($"{f.Path} {f.Size / 1000000}MB {e.GetType().Name}"); }
    GC.Collect();
}
Console.WriteLine("конец");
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
