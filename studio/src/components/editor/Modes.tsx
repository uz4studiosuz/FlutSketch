"use client";

// Studio modes: Pro (everything), Agent (only the AI agent, simple UI), Designer (UI only, beta).
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";

import { bridge, type GeneratedFile } from "@/lib/bridge";
import { t } from "@/lib/i18n";
import { dartPackage, modeOf, type Project, type ProjectMode } from "@/lib/model";
import { downloadBlob } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import PrefsMenu from "../PrefsMenu";
import { Button, Icon, IconButton, Logo, Modal } from "../ui";
import BuildModal, { BuildPill } from "./BuildModal";
import { PhoneTestModal } from "./Extras";
import PreviewHost, { PreviewSlot } from "./PreviewHost";
import { ShareModal } from "./ProjectTools";

const AgentPanel = dynamic(() => import("../agent/AgentPanel"), { ssr: false });

export const MODES: { key: ProjectMode; icon: string; title: string; desc: string; beta?: boolean }[] = [
  {
    key: "simple",
    icon: "touch_app",
    title: "Simple",
    desc: "Easy visual mode: essential widgets, ready screen templates and one-click actions — switch to Pro anytime.",
  },
  {
    key: "pro",
    icon: "construction",
    title: "Pro",
    desc: "The full studio: design, logic blocks, code and the AI agent together.",
  },
  {
    key: "agent",
    icon: "auto_awesome",
    title: "Agent",
    desc: "Just describe the app — the AI agent builds everything. A simple screen anyone can use.",
  },
  {
    key: "designer",
    icon: "palette",
    title: "Designer",
    desc: "UI only, no logic: design Flutter screens and export them into your own project.",
    beta: true,
  },
];

