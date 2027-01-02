import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Option = {
  value: string;
  label: string;
  dot?: boolean;
  disabled?: boolean;
};

type Props = {
  value?: string;
  options: Option[];
  placeholder?: string;
  extra?: string;
  disabled?: boolean;
  title?: string;
  className?: string;
  onChange?: (value: string) => void;
};

export default function Dropdown({
  value,
  options,
  placeholder,
  extra,
  disabled,
  title,
  className,
  onChange,
}: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const label = options.find((o) => o.value === value)?.label ?? placeholder;

  useLayoutEffect(() => {
    if (!open) return;
    const r = button.current!.getBoundingClientRect();
    const el = list.current!;
    const below = innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = el.offsetHeight > below && above > below;
    el.style.maxHeight = `min(60vh, ${up ? above : below}px)`;
    el.style.minWidth = `${r.width}px`;
    el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = up ? "auto" : `${r.bottom + 4}px`;
    el.style.bottom = up ? `${innerHeight - r.top + 4}px` : "auto";
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !button.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", outside, true);
    document.addEventListener("wheel", outside, true);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("mousedown", outside, true);
      document.removeEventListener("wheel", outside, true);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        className={className ? `dropdown ${className}` : "dropdown"}
        title={title}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <span>{label}</span>
        {extra && <span className="dd-x">{extra}</span>}
        <svg viewBox="0 0 10 6">
          <path d="M1 1l4 4 4-4" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div ref={list} className="menu">
            {options.map((o) => (
              <button
                key={o.value}
                disabled={o.disabled}
                className={
                  [o.value === value ? "active" : "", o.disabled ? "disabled" : ""]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onClick={() => {
                  if (o.disabled) return;
                  setOpen(false);
                  onChange?.(o.value);
                }}
              >
                {o.dot && <i className="dd-dot" />}
                {o.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
