import { tr } from "./i18n";

declare const __BUILD__: { n: string; sha: string; date: string };

const { n, sha, date } = __BUILD__;

export const BUILD = sha
  ? [tr("Сборка {n}", { n }), sha, date].join(" · ")
  : tr("Сборка dev");

export const BUILD_TAG = sha ? `#${n} · ${sha}` : "dev";

export const SHA = sha;
