"use client";

// SketchAgent: chatda yozilgan buyruqlar bo'yicha ilovani quradigan AI agent.
import { useEffect, useRef, useState, type ReactNode } from "react";

import { findNode } from "@/lib/model";
import { PROVIDERS, configFor, loadConfig, providerInfo, saveConfig, type AgentConfig, type Msg } from "@/lib/agent/providers";
import { useAgent } from "@/lib/agent/store";
import type { RunStats } from "@/lib/agent/providers";
import { imageToDataUrl } from "@/lib/image";
import { useEditor, useScreen } from "@/lib/store";

import { Button, Icon, IconButton } from "../ui";
import AgentRulesModal from "./AgentRules";
import { recipesOf } from "@/lib/agent/recipes";

import { t } from "@/lib/i18n";
const SUGGESTIONS = [
  t("Build a to-do app: add tasks, a list, remove completed ones and save them"),
  t("Create a beautiful login screen: email, password and a sign-in button"),
  t("Counter: a big number, + and − buttons, reset to zero"),
  t("Make the selected widget blue with rounded corners"),
];

export function AgentAvatar({ size = 32 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-md bg-accent text-accent-fg"
      style={{ width: size, height: size }}
    >
      <Icon name="auto_awesome" size={Math.round(size * 0.56)} fill />
    </span>
  );
}

