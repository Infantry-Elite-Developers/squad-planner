import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress } from "node:zlib";
import sharp from "sharp";
import { defineConfig, type Plugin } from "vite";
import { fillMaps } from "./tools/about.ts";

const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};

const branch = () => {
  const name = git("rev-parse --abbrev-ref HEAD");
  return name === "HEAD" ? git("rev-parse --short HEAD") : name;
};

const version = (): Plugin => ({
  name: "version",
  apply: "build",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: JSON.stringify({ sha: git("rev-parse --short HEAD") }),
    });
  },
});

const thumbs = (): Plugin => {
  const id = "virtual:thumbs";
  let build = false;
  return {
    name: "thumbs",
    configResolved(c) {
      build = c.command === "build";
    },
    resolveId: (s) => (s === id ? "\0" + id : undefined),
    async load(s) {
      if (s !== "\0" + id) return;
      const dir = "public/maps";
      const out: Record<string, string> = {};
      if (build && existsSync(dir))
        for (const f of readdirSync(dir).filter((f) => f.endsWith(".webp"))) {
          const source = await sharp(`${dir}/${f}`, { limitInputPixels: false })
            .resize(1024)
            .webp({ quality: 70 })
            .toBuffer();
          const hash = createHash("sha256").update(source).digest("hex").slice(0, 8);
          const fileName = `assets/thumb-${f.replace(".webp", "")}-${hash}.webp`;
          this.emitFile({ type: "asset", fileName, source });
          out[`/maps/${f}`] = `/${fileName}`;
        }
      return `export default ${JSON.stringify(out)}`;
    },
  };
};

const packed = (): Plugin => ({
  name: "packed",
  apply: "build",
  async writeBundle({ dir }, bundle) {
    const files = Object.keys(bundle).filter((f) => /\.(js|css|html)$/.test(f));
    await Promise.all(
      files.map(async (f) => {
        const path = join(dir!, f);
        await writeFile(`${path}.br`, await promisify(brotliCompress)(await readFile(path)));
      }),
    );
  },
});

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [
    react(),
    version(),
    thumbs(),
    packed(),
    { name: "about", transformIndexHtml: { order: "pre", handler: fillMaps } },
    {
      name: "overlay-download",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === "/Squad-Planner-Overlay-Setup.exe") {
            if (req.method === "HEAD") {
              res.statusCode = existsSync("release/Squad-Planner-Overlay-Setup.exe") ? 200 : 404;
              res.end();
              return;
            }
            req.url = "/release/Squad-Planner-Overlay-Setup.exe";
            res.setHeader(
              "Content-Disposition",
              "attachment; filename=Squad-Planner-Overlay-Setup.exe",
            );
          }
          next();
        });
      },
    },
  ],
  define: {
    __BUILD__: JSON.stringify(
      command === "build"
        ? {
            n: git("rev-list --count HEAD"),
            sha: git("rev-parse --short HEAD"),
            date: git("log -1 --format=%cd --date=format:%d.%m.%Y"),
            since: git("log --max-parents=0 --format=%ad --date=format:%Y-%m-%d")
              .split("\n")
              .at(-1),
          }
        : { n: "", sha: "", date: "", since: "", branch: branch() },
    ),
  },
  build: {
    rolldownOptions: {
      input: {
        main: "index.html",
        overlay: "overlay.html",
        about: "about/index.html",
        en: "en/index.html",
      },
      output: {
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            {
              name: "leaflet",
              test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/,
            },
            { name: "data", test: /[\\/]src[\\/]data[\\/](units|layers|borders|sizes)\.json/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      "/api": {
        target: process.env.API_URL ?? "http://127.0.0.1:8787",
        changeOrigin: false,
        ws: true,
      },
    },
  },
}));
