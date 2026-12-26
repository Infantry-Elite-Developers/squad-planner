import game from "./data/game.json";
import { locale, tr } from "./i18n";

declare const __BUILD__: {
  n: string;
  sha: string;
  date: string;
  since?: string;
  branch?: string;
};

const { n, sha, date, since, branch } = __BUILD__;

export const BUILD_N = sha ? n : "dev";

export const BUILD_SINCE = since
  ? tr("в работе с {d}", {
      d: `${new Date(`${since}T12:00:00Z`).toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
      })} ${since.slice(0, 4)}`,
    })
  : "";

export const BUILD_META = sha ? [date, sha] : [branch].filter((x): x is string => !!x);

export const BUILD_TAG = sha ? `#${n} · ${sha}` : ["dev", branch].filter(Boolean).join(" · ");

export const SHA = sha;

export const PATCH = game.patch;
export const PATCH_NOTE = tr("Карты, точки, деки и орудия на сайте из патча {v}", {
  v: game.patch,
});
