import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconCheck, IconChevronDown } from "../icons";

export interface SelectOption {
  value: string;
  label: string;
  color?: string;
  hint?: string;
}

interface SelectBoxProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  className?: string;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  leading?: ReactNode;
}

export function SelectBox({ value, options, onChange, className = "", ariaLabel, placeholder = "—", disabled = false, leading }: SelectBoxProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const width = Math.max(190, Math.min(320, rect.width));
      const spaceBelow = window.innerHeight - rect.bottom - margin - gap;
      const spaceAbove = rect.top - margin - gap;
      const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(120, Math.min(340, openAbove ? spaceAbove : spaceBelow));
      const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin);
      setMenuStyle(openAbove
        ? { left, bottom: window.innerHeight - rect.top + gap, width, maxHeight }
        : { left, top: rect.bottom + gap, width, maxHeight });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`select-field ${className}${open ? " is-open" : ""}`}
        onClick={() => !disabled && setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
      >
        {leading}
        {selected?.color ? <i className="select-field__swatch" style={{ background: selected.color }} /> : null}
        <span className="select-field__label">{selected?.label ?? placeholder}</span>
        <IconChevronDown size={13} className="select-field__chevron" />
      </button>
      {open && menuStyle ? createPortal(
        <div ref={menuRef} className="select-popover" role="listbox" style={{ position: "fixed", left: menuStyle.left, top: menuStyle.top, bottom: menuStyle.bottom, width: menuStyle.width, maxHeight: menuStyle.maxHeight }}>
          {options.map((option) => (
            <button key={option.value} type="button" role="option" aria-selected={option.value === value} className={`select-popover__option${option.value === value ? " is-selected" : ""}`} onClick={() => { onChange(option.value); setOpen(false); }}>
              {option.color ? <i className="select-popover__swatch" style={{ background: option.color }} /> : <span className="select-popover__swatch select-popover__swatch--empty" />}
              <span className="select-popover__copy">
                <span>{option.label}</span>
                {option.hint ? <small>{option.hint}</small> : null}
              </span>
              {option.value === value ? <IconCheck size={14} className="select-popover__check" /> : null}
            </button>
          ))}
        </div>,
        document.body,
      ) : null}
    </>
  );
}
