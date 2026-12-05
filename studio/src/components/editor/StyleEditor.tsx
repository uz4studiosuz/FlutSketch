"use client";

// Figma uslubidagi bezak muharriri: o'lcham, chekkalar (box model), fon/gradient,
// burchaklar, chegara, soya va shaffoflik. Kalitlar Dart dagi `kStyleKeys` bilan bir xil.
import { useRef, useState, type ReactNode } from "react";

import { specOf } from "@/lib/catalog";
import { findNode, parentOf, type WidgetNode, propsAt, setPropAt } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon, SectionTitle } from "../ui";
import ColorField from "./ColorField";

import { t } from "@/lib/i18n";
export const STYLE_KEYS = [
  "stPadT", "stPadR", "stPadB", "stPadL",
  "stMarT", "stMarR", "stMarB", "stMarL",
  "stBg", "stBg2", "stGrad",
  "stRadTL", "stRadTR", "stRadBR", "stRadBL",
  "stBorderW", "stBorderC", "stShadow", "stOpacity", "stBlur", "stAnim", "stAnimMs", "stAnimDelay",
  "stWMode", "stW", "stHMode", "stH", "stAlign", "stX", "stY", "stRot", "stHideOn",
] as const;

export const ALIGNMENTS = [
  "topLeft", "topCenter", "topRight",
  "centerLeft", "center", "centerRight",
  "bottomLeft", "bottomCenter", "bottomRight",
];

type Patch = Record<string, unknown>;

/** Bir nechta xususiyatni birdaniga yozish (null / "" — o'chiriladi). */
export function usePatch(node: WidgetNode) {
  const mutate = useEditor((s) => s.mutate);
  const bp = useEditor((s) => s.bp);
  return (patch: Patch, coalesce?: string) =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      for (const [k, v] of Object.entries(patch)) setPropAt(n, k, v === null || v === undefined || v === "" ? undefined : v, bp);
    }, coalesce ?? `${node.id}.${bp}.${Object.keys(patch).join(",")}`);
}

const num = (v: unknown): number | null => {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  return null;
};

/**
 * Figma kabi son maydoni: yorliqni chapga-o'ngga sudrab qiymatni o'zgartirish
 * mumkin (sichqoncha va barmoq bilan). Bo'sh — qiymat yo'q.
 */