export function ModeBadge({ mode, className = "" }: { mode: ProjectMode; className?: string }) {
  if (mode === "pro") return null;
  const m = MODES.find((x) => x.key === mode)!;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border border-line bg-panel-2 px-1.5 py-px text-[10.5px] font-medium text-muted ${className}`}>
      <Icon name={m.icon} size={12} /> {t(m.title)}
      {m.beta && <span className="text-accent">β</span>}
    </span>
  );
}

/** Mode cards for the "New project" dialog. */
export function ModePicker({
  value,
  onChange,
  grid = false,
}: {
  value: ProjectMode;
  onChange: (m: ProjectMode) => void;
  grid?: boolean;
}) {
  return (
    <div className={grid ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
      {MODES.map((m) => (
        <button
          type="button"
          key={m.key}
          onClick={() => onChange(m.key)}
          className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
            value === m.key ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong"
          }`}
        >
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${value === m.key ? "bg-accent text-accent-fg" : "bg-panel-3 text-muted"}`}>
            <Icon name={m.icon} size={18} />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold">
              {t(m.title)}
              {m.beta && <span className="rounded bg-accent-soft px-1 text-[10px] font-semibold uppercase text-accent">beta</span>}
            </span>
            <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">{t(m.desc)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function setMode(m: ProjectMode) {
  const st = useEditor.getState();
  st.mutate((p) => {
    if (m === "pro") delete p.mode;
    else p.mode = m;
  });
  st.setRunning(m === "agent");
  if (m === "designer" && st.tab === "logic") st.setTab("design");
  if (m === "simple") {
    if (!["design", "data", "settings"].includes(st.tab)) st.setTab("design");
    if (st.bp !== "phone") st.setBp("phone");
  }
}

/** Mode switcher button + dropdown (title bars). */
export function ModeMenu({ compact = false }: { compact?: boolean }) {
  const mode = useEditor((s) => modeOf(s.project));
  const [open, setOpen] = useState(false);
  const cur = MODES.find((m) => m.key === mode)!;
  if (!compact) {
    // Like Figma's Design / Dev switch: every mode one click away in the top bar.
    return (
      <div className="flex h-[34px] items-center gap-0.5 rounded-lg bg-panel-2 p-0.5" role="tablist" aria-label={t("Mode")}>
        {MODES.map((m) => (
          <button
            key={m.key}
            role="tab"
            aria-selected={m.key === mode}
            title={t(m.desc)}
            onClick={() => m.key !== mode && setMode(m.key)}
            className={`flex h-[30px] items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition ${
              m.key === mode ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"
            }`}
          >
            <Icon name={m.icon} size={16} fill={m.key === mode} />
            <span className="max-[1600px]:hidden">{t(m.title)}</span>
            {m.beta && <span className="text-[10px] text-accent max-[1600px]:hidden">β</span>}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        title={t("Mode")}
        className={`flex h-[34px] items-center gap-1.5 rounded-md border border-line px-2 text-[12.5px] font-medium transition hover:border-line-strong ${open ? "bg-panel-3" : ""}`}
      >
        <Icon name={cur.icon} size={16} />
        {!compact && <span>{t(cur.title)}</span>}
        {cur.beta && !compact && <span className="text-[10px] text-accent">β</span>}
        <Icon name="expand_more" size={15} className="text-muted" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[70]" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-[71] w-[300px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-panel p-2 shadow-pop">
            <div className="px-1.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Mode")}</div>
            <ModePicker
              value={mode}
              onChange={(m) => {
                setOpen(false);
                if (m !== mode) setMode(m);
              }}
            />
            <p className="px-1.5 pt-2 text-[11px] leading-snug text-faint">{t("Switching modes never deletes anything — you can switch back anytime.")}</p>
          </div>
        </>
      )}
    </div>
  );
}

/** Agent mode: a chat and the live app, nothing else. */
export function AgentModeEditor({ mobile }: { mobile: boolean }) {
  const project = useEditor((s) => s.project)!;
  const running = useEditor((s) => s.running);
  const saved = useEditor((s) => s.saved);
  const { setRunning, restart } = useEditor.getState();
  const [view, setView] = useState<"chat" | "app">("chat");
  const [tool, setTool] = useState<null | "phone" | "share">(null);
  const [building, setBuildingState] = useState(false);
  const [buildOpened, setBuildOpened] = useState(false);
  const setBuilding = (v: boolean) => {
    if (v) setBuildOpened(true);
    setBuildingState(v);
  };
  const [more, setMore] = useState(false);

  // The app is always live in agent mode.
  useEffect(() => {
    if (!useEditor.getState().running) setRunning(true);
  }, [setRunning]);
  useEffect(() => {
    const phone = () => setTool("phone");
    window.addEventListener("fs:phoneTest", phone);
    return () => window.removeEventListener("fs:phoneTest", phone);
  }, []);

  const actions: [string, string, () => void][] = [
    ["qr_code_2", t("Test on your phone (QR)"), () => setTool("phone")],
    ["share", t("Share via link"), () => setTool("share")],
    ["android", t("Build APK"), () => setBuilding(true)],
  ];

  const header = (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-panel px-3 pt-[env(safe-area-inset-top)]">
      <Link href="/projects" title={t("Projects")} className="shrink-0 transition hover:opacity-80">
        {mobile ? <Icon name="arrow_back" /> : <Logo size={30} />}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-[14px] font-semibold">
          {project.name}
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${saved ? "bg-ok" : "bg-amber-400"}`} />
        </div>
        <div className="truncate text-[11.5px] text-muted">{t("Agent mode — just write what you want")}</div>
      </div>
      <ModeMenu compact={mobile} />
      {!mobile && (
        <>
          <IconButton icon="restart_alt" title={t("Restart (F5)")} onClick={restart} size={34} />
          <PrefsMenu placement="bottom-end" />
        </>
      )}
      <div className="relative">
        <IconButton icon="more_vert" title={t("More")} onClick={() => setMore(!more)} active={more} size={36} />
        {more && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setMore(false)} />
            <div className="absolute right-0 top-11 z-40 w-60 rounded-xl border border-line bg-panel p-1 shadow-pop">
              {actions.map(([icon, label, fn]) => (
                <button
                  key={label}
                  onClick={() => {
                    setMore(false);
                    fn();
                  }}
                  className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[13.5px] hover:bg-panel-3"
                >
                  <Icon name={icon} size={19} className="text-muted" />
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </header>
  );

  const preview = (
    <div className="dots relative flex min-h-0 min-w-0 flex-1 flex-col">
      <PreviewSlot className="min-h-0 flex-1" />
      {!running && (
        <div className="absolute inset-x-0 bottom-4 flex justify-center">
          <Button variant="primary" icon="play_arrow" onClick={() => setRunning(true)}>
            {t("Run")}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className={`${mobile ? "fixed inset-0 overscroll-none" : "h-full"} flex flex-col overflow-hidden bg-bg`}>
      {header}
      {mobile ? (
        <>
          <div className="relative min-h-0 flex-1">
            <div className={`absolute inset-0 ${view === "chat" ? "" : "invisible"}`}>
              <AgentPanel embedded onClose={() => setView("app")} />
            </div>
            {view === "app" && <div className="absolute inset-0 flex">{preview}</div>}
          </div>
          <nav className="grid shrink-0 grid-cols-2 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
            {(
              [
                ["chat", "forum", t("Chat")],
                ["app", "smartphone", t("App")],
              ] as const
            ).map(([k, icon, label]) => (
              <button
                key={k}
                onClick={() => setView(k)}
                className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${view === k ? "text-accent" : "text-muted"}`}
              >
                <span className={`grid h-7 w-14 place-items-center rounded-full ${view === k ? "bg-accent-soft" : ""}`}>
                  <Icon name={icon} size={21} fill={view === k} />
                </span>
                {label}
              </button>
            ))}
          </nav>
        </>
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[460px] max-w-[50vw] shrink-0 flex-col border-r border-line">
            <AgentPanel embedded onClose={() => {}} />
          </aside>
          {preview}
        </div>
      )}
      <PreviewHost />
      {buildOpened && <BuildModal hidden={!building} onClose={() => setBuilding(false)} />}
      {buildOpened && !building && <BuildPill onOpen={() => setBuilding(true)} mobile={mobile} />}
      {tool === "phone" && <PhoneTestModal onClose={() => setTool(null)} />}
      {tool === "share" && <ShareModal onClose={() => setTool(null)} />}
    </div>
  );
}

/** Designer mode export: screens as plain Flutter widgets for any project. */
export function uiKitFiles(p: Project, files: GeneratedFile[]): GeneratedFile[] {
  const skip = new Set(["pubspec.yaml", "analysis_options.yaml", "lib/main.dart", "README.md"]);
  const out = files
    .filter((f) => !skip.has(f.path) && f.path.startsWith("lib/"))
    .map((f) => ({ ...f, path: `lib/flutsketch_ui/${f.path.slice(4)}` }));
  const pubspec = files.find((f) => f.path === "pubspec.yaml")?.content ?? "";
  const deps = [...pubspec.matchAll(/^ {2}([a-z_]+): (\^[\d.]+)$/gm)].map((m) => `  ${m[1]}: ${m[2]}`);
  const screens = out.filter((f) => f.path.includes("/screens/"));
  const classes = screens.map((f) => f.content.match(/^class (\w+) extends StatefulWidget/m)?.[1]);
  const readme = `# ${p.name} — Flutter UI (FlutterSketch Designer)

Copy the \`lib/flutsketch_ui\` folder into your Flutter project's \`lib/\` folder.
${deps.length ? `\nAdd these packages to your pubspec.yaml (dependencies):\n\n\`\`\`yaml\n${deps.join("\n")}\n\`\`\`\n` : ""}
Screens and components (each is a normal widget; components take their parameters as named arguments):

${screens.map((f, i) => `- \`${classes[i] ?? "?"}\` — \`import 'flutsketch_ui/screens/${f.path.split("/").pop()}';\``).join("\n")}

Use one anywhere, for example:

\`\`\`dart
Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ${classes[0] ?? "MainScreen"}()));
\`\`\`

Theme (optional): \`lib/flutsketch_ui/fs_app_theme.dart\` holds the colors and styles used in the design.
`;
  return [...out, { path: "lib/flutsketch_ui/README.md", content: readme }];
}

export function UiExportModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [files, setFiles] = useState<GeneratedFile[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    bridge
      .generate()
      .then((r) => setFiles(uiKitFiles(project, r.files)))
      .catch((e) => setErr(String(e?.message ?? e)));
  }, [project]);
  const screens = files?.filter((f) => f.path.includes("/screens/")) ?? [];
  const zip = async () => {
    if (!files) return;
    const { default: JSZip } = await import("jszip");
    const z = new JSZip();
    for (const f of files) z.file(f.path, f.content);
    downloadBlob(`${dartPackage(project)}_ui.zip`, await z.generateAsync({ type: "blob" }));
  };
  const copy = async (f: GeneratedFile) => {
    try {
      await navigator.clipboard.writeText(f.content);
      setCopied(f.path);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };
  return (
    <Modal
      title={t("Export UI to your project")}
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("Close")}
          </Button>
          <Button variant="primary" icon="folder_zip" onClick={zip} disabled={!files}>
            {t("Download UI (.zip)")}
          </Button>
        </>
      }
    >
      <p className="text-[13px] leading-relaxed text-muted">
        {t("Every screen becomes a normal Flutter widget. Copy the lib/flutsketch_ui folder into your project and use the screens like any widget — the README inside explains it.")}
      </p>
      {err && <p className="mt-3 text-[13px] text-danger">{err}</p>}
      {!files && !err && <p className="mt-4 text-[13px] text-muted">{t("Generating…")}</p>}
      <div className="mt-4 space-y-1.5">
        {screens.map((f) => (
          <div key={f.path} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
            <Icon name="smartphone" size={17} className="text-muted" />
            <span className="min-w-0 flex-1 truncate font-mono text-[12px]">{f.path.replace("lib/", "")}</span>
            <Button icon={copied === f.path ? "check" : "content_copy"} onClick={() => copy(f)}>
              {copied === f.path ? t("Copied") : t("Copy code")}
            </Button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
