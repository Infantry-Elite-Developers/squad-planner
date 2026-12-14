import { tr } from "./i18n";

declare const __BUILD__: { n: string; sha: string; date: string; branch?: string };

const { n, sha, date, branch } = __BUILD__;

export const BUILD = sha
  ? [tr("Сборка {n}", { n }), sha, date].join(" · ")
  : [tr("Сборка dev"), branch].filter(Boolean).join(" · ");

export const BUILD_TAG = sha ? `#${n} · ${sha}` : ["dev", branch].filter(Boolean).join(" · ");

export const SHA = sha;
