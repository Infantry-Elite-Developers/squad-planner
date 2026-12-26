import { BUILD_META, BUILD_N, BUILD_SINCE, PATCH_NOTE } from "../build";
import { tr } from "../i18n";

export default function BuildMark() {
  return (
    <footer className="keys-build">
      <b className="kb-name">
        <span className="kb-n">{BUILD_N}</span>
        {tr("Сборка")}
      </b>
      <span className="kb-since">{PATCH_NOTE}</span>
      {BUILD_SINCE && <span className="kb-since">{BUILD_SINCE}</span>}
      <span className="kb-meta">
        {BUILD_META.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </span>
    </footer>
  );
}