/** Yengil formatlash: **qalin**, `kod`, qatorlar. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <b key={i}>{p.slice(2, -2)}</b>
        ) : p.startsWith("`") && p.endsWith("`") ? (
          <code key={i} className="rounded bg-panel-3 px-1 font-mono text-[12px]">
            {p.slice(1, -1)}
          </code>
        ) : (
          p
        ),
      )}
    </span>
  );
}

export default function AgentPanel({ onClose, mobile = false, embedded = false }: { onClose: () => void; mobile?: boolean; embedded?: boolean }) {
  const project = useEditor((s) => s.project)!;
  const { msgs, steps, busy, error, changed, open, send, stop, reset } = useAgent();
  const [cfg, setCfg] = useState<AgentConfig | null>(null);
  const [settings, setSettings] = useState(false);
  const [rules, setRules] = useState(false);

  useEffect(() => open(project.id), [project.id, open]);
  useEffect(() => {
    const c = loadConfig();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage faqat klientda o'qiladi
    setCfg(c);
    if (!c.key && c.provider !== "custom") setSettings(true);
  }, []);

  if (!cfg) return null;
  const info = providerInfo(cfg.provider);

  return (
    <div className="flex h-full flex-col bg-panel">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-3 pt-[env(safe-area-inset-top)]">
        <AgentAvatar />
        <button className="min-w-0 flex-1 text-left" onClick={() => setSettings(!settings)} title={t("Model settings")}>
          <div className="text-[14px] font-semibold tracking-tight">SketchAgent</div>
          <div className="truncate text-[11px] text-muted">
            {info.label} · {cfg.model}
          </div>
        </button>
        {!settings && msgs.length > 0 && <IconButton icon="edit_square" title={t("New chat")} onClick={reset} disabled={busy} />}
        <IconButton icon="menu_book" title={t("Agent rules & commands")} onClick={() => setRules(true)} />
        <IconButton icon="tune" title={t("Settings")} onClick={() => setSettings(!settings)} active={settings} />
        {!embedded && <IconButton icon={mobile ? "close" : "right_panel_close"} title={t("Close")} onClick={onClose} />}
      </header>

      {rules && <AgentRulesModal onClose={() => setRules(false)} />}
      {settings ? (
        <AgentSettings
          cfg={cfg}
          onSave={(c) => {
            saveConfig(c);
            setCfg(c);
            setSettings(false);
          }}
        />
      ) : (
        <Chat msgs={msgs} steps={steps} busy={busy} error={error} changed={changed} onSend={send} onStop={stop} />
      )}
    </div>
  );
}

function Chat({
  msgs,
  steps,
  busy,
  error,
  changed,
  onSend,
  onStop,
}: {
  msgs: Msg[];
  steps: Record<string, { ok: boolean; summary: string }>;
  busy: boolean;
  error: string | null;
  changed: boolean;
  onSend: (t: string, images?: string[]) => void;
  onStop: () => void;
}) {
  const live = useAgent((s) => s.live);
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const addFiles = async (files: Iterable<Blob>) => {
    const urls: string[] = [];
    for (const f of files) if (f.type.startsWith("image/")) urls.push(await imageToDataUrl(f, 1280, 0.8));
    if (urls.length) setImages((x) => [...x, ...urls].slice(0, 3));
  };
  const list = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const screen = useScreen();
  const selectedId = useEditor((s) => s.selectedId);
  const selected = findNode(screen, selectedId);
  const undo = useEditor((s) => s.undo);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [msgs, steps, busy, error]);

  const project = useEditor((s) => s.project);
  // "/" at the start lists commands (built-in recipes and the project's own).
  const slash = /^\/[a-z0-9_-]*$/i.test(text.trim()) ? recipesOf(project).filter((r) => r.cmd.startsWith(text.trim().slice(1).toLowerCase())).slice(0, 12) : [];
  const submit = (t = text) => {
    if ((!t.trim() && images.length === 0) || busy) return;
    onSend(t, images.length ? images : undefined);
    setText("");
    setImages([]);
    if (area.current) area.current.style.height = "";
  };

  const visible = msgs.filter((m) => m.role !== "tool" && !(m.role === "user" && m.auto));

  return (
    <>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        {visible.length === 0 ? (
          <div className="flex min-h-full flex-col justify-center px-2 pb-6">
            <AgentAvatar size={44} />
            <h3 className="mt-4 text-[20px] font-semibold leading-tight tracking-tight">{t("What shall we build?")}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              {t("Describe your app in words — I'll assemble the screens, widgets and blocks. Every change can be reverted with a single \"undo\".")}
            </p>
            <div className="mt-5 space-y-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => submit(s)}
                  className="flex w-full items-start gap-2.5 rounded-xl border border-line px-3 py-2.5 text-left text-[13px] leading-snug transition hover:border-line-strong hover:bg-panel-2"
                >
                  <Icon name="arrow_outward" size={16} className="mt-px shrink-0 text-muted" />
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {visible.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="selectable max-w-[85%] rounded-2xl rounded-br-md bg-text px-3.5 py-2 text-[13.5px] leading-relaxed text-bg">
                    {m.images?.length ? (
                      <div className="mb-1.5 flex gap-1.5">
                        {m.images.map((src, k) => (
                          // eslint-disable-next-line @next/next/no-img-element -- foydalanuvchi yuborgan data URL
                          <img key={k} src={src} alt="" className="h-16 w-16 rounded-lg object-cover" />
                        ))}
                      </div>
                    ) : null}
                    <RichText text={m.shown ?? m.text} />
                  </div>
                </div>
              ) : m.role === "assistant" ? (
                <div key={i} className="space-y-2">
                  {m.text.trim() && (
                    <div className="selectable max-w-[95%] text-[13.5px] leading-relaxed text-text">
                      <RichText text={m.text.trim()} />
                    </div>
                  )}
                  {m.stats && <StatsLine s={m.stats} />}
                  {m.calls.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.calls.map((c) => {
                        const s = steps[c.id];
                        return (
                          <span
                            key={c.id}
                            title={s?.summary}
                            className={`inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-1 text-[11.5px] font-medium ${
                              !s ? "border-line text-muted" : s.ok ? "border-line bg-panel-2 text-text" : "border-red-200 bg-red-50 text-danger"
                            }`}
                          >
                            {!s ? <Spinner /> : null}
                            <span className="truncate">{s?.summary ?? c.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null,
            )}
            {busy && (
              <div className="flex items-center gap-2 text-[13px] text-muted">
                <Spinner /> <span className="animate-pulse">{t("Working…")}</span>
                {live && <StatsLine s={live} />}
              </div>
            )}
            {!busy && changed && (
              <div className="flex items-center gap-2 text-[12px] text-muted">
                <Icon name="check_circle" size={16} className="text-ok" fill /> {t("Changes applied.")}
                <button onClick={undo} className="font-medium text-text underline-offset-2 hover:underline">
                  {t("Undo")}
                </button>
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-danger">
                <div className="flex items-start gap-2">
                  <Icon name="error" size={18} className="mt-px shrink-0" />
                  <span className="min-w-0 break-words">{error}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {selected && (
          <div className="mb-2 flex items-center gap-1.5 text-[11.5px] text-muted">
            <Icon name="ads_click" size={14} /> {t("Selected:")} <span className="font-medium text-text">{selected.name}</span>
          </div>
        )}
        {images.length > 0 && (
          <div className="mb-2 flex gap-2">
            {images.map((src, k) => (
              <div key={k} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- yuklangan rasm (data URL) */}
                <img src={src} alt="" className="h-14 w-14 rounded-lg border border-line object-cover" />
                <button
                  onClick={() => setImages((x) => x.filter((_, j) => j !== k))}
                  className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-text text-bg"
                  title={t("Remove")}
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        {slash.length > 0 && (
          <div className="mb-2 max-h-56 overflow-auto rounded-xl border border-line bg-panel p-1 shadow-pop">
            {slash.map((r) => (
              <button
                key={r.cmd}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setText(`/${r.cmd} `);
                  area.current?.focus();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-panel-3"
              >
                <code className="rounded bg-panel-3 px-1.5 text-[12px] text-accent">/{r.cmd}</code>
                <span className="truncate text-muted">{r.title}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-panel px-3 py-2 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15">
          <button
            onClick={() => fileRef.current?.click()}
            title={t("Image or screenshot (build a screen from a design)")}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel-3 hover:text-text"
          >
            <Icon name="add_photo_alternate" size={20} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const f = e.target.files;
              if (f) void addFiles(Array.from(f));
              e.target.value = "";
            }}
          />
          <textarea
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files);
              if (files.some((f) => f.type.startsWith("image/"))) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            ref={area}
            rows={1}
            value={text}
            placeholder={t("E.g. increase the count by 1 when the button is tapped")}
            className="max-h-40 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-[14px] leading-relaxed outline-none placeholder:text-faint"
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                submit();
              }
            }}
          />
          {busy ? (
            <button onClick={onStop} title={t("Stop")} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-text text-bg">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-white" />
            </button>
          ) : (
            <button
              onClick={() => submit()}
              disabled={!text.trim() && images.length === 0}
              title={t("Send")}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-fg transition disabled:bg-panel-3 disabled:text-faint"
            >
              <Icon name="arrow_upward" size={18} />
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function Spinner() {
  return <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" />;
}

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
    </label>
  );
}

