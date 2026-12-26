import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

export type Json = Record<string, any>;
export type Ref = { ObjectName: string; ObjectPath: string } | null | undefined;
export type Thing = {
  Type: string;
  Name: string;
  Outer?: Ref;
  Template?: Ref;
  Properties?: Json;
  Rows?: Json;
  Names?: Json;
  pkg: string;
  index: number;
};

const KEEP = 40;

export class Raw {
  private text = new Map<string, string>();
  private open = new Map<string, Thing[]>();
  readonly paths: string[] = [];

  static async read(file: string) {
    const raw = new Raw();
    const lines = createInterface({ input: createReadStream(file).pipe(createGunzip()) });
    for await (const line of lines) {
      const cut = line.indexOf("\t");
      const path = line.slice(0, cut);
      raw.paths.push(path);
      raw.text.set(path.toLowerCase(), line.slice(cut + 1));
    }
    return raw;
  }

  has(path: string) {
    return this.text.has(path.toLowerCase());
  }

  pkg(path: string): Thing[] {
    const key = path.toLowerCase();
    let list = this.open.get(key);
    if (list) this.open.delete(key);
    else {
      const text = this.text.get(key);
      if (text === undefined) throw new Error(`нет пакета ${path}`);
      list = JSON.parse(text) as Thing[];
      list.forEach((t, i) => {
        t.pkg = path;
        t.index = i;
      });
      if (this.open.size >= KEEP) this.open.delete(this.open.keys().next().value!);
    }
    this.open.set(key, list);
    return list;
  }

  get(ref: Ref): Thing | null {
    if (!ref?.ObjectPath) return null;
    const dot = ref.ObjectPath.lastIndexOf(".");
    const path = ref.ObjectPath.slice(0, dot);
    return this.has(path) ? (this.pkg(path)[Number(ref.ObjectPath.slice(dot + 1))] ?? null) : null;
  }

  asset(ref: { AssetPathName?: string } | string | null | undefined): Thing[] | null {
    const path = (typeof ref === "string" ? ref : ref?.AssetPathName)?.split(".")[0];
    return path && this.has(path) ? this.pkg(path) : null;
  }

  prop(thing: Thing | null, name: string): any {
    for (let t = thing, n = 0; t && n < 20; t = this.get(t.Template), n++) {
      const v = t.Properties?.[name];
      if (v !== undefined) return v;
    }
    return undefined;
  }
}

export const field = (o: Json | null | undefined, name: string) => {
  if (!o) return undefined;
  if (name in o) return o[name];
  const key = Object.keys(o).find((k) => k.startsWith(name + "_"));
  return key === undefined ? undefined : o[key];
};
