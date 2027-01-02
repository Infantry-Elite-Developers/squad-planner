import { tr } from "./i18n";

export async function copyLater(text: Promise<string>) {
  try {
    const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
    blob.catch(() => undefined);
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
    return true;
  } catch {
    const ready = await text;
    try {
      await navigator.clipboard.writeText(ready);
      return true;
    } catch {
      window.prompt(tr("Скопируй ссылку:"), ready);
      return false;
    }
  }
}