export function NumField({
  value: value0,
  onChange,
  label,
  icon,
  placeholder = "—",
  min = 0,
  max = 10000,
  step = 1,
  className = "",
  iconClassName = "",
  title,
  raw,
  onBind,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label?: string;
  icon?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  iconClassName?: string;
  title?: string;
  /** The stored prop value: "@name" when linked to a number variable. */
  raw?: unknown;
  /** Links the field to a number variable ("@name"). */
  onBind?: (v: string) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const vars = useEditor((s) => s.project?.numberTokens);
  const bound = typeof raw === "string" && raw.startsWith("@") ? raw.slice(1) : null;
  const value = bound !== null ? (vars?.[bound] ?? null) : value0;
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const shown = text ?? (value === null ? "" : String(+value.toFixed(2)));

  const canBind = !!onBind && !!vars && Object.keys(vars).length > 0;
  return (
    <div className={`group/num relative min-w-0 ${className}`}>
    <label
      title={title}
      className="flex h-9 min-w-0 items-center gap-1 rounded-md border border-line-strong bg-panel pl-1.5 pr-1 text-[13px] focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15"
    >
      {(icon || label) && (
        <span
          className="grid h-7 min-w-6 shrink-0 cursor-ew-resize touch-none select-none place-items-center rounded-md px-1 text-[11px] font-semibold text-muted hover:bg-panel-3"
          onPointerDown={(e) => {
            e.preventDefault();
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, start: value ?? 0, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const dx = e.clientX - d.x;
            if (!d.moved && Math.abs(dx) < 3) return;
            d.moved = true;
            const factor = e.shiftKey ? 10 : 1;
            onChange(clamp(d.start + Math.round(dx / 3) * step * factor));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {icon ? <Icon name={icon} size={15} className={iconClassName} /> : label}
        </span>
      )}
      {bound !== null ? (
        <span className="flex h-full min-w-0 flex-1 items-center gap-1 text-[12.5px]" title={t("Linked to a number variable")}>
          <span className="text-accent">◆</span>
          <span className="truncate font-medium">{bound}</span>
          <span className="ml-auto shrink-0 tabular-nums text-faint">{value ?? "?"}</span>
          <button
            type="button"
            className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint hover:bg-panel-3 hover:text-text"
            title={t("Detach variable")}
            onClick={(e) => {
              e.preventDefault();
              onChange(value);
            }}
          >
            <Icon name="link_off" size={13} />
          </button>
        </span>
      ) : (
        <input
          inputMode="decimal"
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] tabular-nums outline-none placeholder:text-faint"
          value={shown}
          placeholder={placeholder}
          onFocus={(e) => {
            setText(shown);
            e.target.select();
          }}
          onChange={(e) => {
            setText(e.target.value);
            const t = e.target.value.trim();
            if (t === "") onChange(null);
            else if (!Number.isNaN(Number(t))) onChange(clamp(Number(t)));
          }}
          onBlur={() => setText(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const nv = clamp((value ?? 0) + (e.key === "ArrowUp" ? step : -step) * (e.shiftKey ? 10 : 1));
              setText(String(nv));
              onChange(nv);
            }
          }}
        />
      )}
      {canBind && bound === null && (
        <button
          type="button"
          title={t("Apply variable")}
          className={`grid h-6 w-5 shrink-0 place-items-center rounded text-[12px] text-faint hover:bg-panel-3 hover:text-accent ${picking ? "text-accent" : "opacity-0 group-hover/num:opacity-100"}`}
          onClick={(e) => {
            e.preventDefault();
            setPicking(!picking);
          }}
        >
          ◇
        </button>
      )}
    </label>
      {picking && canBind && (
        <div className="absolute right-0 top-full z-40 mt-1 max-h-60 w-48 overflow-auto rounded-lg border border-line bg-panel p-1 shadow-pop" onMouseLeave={() => setPicking(false)}>
          <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-faint">{t("Number variables")}</div>
          {Object.entries(vars!).map(([n, v]) => (
            <button
              key={n}
              type="button"
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-panel-3"
              onClick={() => {
                onBind!(`@${n}`);
                setPicking(false);
              }}
            >
              <span className="text-accent">◆</span>
              <span className="min-w-0 flex-1 truncate">{n}</span>
              <span className="tabular-nums text-faint">{v}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Kichik segmentli tanlov (ikonka yoki matn). */
export function Segmented<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label?: string; icon?: string; title?: string }[];
}) {
  return (
    <div className="flex rounded-md bg-panel-3 p-[3px]">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          title={it.title ?? it.label}
          onClick={() => onChange(it.value)}
          className={`flex h-[30px] flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-[12px] font-medium transition ${
            value === it.value ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"
          }`}
        >
          {it.icon && <Icon name={it.icon} size={16} />}
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** 3×3 joylashuv to'ri (Figma "Alignment"). Tanlangan katakni qayta bossangiz — tozalanadi. */
export function AlignGrid({
  value,
  onChange,
  allowNone = true,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  allowNone?: boolean;
}) {
  return (
    <div className="grid w-[84px] shrink-0 grid-cols-3 gap-[3px] rounded-md border border-line-strong bg-panel-2 p-[5px]">
      {ALIGNMENTS.map((a) => (
        <button
          key={a}
          type="button"
          title={a}
          onClick={() => onChange(allowNone && value === a ? null : a)}
          className="group grid aspect-square place-items-center rounded-[5px] hover:bg-panel"
        >
          <span
            className={`block rounded-full transition-all ${
              value === a ? "h-[9px] w-[9px] bg-accent" : "h-[4px] w-[4px] bg-faint group-hover:bg-muted"
            }`}
          />
        </button>
      ))}
    </div>
  );
}

function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-4 last:border-0">
      <SectionTitle right={right}>{title}</SectionTitle>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

/** Box model: tashqi (margin) va ichki (padding) chekkalar, har tomon alohida. */
function BoxModel({ node, patch }: { node: WidgetNode; patch: (p: Patch, c?: string) => void }) {
  const p = node.props;
  const vars = useEditor((s) => s.project?.numberTokens);
  const linked = (key: string) => (typeof p[key] === "string" && (p[key] as string).startsWith("@") ? (p[key] as string).slice(1) : null);
  const side = (key: string, cls: string) => (
    <input
      inputMode="decimal"
      aria-label={key}
      title={linked(key) ? `◆ ${linked(key)}` : undefined}
      className={`h-6 w-9 rounded-md bg-transparent text-center text-[12px] tabular-nums outline-none placeholder:text-faint focus:bg-panel focus:ring-2 focus:ring-accent/30 ${linked(key) ? "font-semibold text-accent underline decoration-dotted" : ""} ${cls}`}
      placeholder="0"
      value={linked(key) ? (vars?.[linked(key)!] ?? "") : (num(p[key]) ?? "")}
      onChange={(e) => {
        const t = e.target.value.trim();
        if (t === "" || t === "0") patch({ [key]: null }, `${node.id}.${key}`);
        else if (!Number.isNaN(Number(t))) patch({ [key]: Math.max(0, Number(t)) }, `${node.id}.${key}`);
      }}
    />
  );
  return (
    <div className="relative rounded-xl border border-dashed border-[#f0b46a] bg-[#fff7ec] dark:border-[#f0b46a]/40 dark:bg-[#f0b46a]/10 px-1.5 pb-1 pt-4">
      <span className="absolute left-2 top-1 text-[10px] font-semibold uppercase tracking-wide text-[#c27a1f]">margin</span>
      <div className="flex justify-center">{side("stMarT", "")}</div>
      <div className="flex items-center gap-1">
        {side("stMarL", "")}
        <div className="relative flex-1 rounded-lg border border-[#8fd3a8] bg-[#ecfaf1] dark:border-[#8fd3a8]/40 dark:bg-[#8fd3a8]/10 px-1 pb-1 pt-4">
          <span className="absolute left-2 top-1 text-[10px] font-semibold uppercase tracking-wide text-[#2f9b5b]">padding</span>
          <div className="flex justify-center">{side("stPadT", "")}</div>
          <div className="flex items-center gap-1">
            {side("stPadL", "")}
            <div className="grid h-9 flex-1 place-items-center rounded-md border border-line bg-panel text-[11px] font-medium text-muted">
              {node.name}
            </div>
            {side("stPadR", "")}
          </div>
          <div className="flex justify-center">{side("stPadB", "")}</div>
        </div>
        {side("stMarR", "")}
      </div>
      <div className="flex justify-center">{side("stMarB", "")}</div>
    </div>
  );
}

const CORNERS: [string, string, string][] = [
  ["stRadTL", t("Top-left"), "rotate-0"],
  ["stRadTR", t("Top-right"), "rotate-90"],
  ["stRadBR", t("Bottom-right"), "rotate-180"],
  ["stRadBL", t("Bottom-left"), "-rotate-90"],
];

export default function StyleEditor({ node }: { node: WidgetNode }) {
  const patch = usePatch(node);
  const bp = useEditor((s) => s.bp);
  const p = propsAt(node, bp);
  const [splitCorners, setSplitCorners] = useState(() => {
    const r = CORNERS.map(([k]) => num(p[k]) ?? 0);
    return r.some((x) => x !== r[0]);
  });
  const [allPad, setAllPad] = useState(false);

  const spec = specOf(node.type);
  const hasNativeW = spec.props.some((pr) => pr.key === "width");
  const hasNativeH = spec.props.some((pr) => pr.key === "height");
  const nativeW = hasNativeW ? num(p.width) : null;
  const nativeH = hasNativeH ? num(p.height) : null;

  const wMode = (p.stWMode as string) ?? (nativeW !== null ? "fixed" : "auto");
  const hMode = (p.stHMode as string) ?? (nativeH !== null ? "fixed" : "auto");
  const shownW = num(p.stW) ?? nativeW;
  const shownH = num(p.stH) ?? nativeH;
  const radii = CORNERS.map(([k]) => num(p[k]) ?? 0);
  const uniform = radii.every((x) => x === radii[0]);
  const hasStyle = STYLE_KEYS.some((k) => k in p);
  const pads = ["stPadT", "stPadR", "stPadB", "stPadL"].map((k) => num(p[k]) ?? 0);
  const mars = ["stMarT", "stMarR", "stMarB", "stMarL"].map((k) => num(p[k]) ?? 0);
  const setAll = (keys: string[], v: number | string | null) =>
    patch(Object.fromEntries(keys.map((k) => [k, v === null || v === 0 ? null : v])), `${node.id}.${keys[0]}*`);
  /** "@name" when every key links to the same number variable. */
  const sameRaw = (keys: string[]) => (keys.every((k) => p[k] === p[keys[0]]) ? p[keys[0]] : undefined);

  const inCanvas = (() => {
    const scr = useEditor.getState().project?.screens.find((x) => x.id === useEditor.getState().screenId);
    return scr ? parentOf(scr, node.id)?.type === "canvas" : false;
  })();

  return (
    <div>
      {inCanvas && (
        <Section title={t("Position on canvas")}>
          <div className="grid grid-cols-3 gap-2">
            <NumField label="X" value={num(p.stX) ?? 0} onChange={(v) => patch({ stX: v || null }, `${node.id}.stX`)} />
            <NumField label="Y" value={num(p.stY) ?? 0} onChange={(v) => patch({ stY: v || null }, `${node.id}.stY`)} />
            <NumField label="°" value={num(p.stRot) ?? 0} onChange={(v) => patch({ stRot: v || null }, `${node.id}.stRot`)} />
          </div>
        </Section>
      )}
      <Section
        title={t("Size & layout")}
        right={
          hasStyle && (
            <button
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium normal-case tracking-normal text-muted hover:bg-panel-3 hover:text-danger"
              onClick={() => patch(Object.fromEntries(STYLE_KEYS.map((k) => [k, null])), `${node.id}.reset`)}
            >
              <Icon name="format_color_reset" size={14} /> {t("Clear")}
            </button>
          )
        }
      >
        <div className="flex gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-1.5">
              <span className="w-5 text-[12px] font-semibold text-muted">W</span>
              <div className="flex-1">
                <Segmented
                  value={wMode as "auto" | "fixed" | "fill"}
                  onChange={(v) => {
                    const nextW = v === "fixed" ? (shownW ?? 120) : null;
                    patch({
                      stWMode: v === "auto" ? null : v,
                      stW: nextW,
                      ...(hasNativeW ? { width: nextW } : {}),
                    });
                  }}
                  items={[
                    { value: "auto", label: t("Auto"), title: t("Fit content") },
                    { value: "fixed", label: t("Fixed"), title: t("Fixed width") },
                    { value: "fill", label: t("Full"), title: t("Fill the full width") },
                  ]}
                />
              </div>
            </div>
            {wMode === "fixed" && (
              <NumField
                label="W"
                value={shownW}
                onChange={(v) => patch({ stW: v, ...(hasNativeW ? { width: v } : {}) }, `${node.id}.stW`)}
              />
            )}
            <div className="flex items-center gap-1.5">
              <span className="w-5 text-[12px] font-semibold text-muted">H</span>
              <div className="flex-1">
                <Segmented
                  value={hMode as "auto" | "fixed" | "fill"}
                  onChange={(v) => {
                    const nextH = v === "fixed" ? (shownH ?? 48) : null;
                    patch({
                      stHMode: v === "auto" ? null : v,
                      stH: nextH,
                      ...(hasNativeH ? { height: nextH } : {}),
                    });
                  }}
                  items={[
                    { value: "auto", label: t("Auto"), title: t("Fit content") },
                    { value: "fixed", label: t("Fixed"), title: t("Fixed height") },
                    { value: "fill", label: t("Full"), title: t("Fill the remaining height (on non-scrolling screens)") },
                  ]}
                />
              </div>
            </div>
            {hMode === "fixed" && (
              <NumField
                label="H"
                value={shownH}
                onChange={(v) => patch({ stH: v, ...(hasNativeH ? { height: v } : {}) }, `${node.id}.stH`)}
              />
            )}
          </div>
          <div className="flex flex-col items-center gap-1">
            <AlignGrid value={(p.stAlign as string) ?? null} onChange={(v) => patch({ stAlign: v })} />
            <span className="text-[10px] text-muted">{t("Inner alignment")}</span>
          </div>
        </div>
      </Section>

      <Section
        title={t("Spacing")}
        right={
          <button
            className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium normal-case tracking-normal ${allPad ? "bg-accent-soft text-accent" : "text-muted hover:bg-panel-3"}`}
            onClick={() => setAllPad(!allPad)}
          >
            <Icon name="link" size={14} /> {t("All")}
          </button>
        }
      >
        {allPad ? (
          <div className="grid grid-cols-2 gap-2">
            <NumField
              icon="padding"
              title={t("Padding (all sides)")}
              value={pads.every((x) => x === pads[0]) ? pads[0] || null : null}
              placeholder={pads.every((x) => x === pads[0]) ? "0" : t("Mixed")}
              onChange={(v) => setAll(["stPadT", "stPadR", "stPadB", "stPadL"], v)}
              raw={sameRaw(["stPadT", "stPadR", "stPadB", "stPadL"])}
              onBind={(v) => setAll(["stPadT", "stPadR", "stPadB", "stPadL"], v)}
            />
            <NumField
              icon="margin"
              title={t("Margin (all sides)")}
              value={mars.every((x) => x === mars[0]) ? mars[0] || null : null}
              placeholder={mars.every((x) => x === mars[0]) ? "0" : t("Mixed")}
              onChange={(v) => setAll(["stMarT", "stMarR", "stMarB", "stMarL"], v)}
              raw={sameRaw(["stMarT", "stMarR", "stMarB", "stMarL"])}
              onBind={(v) => setAll(["stMarT", "stMarR", "stMarB", "stMarL"], v)}
            />
          </div>
        ) : (
          <BoxModel node={node} patch={patch} />
        )}
      </Section>

      <Section title={t("Fill")}>
        <ColorField label={t("Background color")} value={String(p.stBg ?? "")} onChange={(v) => patch({ stBg: v, ...(v ? {} : { stBg2: null, stGrad: null }) })} />
        {p.stBg ? (
          p.stBg2 ? (
            <>
              <ColorField label={t("Gradient — second color")} value={String(p.stBg2)} onChange={(v) => patch({ stBg2: v })} />
              <Segmented
                value={((p.stGrad as string) ?? "vertical") as "vertical" | "horizontal" | "diagonal"}
                onChange={(v) => patch({ stGrad: v === "vertical" ? null : v })}
                items={[
                  { value: "vertical", icon: "south", title: t("Top to bottom") },
                  { value: "horizontal", icon: "east", title: t("Left to right") },
                  { value: "diagonal", icon: "south_east", title: "Diagonal" },
                ]}
              />
            </>
          ) : (
            <button
              className="flex items-center gap-1.5 text-[12px] font-medium text-accent"
              onClick={() => patch({ stBg2: "#A78BFA" })}
            >
              <Icon name="gradient" size={16} /> {t("Add gradient")}
            </button>
          )
        ) : null}
      </Section>

      <Section
        title={t("Corners")}
        right={
          <button
            title={t("Each corner separately")}
            className={`grid h-6 w-6 place-items-center rounded-md ${splitCorners ? "bg-accent-soft text-accent" : "text-muted hover:bg-panel-3"}`}
            onClick={() => setSplitCorners(!splitCorners)}
          >
            <Icon name="rounded_corner" size={15} />
          </button>
        }
      >
        {splitCorners ? (
          <div className="grid grid-cols-2 gap-2">
            {CORNERS.map(([k, t, rot]) => (
              <NumField
                key={k}
                title={t}
                icon="rounded_corner"
                iconClassName={rot}
                value={num(p[k])}
                placeholder="0"
                onChange={(v) => patch({ [k]: v === 0 ? null : v }, `${node.id}.${k}`)}
                raw={p[k]}
                onBind={(v) => patch({ [k]: v })}
              />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <NumField
              icon="rounded_corner"
              className="flex-1"
              value={uniform ? radii[0] || null : null}
              placeholder={uniform ? "0" : t("Mixed")}
              onChange={(v) => setAll(CORNERS.map(([k]) => k), v)}
              raw={sameRaw(CORNERS.map(([k]) => k))}
              onBind={(v) => setAll(CORNERS.map(([k]) => k), v)}
            />
            <div className="flex gap-1">
              {[0, 8, 16, 999].map((r) => (
                <button
                  key={r}
                  onClick={() => setAll(CORNERS.map(([k]) => k), r)}
                  className={`h-9 rounded-md border px-2 text-[11px] font-medium ${
                    uniform && radii[0] === r ? "border-accent bg-accent-soft text-accent" : "border-line-strong text-muted hover:text-text"
                  }`}
                >
                  {r === 999 ? "◯" : r}
                </button>
              ))}
            </div>
          </div>
        )}
      </Section>

      <Section title={t("Border")}>
        <div className="grid grid-cols-[96px_1fr] items-end gap-2">
          <NumField icon="line_weight" title={t("Width")} value={num(p.stBorderW)} placeholder="0" max={40} onChange={(v) => patch({ stBorderW: v === 0 ? null : v }, `${node.id}.stBorderW`)} raw={p.stBorderW} onBind={(v) => patch({ stBorderW: v })} />
          <ColorField label={t("Color")} value={String(p.stBorderC ?? "")} onChange={(v) => patch({ stBorderC: v })} />
        </div>
      </Section>

      <Section title={t("Effects")}>
        <div>
          <span className="field-label">{t("Shadow")}</span>
          <Segmented
            value={((p.stShadow as string) ?? "none") as "none" | "sm" | "md" | "lg"}
            onChange={(v) => patch({ stShadow: v === "none" ? null : v })}
            items={[
              { value: "none", label: t("None") },
              { value: "sm", label: "S" },
              { value: "md", label: "M" },
              { value: "lg", label: "L" },
            ]}
          />
        </div>
        <div>
          <span className="field-label">{t("Opacity")}</span>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              value={num(p.stOpacity) ?? 100}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ stOpacity: v >= 100 ? null : v }, `${node.id}.stOpacity`);
              }}
              className="h-1.5 flex-1 accent-[var(--color-accent,#eb5424)]"
            />
            <NumField
              className="w-[76px]"
              label="%"
              value={num(p.stOpacity) ?? 100}
              max={100}
              onChange={(v) => patch({ stOpacity: v === null || v >= 100 ? null : v }, `${node.id}.stOpacity`)}
            />
          </div>
        </div>
        <div>
          <span className="field-label">{t("Background blur (glass)")}</span>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={40}
              value={num(p.stBlur) ?? 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ stBlur: v <= 0 ? null : v }, `${node.id}.stBlur`);
              }}
              className="h-1.5 flex-1 accent-[var(--color-accent,#eb5424)]"
            />
            <NumField
              className="w-[76px]"
              label="px"
              value={num(p.stBlur) ?? 0}
              max={60}
              onChange={(v) => patch({ stBlur: v === null || v <= 0 ? null : v }, `${node.id}.stBlur`)}
            />
          </div>
        </div>
      </Section>
      <Section title={t("Responsive")}>
        <span className="field-label">{t("Hide on")}</span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["mobile", "smartphone", "Phone (< 600)"],
              ["tablet", "tablet_mac", "Tablet (600–1024)"],
              ["desktop", "desktop_windows", "Desktop (≥ 1024)"],
            ] as const
          ).map(([k, icon, label]) => {
            const set = new Set(String(p.stHideOn ?? "").split(",").filter(Boolean));
            const on = set.has(k);
            return (
              <button
                key={k}
                onClick={() => {
                  if (on) set.delete(k);
                  else set.add(k);
                  patch({ stHideOn: set.size ? [...set].join(",") : null });
                }}
                className={`flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] ${on ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:border-line-strong"}`}
              >
                <Icon name={icon} size={14} /> {t(label)}
              </button>
            );
          })}
        </div>
      </Section>
      <Section title={t("Animation")}>
        <div>
          <span className="field-label">{t("Entrance")}</span>
          <select
            className="field"
            value={(p.stAnim as string) ?? ""}
            onChange={(e) => patch({ stAnim: e.target.value || null, ...(e.target.value ? {} : { stAnimMs: null, stAnimDelay: null }) })}
          >
            <option value="">{t("None")}</option>
            <option value="fade">{t("Fade in")}</option>
            <option value="slideUp">{t("Slide up")}</option>
            <option value="slideLeft">{t("Slide in from right")}</option>
            <option value="scale">{t("Zoom in")}</option>
            <option value="bounce">{t("Bounce in")}</option>
          </select>
        </div>
        {Boolean(p.stAnim) && (
          <div className="grid grid-cols-2 gap-2">
            <NumField label="ms" value={num(p.stAnimMs) ?? 450} onChange={(v) => patch({ stAnimMs: v }, `${node.id}.stAnimMs`)} />
            <NumField label="kechikish" value={num(p.stAnimDelay) ?? 0} onChange={(v) => patch({ stAnimDelay: v || null }, `${node.id}.stAnimDelay`)} />
          </div>
        )}
      </Section>
    </div>
  );
}