function AgentSettings({ cfg, onSave }: { cfg: AgentConfig; onSave: (c: AgentConfig) => void }) {
  const [c, setC] = useState(cfg);
  const [show, setShow] = useState(false);
  // What was typed for each provider in this form (switching back keeps it).
  const [drafts, setDrafts] = useState<Partial<Record<AgentConfig["provider"], AgentConfig>>>({});
  const info = providerInfo(c.provider);
  const custom = c.provider === "custom";

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      <div>
        <span className="field-label">{t("Model provider")}</span>
        <div className="grid grid-cols-2 gap-1.5">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                if (p.id === c.provider) return;
                setDrafts((d) => ({ ...d, [c.provider]: c }));
                setC(drafts[p.id] ?? (p.id === cfg.provider ? cfg : configFor(p.id)));
              }}
              className={`rounded-xl border px-2.5 py-2 text-left text-[12.5px] font-medium transition ${
                c.provider === p.id ? "border-accent bg-accent-soft text-text" : "border-line text-muted hover:border-line-strong hover:text-text"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <Row label="Model" hint={info.models.length ? t("E.g. {list}", { list: info.models.join(", ") }) : t("The local model must support tool calling")}>
        <input className="field font-mono" list="fs-agent-models" value={c.model} onChange={(e) => setC({ ...c, model: e.target.value.trim() })} />
        <datalist id="fs-agent-models">
          {info.models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </Row>

      {custom && (
        <Row label={t("API URL (OpenAI-compatible)")} hint={t("Ollama: http://localhost:11434/v1 — connected directly from the browser")}>
          <input className="field font-mono" value={c.baseUrl} onChange={(e) => setC({ ...c, baseUrl: e.target.value.trim() })} />
        </Row>
      )}

      <Row
        label={t("API key")}
        hint={
          info.keyUrl ? (
            <a href={info.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
              {t("Get a key")} <Icon name="arrow_outward" size={13} />
            </a>
          ) : undefined
        }
      >
        <div className="flex gap-1.5">
          <input
            className="field font-mono"
            type={show ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            placeholder={info.keyHint}
            value={c.key}
            onChange={(e) => setC({ ...c, key: e.target.value.trim() })}
          />
          <IconButton icon={show ? "visibility_off" : "visibility"} title={t("Show")} onClick={() => setShow(!show)} size={36} className="border border-line-strong" />
        </div>
      </Row>

      <div className="flex gap-2 rounded-xl bg-panel-2 p-3 text-[12px] leading-relaxed text-muted">
        <Icon name="lock" size={16} className="mt-px shrink-0" />
        <span>
          {t("The key is stored only in this browser. Requests are relayed to the provider through the FlutterSketch server (because of CORS) — the key is never stored or logged on the server. Usage is billed to your provider account.")}
        </span>
      </div>

      <div className="flex gap-2 pt-1">
        {c.key && (
          <Button variant="ghost" icon="delete" onClick={() => setC({ ...c, key: "" })}>
            {t("Remove key")}
          </Button>
        )}
        <div className="flex-1" />
        <Button variant="primary" icon="check" onClick={() => onSave({ ...c, model: c.model || info.model })} disabled={!custom && !c.key}>
          {t("Save")}
        </Button>
      </div>
    </div>
  );
}

/** "⏱ 12.4 s · 8,320 tokens" — time and tokens a task used. */
function StatsLine({ s }: { s: RunStats }) {
  const total = s.input + s.output;
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full bg-panel-2 px-2.5 py-0.5 font-mono text-[11px] text-muted"
      title={t("Input {i} · output {o} tokens · {n} requests", { i: s.input.toLocaleString(), o: s.output.toLocaleString(), n: s.requests })}
    >
      <span>⏱ {(s.ms / 1000).toFixed(1)} s</span>
      {total > 0 && <span>· {total.toLocaleString()} {t("tokens")}</span>}
      <span>· {t("{n} requests", { n: s.requests })}</span>
    </span>
  );
}
