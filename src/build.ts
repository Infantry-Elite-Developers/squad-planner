import { tr } from "./i18n";

declare const __BUILD__: { n: string; sha: string; date: string };

const { n, sha, date } = __BUILD__;

export const BUILD = sha
  ? [tr("сборка {n}", { n }), sha, date].join(" · ")
  : tr("сборка dev");

export const BUILD_TAG = sha ? `#${n} · ${sha}` : "dev";
