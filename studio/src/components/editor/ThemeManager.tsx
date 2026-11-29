"use client";

import { catalog } from "@/lib/catalog";
import { pickFile } from "@/lib/storage";
import { useEditor } from "@/lib/store";
import { t } from "@/lib/i18n";
import type { ThemeOptions } from "@/lib/model";

import { Icon } from "../ui";
import ColorField from "./ColorField";

export interface ThemeState {
  color: string;
  dark: boolean;
  font: string;
  radius: number;
  transition: string;
  opts: ThemeOptions;
}

/** UI kits: one click sets colours, shapes, font and component styles. */
const PRESETS: { key: string; name: string; desc: string; state: Partial<ThemeState> }[] = [
  {
    key: "material3",
    name: "Material 3",
    desc: "Google's default look",
    state: { color: "#6750A4", font: "", radius: -1, opts: {} },
  },
  {
    key: "ios",
    name: "iOS style",
    desc: "Centered titles, pill buttons, filled fields",
    state: { color: "#007AFF", font: "Inter", radius: 12, opts: { centerTitle: true, pillButtons: true, input: "filled", appBarElevation: 0, cardElevation: 0, density: "comfortable" } },
  },
  {
    key: "glass",
    name: "Soft glass",
    desc: "Large radii, airy surfaces, no shadows",
    state: { color: "#0EA5E9", font: "Poppins", radius: 24, opts: { surface: "#F4F8FB", input: "filled", cardElevation: 0, appBarElevation: 0, pillButtons: true } },
  },
  {
    key: "brutal",
    name: "Neo-brutal",
    desc: "Sharp corners, bold colours, strong app bar",
    state: { color: "#111111", font: "Rubik", radius: 0, opts: { secondary: "#FFD60A", coloredAppBar: true, cardElevation: 0, input: "outlined" } },
  },
  {
    key: "minimal",
    name: "Minimal",
    desc: "Monochrome, compact, underlined fields",
    state: { color: "#18181B", font: "Inter", radius: 8, opts: { input: "underline", cardElevation: 0, appBarElevation: 0, density: "compact" } },
  },
  {
    key: "playful",
    name: "Playful",
    desc: "Bright colours, rounded and fun",
    state: { color: "#F43F5E", font: "Nunito", radius: 20, opts: { secondary: "#22C55E", tertiary: "#F59E0B", pillButtons: true, coloredAppBar: true } },
  },
];

