export const ctrlTap = (e: MouseEvent) => e.ctrlKey && e.button === 0;

const stopClick = (e: MouseEvent) => e.stopPropagation();

export const suppressNextClick = () => {
  window.addEventListener("click", stopClick, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", stopClick, true));
};
