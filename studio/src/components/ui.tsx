"use client";

import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export function Icon({ name, className = "", size }: { name: string; className?: string; size?: number }) {
  return (
    <span className={`icon ${className}`} style={size ? { fontSize: size } : undefined} aria-hidden>
      {name}
    </span>
  );
}

type Variant = "primary" | "ghost" | "soft" | "danger" | "success";

export function Button({
  variant = "soft",
  icon,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: string }) {
  const styles: Record<Variant, string> = {
    primary: "bg-accent text-white hover:brightness-110",
    success: "bg-emerald-600 text-white hover:bg-emerald-500",
    soft: "bg-panel-3 text-text hover:bg-[#2b3142]",
    ghost: "text-muted hover:text-text hover:bg-panel-3",
    danger: "bg-red-500/15 text-red-300 hover:bg-red-500/25",
  };
  return (
    <button
      {...rest}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition disabled:opacity-40 disabled:pointer-events-none ${styles[variant]} ${className}`}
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
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; active?: boolean }) {
  return (
    <button
      {...rest}
      title={title}
      aria-label={title}
      className={`grid h-8 w-8 place-items-center rounded-lg transition disabled:opacity-30 disabled:pointer-events-none ${
        active ? "bg-accent/20 text-accent" : "text-muted hover:bg-panel-3 hover:text-text"
      } ${className}`}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

export function PanelHeader({ icon, title, right }: { icon: string; title: string; right?: ReactNode }) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
      <Icon name={icon} size={16} />
      <span className="flex-1">{title}</span>
      {right}
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
  footer,
  width = 420,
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
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={onClose}>
      <div
        className="max-h-[90vh] w-full overflow-auto rounded-2xl border border-line bg-panel shadow-2xl"
        style={{ maxWidth: width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-line px-5 py-4 text-[15px] font-semibold">{title}</div>
        <div className="space-y-3 px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Tez-tez o'zgaradigan matn maydoni: lokal holat, tashqi qiymat o'zgarsa yangilanadi. */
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