function Section({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold">
        <Icon name={icon} size={18} className="text-accent" /> {title}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Seg<T extends string>({ value, items, onChange }: { value: T; items: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-md bg-panel-3 p-0.5">
      {items.map(([k, l]) => (
        <button key={k} onClick={() => onChange(k)} className={`flex-1 rounded-lg py-1.5 text-[12px] font-medium ${value === k ? "bg-panel text-text shadow-card" : "text-muted"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function Switch({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px]">
      {label}
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
    </label>
  );
}

/** Theme Manager: presets, colour scheme, typography, shapes and components — with a live mock-up. */
export default function ThemeManager({ s, set }: { s: ThemeState; set: (p: Partial<ThemeState>) => void }) {
  const o = s.opts;
  const setO = (p: Partial<ThemeOptions>) => set({ opts: { ...o, ...p } });
  const r = s.radius < 0 ? 20 : s.radius;
  const fieldR = s.radius < 0 ? 4 : s.radius;
  const fg = s.dark ? "#ECECF1" : "#1C1B1F";
  const bg = o.surface || (s.dark ? "#141218" : "#FFFBFE");
  const assets = useEditor((st) => st.project?.assets);
  const assetFonts = (assets ?? []).filter((a) => /\.(ttf|otf)$/i.test(a.name)).map((a) => a.name);
  /** Own font file (TTF/OTF) → asset manager → the app font (exported and declared in pubspec). */
  const uploadFont = async () => {
    const f = await pickFile(".ttf,.otf,font/ttf,font/otf");
    if (!f) return;
    const b64 = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(",")[1] ?? "");
      r.onerror = () => rej(r.error);
      r.readAsDataURL(f);
    });
    const ext = /\.otf$/i.test(f.name) ? "otf" : "ttf";
    const name = f.name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]/g, "") + "." + ext;
    useEditor.getState().mutate((p) => {
      p.assets = [...(p.assets ?? []).filter((a) => a.name !== name), { name, data: `data:font/${ext};base64,${b64}`, size: f.size }];
    });
    set({ font: `asset:${name}` });
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_260px]">
      <div className="space-y-4">
        <Section title={t("UI kits")} icon="style">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => set({ ...p.state, opts: { ...(p.state.opts ?? {}) } })}
                className="rounded-xl border border-line p-2.5 text-left transition hover:border-accent hover:bg-accent-soft"
              >
                <span className="mb-1.5 flex gap-1">
                  <span className="h-4 w-4 rounded-full" style={{ background: p.state.color }} />
                  {p.state.opts?.secondary && <span className="h-4 w-4 rounded-full" style={{ background: p.state.opts.secondary }} />}
                </span>
                <span className="block text-[12.5px] font-semibold">{p.name}</span>
                <span className="block text-[11px] leading-snug text-muted">{t(p.desc)}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title={t("Colour scheme")} icon="palette">
          <ColorField label={t("Primary color")} value={s.color} onChange={(color) => set({ color })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <ColorField label={t("Secondary")} value={o.secondary ?? ""} onChange={(v) => setO({ secondary: v || undefined })} />
            <ColorField label={t("Tertiary")} value={o.tertiary ?? ""} onChange={(v) => setO({ tertiary: v || undefined })} />
            <ColorField label={t("Surface")} value={o.surface ?? ""} onChange={(v) => setO({ surface: v || undefined })} />
            <ColorField label={t("Error")} value={o.error ?? ""} onChange={(v) => setO({ error: v || undefined })} />
          </div>
          <Switch label={t("Dark theme")} value={s.dark} onChange={(dark) => set({ dark })} />
          <p className="text-[11.5px] text-muted">{t("Empty colours are derived from the primary colour (Material 3 tonal palette).")}</p>
        </Section>

        <Section title={t("Typography")} icon="text_fields">
          <label className="block">
            <span className="field-label">{t("Font (Google Fonts)")}</span>
            <select className="field" value={s.font} onChange={(e) => set({ font: e.target.value })} style={{ fontFamily: s.font || undefined }}>
              <option value="">{t("Default (Roboto)")}</option>
              {assetFonts.map((f) => (
                <option key={f} value={`asset:${f}`}>
                  ⬆ {f}
                </option>
              ))}
              {(catalog.fonts ?? []).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="-mt-1 text-[12px] font-medium text-accent" onClick={() => void uploadFont()}>
            ⬆ {t("Upload your own font (TTF / OTF)")}
          </button>
          <label className="block">
            <span className="field-label">
              {t("Text size")}: {Math.round((o.textScale ?? 1) * 100)}%
            </span>
            <input type="range" min={0.85} max={1.3} step={0.05} value={o.textScale ?? 1} onChange={(e) => setO({ textScale: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
          </label>
        </Section>

        <Section title={t("Shapes")} icon="rounded_corner">
          <label className="block">
            <span className="field-label">
              {t("Corner radius (buttons, cards, fields):")} {s.radius < 0 ? "Material" : `${s.radius}px`}
            </span>
            <input type="range" min={-1} max={32} value={s.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
          </label>
          <Switch label={t("Pill-shaped buttons")} value={!!o.pillButtons} onChange={(v) => setO({ pillButtons: v })} />
        </Section>

        <Section title={t("Components")} icon="widgets">
          <div>
            <span className="field-label">{t("Text fields")}</span>
            <Seg
              value={o.input ?? "outlined"}
              items={[
                ["outlined", t("Outlined")],
                ["filled", t("Filled")],
                ["underline", t("Underline")],
              ]}
              onChange={(input) => setO({ input })}
            />
          </div>
          <div>
            <span className="field-label">{t("Density")}</span>
            <Seg
              value={o.density ?? "standard"}
              items={[
                ["compact", t("Compact")],
                ["standard", t("Standard")],
                ["comfortable", t("Comfortable")],
              ]}
              onChange={(density) => setO({ density })}
            />
          </div>
          <label className="block">
            <span className="field-label">
              {t("Card shadow")}: {(o.cardElevation ?? -1) < 0 ? "Material" : o.cardElevation}
            </span>
            <input type="range" min={-1} max={12} value={o.cardElevation ?? -1} onChange={(e) => setO({ cardElevation: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
          </label>
          <Switch label={t("App bar: centred title")} value={!!o.centerTitle} onChange={(v) => setO({ centerTitle: v })} />
          <Switch label={t("App bar: primary colour")} value={!!o.coloredAppBar} onChange={(v) => setO({ coloredAppBar: v })} />
          <Switch label={t("App bar: flat (no shadow)")} value={o.appBarElevation === 0} onChange={(v) => setO({ appBarElevation: v ? 0 : undefined })} />
          <label className="block">
            <span className="field-label">{t("Screen transition")}</span>
            <select className="field" value={s.transition} onChange={(e) => set({ transition: e.target.value })}>
              <option value="material">{t("Default (Material)")}</option>
              <option value="fade">{t("Fade")}</option>
              <option value="slide">{t("Slide from right")}</option>
              <option value="up">{t("Slide up")}</option>
              <option value="none">{t("None")}</option>
            </select>
          </label>
        </Section>
      </div>

      {/* Live mock-up */}
      <div className="xl:sticky xl:top-4 xl:self-start">
        <div className="mx-auto w-[240px] overflow-hidden rounded-[28px] border-[6px] border-[#111] shadow-pop" style={{ background: bg, color: fg, fontFamily: s.font || "Roboto, sans-serif", fontSize: 13 * (o.textScale ?? 1) }}>
          <div
            className={`flex h-12 items-center px-3 text-[15px] font-semibold ${o.centerTitle ? "justify-center" : ""}`}
            style={{ background: o.coloredAppBar ? s.color : "transparent", color: o.coloredAppBar ? "#fff" : fg, boxShadow: o.appBarElevation === 0 || o.coloredAppBar ? "none" : "0 1px 3px rgb(0 0 0/.12)" }}
          >
            {t("My app")}
          </div>
          <div className="space-y-3 p-3">
            <div
              className="px-3 py-2"
              style={{
                borderRadius: fieldR,
                background: o.input === "filled" ? (s.dark ? "#2B2930" : "#ECE6F0") : "transparent",
                border: o.input === "filled" ? "none" : o.input === "underline" ? "none" : `1px solid ${s.dark ? "#938F99" : "#79747E"}`,
                borderBottom: o.input === "underline" ? `1px solid ${s.dark ? "#938F99" : "#79747E"}` : undefined,
                opacity: 0.85,
              }}
            >
              {t("Email")}
            </div>
            <div className="grid h-9 place-items-center text-[13px] font-semibold text-white" style={{ background: s.color, borderRadius: o.pillButtons ? 999 : r }}>
              {t("Continue")}
            </div>
            <div className="grid h-9 place-items-center text-[13px] font-semibold" style={{ border: `1px solid ${s.color}`, color: s.color, borderRadius: o.pillButtons ? 999 : r }}>
              {t("Cancel")}
            </div>
            <div
              className="p-3"
              style={{
                borderRadius: s.radius < 0 ? 12 : s.radius,
                background: s.dark ? "#211F26" : "#F7F2FA",
                boxShadow: (o.cardElevation ?? 1) === 0 ? "none" : `0 ${Math.max(1, o.cardElevation ?? 1)}px ${Math.max(3, (o.cardElevation ?? 1) * 3)}px rgb(0 0 0/.15)`,
              }}
            >
              <div className="font-semibold">{t("Card title")}</div>
              <div className="mt-1 flex gap-1.5">
                {[o.secondary, o.tertiary].filter(Boolean).map((c) => (
                  <span key={c} className="rounded-full px-2 py-0.5 text-[11px] text-white" style={{ background: c }}>
                    {t("Tag")}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] text-muted">{t("Approximate mock-up — the Flutter preview shows the real theme after saving.")}</p>
      </div>
    </div>
  );
}
