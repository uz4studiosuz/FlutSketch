"use client";

import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

import { t } from "@/lib/i18n";
export function Icon({
  name,
  className = "",
  size,
  fill,
}: {
  name: string;
  className?: string;
  size?: number;
  fill?: boolean;
}) {
  return (
    <span
      className={`icon ${className}`}
      style={{
        ...(size ? { fontSize: size } : {}),
        ...(fill ? { fontVariationSettings: '"FILL" 1, "wght" 500, "GRAD" 0, "opsz" 20' } : {}),
      }}
      aria-hidden
    >
      {name}
    </span>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "secondary",
  icon,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: string }) {
  const styles: Record<Variant, string> = {
    primary: "bg-accent text-white shadow-[0_1px_2px_rgb(90_64_238/0.35)] hover:bg-accent-ink",
    secondary: "border border-line-strong bg-panel text-text shadow-card hover:bg-panel-2",
    ghost: "text-muted hover:bg-panel-3 hover:text-text",
    danger: "bg-danger text-white hover:brightness-95",
  };
  return (
    <button
      {...rest}
      className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3.5 text-[13px] font-medium transition disabled:pointer-events-none disabled:opacity-40 ${styles[variant]} ${className}`}
    >
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  title,
  className = "",
  active,
  size = 32,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; active?: boolean; size?: number }) {
  return (
    <button
      {...rest}
      title={title}
      aria-label={title}
      style={{ width: size, height: size }}
      className={`grid shrink-0 place-items-center rounded-[9px] transition disabled:pointer-events-none disabled:opacity-30 ${
        active ? "bg-accent-soft text-accent" : "text-muted hover:bg-panel-3 hover:text-text"
      } ${className}`}
    >
      <Icon name={icon} size={19} />
    </button>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
      <span className="flex-1">{children}</span>
      {right}
    </div>
  );
}

/** Pastki chiziqli tablar (skrinshotdagi "Setup / Configure" kabi). */
export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: ReactNode }[];
}) {
  return (
    <div className="flex gap-5 border-b border-line px-4">
      {items.map((it) => (
        <button
          key={it.value}
          onClick={() => onChange(it.value)}
          className={`-mb-px border-b-2 py-2.5 text-[13px] font-medium transition ${
            value === it.value ? "border-accent text-text" : "border-transparent text-muted hover:text-text"
          }`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
  footer,
  width = 440,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#17171c]/25 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        className="max-h-[90vh] w-full overflow-auto rounded-2xl border border-line bg-panel shadow-pop"
        style={{ maxWidth: width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center px-5 pt-5 text-[16px] font-semibold tracking-tight">
          <span className="flex-1">{title}</span>
          <IconButton icon="close" title={t("Close")} onClick={onClose} size={28} />
        </div>
        <div className="space-y-4 px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

/** Lokal holatli matn maydoni: tashqi qiymat yozish paytida ustidan yozilmaydi. */
export function TextInput({
  value,
  onChange,
  onCommit,
  multiline,
  className = "",
  ...rest
}: {
  value: string;
  onChange?: (v: string) => void;
  onCommit?: (v: string) => void;
  multiline?: boolean;
  className?: string;
  placeholder?: string;
  type?: string;
  autoFocus?: boolean;
}) {
  const [local, setLocal] = useState(value);
  const [focused, setFocused] = useState(false);
  const shown = focused ? local : value;
  const props = {
    ...rest,
    value: shown,
    className: `field ${className}`,
    onFocus: () => {
      setLocal(value);
      setFocused(true);
    },
    onBlur: () => {
      setFocused(false);
      if (local !== value) onCommit?.(local);
    },
    onChange: (e: { target: { value: string } }) => {
      setLocal(e.target.value);
      onChange?.(e.target.value);
    },
  };
  return multiline ? (
    <textarea rows={3} {...props} />
  ) : (
    <input
      {...props}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition ${value ? "bg-accent" : "bg-line-strong"}`}
    >
      <span
        className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow-sm transition-all ${value ? "left-[19px]" : "left-[3px]"}`}
      />
    </button>
  );
}

/** FlutterSketch app icon (black tile + mark). */
export function Logo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-grid shrink-0 place-items-center bg-black ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.26 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG */}
      <img src="/logo-mark.svg" alt="FlutterSketch" width={size * 0.86} height={size * 0.86} draggable={false} />
    </span>
  );
}
