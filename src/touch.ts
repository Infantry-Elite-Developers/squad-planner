export const TOUCH = window.matchMedia("(pointer: coarse)").matches;
export const PHONE = "(max-width: 800px), (pointer: coarse) and (max-height: 500px)";

export const undoText = (s: string) => (TOUCH ? s.replace("Ctrl+Z", "↶") : s);
