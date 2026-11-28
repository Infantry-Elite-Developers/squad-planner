export const TOUCH = window.matchMedia("(pointer: coarse)").matches;

export const undoText = (s: string) => (TOUCH ? s.replace("Ctrl+Z", "↶") : s);
