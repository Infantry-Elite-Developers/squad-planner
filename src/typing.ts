export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

export const withMod = (e: MouseEvent | KeyboardEvent) => e.ctrlKey || e.metaKey;

export const covered = () => !!document.querySelector("dialog[open], .backdrop");

export const keysBusy = (e: KeyboardEvent) => isTyping(e.target) || covered();
