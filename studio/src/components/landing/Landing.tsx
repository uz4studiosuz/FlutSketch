import Link from "next/link";

import LogoMark from "../LogoMark";
import { FeatureScroller, ScrollEffects, StarCount, type Step } from "./LandingClient";

const REPO = "uz4studiosuz/FlutSketch";
const GITHUB = `https://github.com/${REPO}`;
const CREATOR = {
  name: "Usmoxan",
  site: "https://usmoxan.space",
  github: "https://github.com/uz4studiosuz",
  avatar: "https://github.com/uz4studiosuz.png?size=160",
};

const STEPS: Step[] = [
  {
    key: "design",
    index: "01",
    title: "Real Flutter canvas",
    body: "Drag 59 Flutter widgets onto Material or iOS Cupertino device frames. Select AppBar, FAB, BottomNav, or any nested widget directly on the canvas.",
    points: [
      "Expandable widget palette with Page Elements and grid/list views",
      "Per-breakpoint responsive overrides for phone, tablet, and desktop",
      "Widget Studio free canvas and direct Figma frame import",
    ],
    image: "/landing/design.webp",
  },
  {
    key: "logic",
    index: "02",
    title: "Blocks and Action Flow",
    body: "Switch between 110+ Sketchware-style blocks and a clean Action Flow graph on the same underlying model, with live breakpoints and step debugging.",
    points: [
      "Persistent Supabase auth with auto-refresh and Storage uploads",
      "HTTP requests, JSON paths, local storage, and reusable custom blocks",
      "Built-in video controls, native WebView, and YouTube player",
    ],
    image: "/landing/flow.webp",
  },
  {
    key: "ai",
    index: "03",
    title: "BYOK AI agent",
    body: "Describe screens or paste a reference screenshot. SketchAgent generates layouts and logic through validated tools using your own Claude, GPT, Gemini, DeepSeek, or local Ollama key.",
    points: [
      "Every agent run collapses into a single undo step",
      "Zero platform credit lock-in — bring your own provider",
      "One-click error diagnosis from the runtime console",
    ],
    image: "/landing/agent.webp",
  },
  {
    key: "ship",
    index: "04",
    title: "Phone Player and Play Store builds",
    body: "Scan a QR code directly inside FlutSketch Player to test on your phone with instant reloads, then export clean Dart or signed Android AAB bundles.",
    points: [
      "Zero analyzer warnings out of the box",
      "Local builds, cloud GitHub Actions APKs, or static web export",
      "Google Play release checklist, store listings, and upload-key signing",
    ],
    image: "/landing/code.webp",
  },
];

const FAQ: [string, string][] = [
  [
    "Is FlutterSketch really free?",
    "Yes. It is open source under the MIT license with no account wall and no paid export gate. If you use SketchAgent, you connect your own AI API key or local Ollama server.",
  ],
  [
    "Do I need Flutter installed locally?",
    "No. The visual designer, logic blocks, AI agent, and live Flutter preview run directly in your browser. Local Flutter is only needed if you compile APKs on your own machine.",
  ],
  [
    "Where are my projects stored?",
    "Projects live locally in your browser's IndexedDB database with automatic migration from older storage, version snapshots, JSON export, and shareable links.",
  ],
  [
    "Can I edit the generated Dart code in VS Code or Android Studio?",
    "Yes. Export gives you a standard Flutter project with readable screens and zero flutter analyze warnings. There is no proprietary runtime lock-in.",
  ],
  [
    "What is new in FlutterSketch 2.2?",
    "Version 2.2 brings a new visual identity (Vermilion on Paper and Graphite themes), Figma-style Variables with light/dark modes and number tokens that export as AppColors / AppSpacing / AppTextStyles, and a plain-language Simple mode where beginners add elements with a \"+\" button, drag & drop, ready lists and actions for switches and inputs.",
  ],
];

export default function Landing() {
  return (
    <div className="landing min-h-full bg-bg text-text">
      <ScrollEffects />

      {/* Header — compact single-line navigation */}
      <header className="sticky top-0 z-50 h-14 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-5xl items-center gap-4 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={26} />
            <span className="text-[14.5px] font-semibold tracking-[-0.02em]">FlutterSketch</span>
            <span className="rounded-full border border-line bg-panel px-2 py-0.5 font-mono text-[10.5px] text-accent-ink">2.2</span>
          </Link>

          <nav className="ml-6 hidden items-center gap-6 text-[13.5px] text-muted md:flex">
            <a href="#whats-new" className="transition-colors hover:text-text">What&apos;s new</a>
            <a href="#workflow" className="transition-colors hover:text-text">Workflow</a>
            <a href="#code" className="transition-colors hover:text-text">Dart code</a>
            <a href="#faq" className="transition-colors hover:text-text">FAQ</a>
          </nav>

          <div className="flex-1" />

          <a
            href={GITHUB}
            target="_blank"
            rel="noreferrer"
            className="hidden h-8 items-center gap-2 rounded-md border border-line bg-panel px-3 text-[13px] font-medium text-text transition hover:border-line-strong sm:inline-flex"
          >
            <GitHubMark />
            <span>GitHub</span>
            <StarCount repo={REPO} />
          </a>

          <Link
            href="/projects"
            className="inline-flex h-8 items-center rounded-md bg-accent px-3.5 text-[13px] font-medium text-accent-fg transition hover:brightness-110 active:scale-[0.98]"
          >
            Open studio
          </Link>
        </div>
      </header>

      {/* Hero — fits initial viewport, clean monochrome hierarchy, real editor frame */}
      <section className="mx-auto max-w-5xl px-5 pb-20 pt-14 sm:pt-20">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 font-mono text-[11px] uppercase tracking-[0.06em] text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            <span>v2.2 · New identity · MIT</span>
          </div>

          <h1 className="mt-5 text-[42px] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-[64px]">
            Visual Flutter studio.
            <br />
            <span className="font-display text-[1.12em] font-normal italic tracking-[-0.02em] text-accent">Clean Dart out.</span>
          </h1>

          <p className="mt-5 max-w-[54ch] text-[16px] leading-[1.6] text-muted">
            Drag real Flutter widgets, wire logic with blocks or Action Flow, test live on your phone, and export zero-warning Dart.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/projects"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-5 text-[14px] font-medium text-accent-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.2)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <span>Open studio</span>
              <span className="icon !text-[17px]" aria-hidden>arrow_forward</span>
            </Link>
            <a
              href={GITHUB}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-md border border-line-strong bg-panel px-4 text-[14px] font-medium text-text transition hover:bg-panel-2 active:scale-[0.98]"
            >
              <GitHubMark />
              <span>GitHub</span>
              <StarCount repo={REPO} />
            </a>
          </div>
        </div>

        {/* Product window — ultra-flat 1px border, monochrome window controls */}
        <div data-reveal className="reveal-up mt-12 overflow-hidden rounded-xl border border-line bg-panel">
          <div className="flex h-9 items-center gap-1.5 border-b border-line bg-panel-2 px-3.5">
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="ml-3 font-mono text-[11px] text-faint">flutsketch.vercel.app/editor</span>
            <span className="ml-auto hidden items-center gap-1 font-mono text-[10.5px] text-faint sm:flex">
              <kbd className="rounded border border-line bg-panel px-1.5 py-0.5">Ctrl</kbd>
              <kbd className="rounded border border-line bg-panel px-1.5 py-0.5">K</kbd>
            </span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
          <img src="/landing/hero.webp" alt="FlutterSketch 2.2 studio with live Flutter preview" className="block w-full" />
        </div>
      </section>

      {/* What's new in 2.2 — asymmetric 3-cell bento with real visuals */}
      <section id="whats-new" className="border-t border-line py-24">
        <div className="mx-auto max-w-5xl px-5">
          <div data-reveal className="reveal max-w-xl">
            <h2 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[40px]">
              What changed in <span className="font-display font-normal italic text-accent">2.2</span>.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              A new identity, a real design-token system, and a builder anyone can use on day one.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {/* Full-width lead card */}
            <article
              data-reveal
              className="reveal grid overflow-hidden rounded-xl border border-line bg-panel md:col-span-2 md:grid-cols-[1fr_1.15fr]"
            >
              <div className="flex flex-col justify-center p-7 sm:p-9">
                <span className="w-fit rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-accent-ink">
                  Simple mode
                </span>
                <h3 className="mt-4 text-[22px] font-semibold tracking-[-0.025em]">
                  A plain-language builder for beginners
                </h3>
                <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted">
                  Heading, Text, Button, Picture, Card, Side by side, List. Tap &ldquo;+&rdquo; on the canvas to insert exactly where you want, drag tiles in, and attach actions to buttons, switches and inputs. Pro mode is one click away.
                </p>
              </div>
              <div className="border-t border-line bg-panel-2 md:border-l md:border-t-0">
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
                <img src="/landing/studio.webp" alt="Widget Studio and canvas design view" className="block h-full w-full object-cover object-top" />
              </div>
            </article>

            {/* Bottom-left card */}
            <article data-reveal className="reveal flex flex-col overflow-hidden rounded-xl border border-line bg-panel">
              <div className="p-7">
                <h3 className="text-[18px] font-semibold tracking-[-0.02em]">
                  Variables with light &amp; dark modes
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">
                  Figma-style colour and number variables. Bind any padding, radius or colour, flip the mode, and export typed AppColors, AppSpacing and AppTextStyles.
                </p>
              </div>
              <div className="mt-auto border-t border-line bg-panel-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
                <img src="/landing/debug.webp" alt="Live preview and debugger console" className="block aspect-[16/10] w-full object-cover object-top" />
              </div>
            </article>

            {/* Bottom-right card */}
            <article data-reveal className="reveal flex flex-col overflow-hidden rounded-xl border border-line bg-panel">
              <div className="p-7">
                <h3 className="text-[18px] font-semibold tracking-[-0.02em]">
                  Vermilion on Paper &amp; Graphite
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">
                  A redesigned studio with its own colour, warm neutrals, Instrument Sans &amp; Serif typography and calmer light and dark themes built for long editing sessions.
                </p>
              </div>
              <div className="mt-auto border-t border-line bg-panel-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
                <img src="/landing/map.webp" alt="Screen architecture map" className="block aspect-[16/10] w-full object-cover object-top" />
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Workflow — interactive 4-step switcher */}
      <section id="workflow" className="border-t border-line bg-panel/40 py-24">
        <div className="mx-auto max-w-5xl px-5">
          <div data-reveal className="reveal max-w-xl">
            <h2 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[40px]">
              One workspace, <span className="font-display font-normal italic">idea to APK</span>.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              Switch tabs instead of tools. Preview, logic, code, and assets stay synchronized in a single browser window.
            </p>
          </div>

          <div className="mt-12">
            <FeatureScroller steps={STEPS} />
          </div>
        </div>
      </section>

      {/* Clean Dart Code — 2-column code showcase */}
      <section id="code" className="border-t border-line py-24">
        <div className="mx-auto grid max-w-5xl items-center gap-12 px-5 lg:grid-cols-[0.9fr_1.1fr]">
          <div data-reveal className="reveal">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Zero lock-in</div>
            <h2 className="mt-3 text-[30px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[40px]">
              Standard Flutter code <span className="font-display font-normal italic">you can keep</span>.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">
              Every screen compiles to modular Dart that passes <code className="rounded bg-panel-3 px-1.5 py-0.5 font-mono text-[13px] text-text">flutter analyze</code> with zero warnings. Export the ZIP whenever you want to continue in VS Code or Android Studio.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 font-mono text-[11.5px] text-muted">
              <span className="rounded-md border border-line bg-panel px-2.5 py-1">59 Flutter widgets</span>
              <span className="rounded-md border border-line bg-panel px-2.5 py-1">110+ logic blocks</span>
              <span className="rounded-md border border-line bg-panel px-2.5 py-1">6,600+ Material icons</span>
            </div>
          </div>

          <div data-reveal className="reveal-up overflow-hidden rounded-xl border border-line bg-panel">
            <div className="flex h-9 items-center justify-between border-b border-line bg-panel-2 px-4 font-mono text-[11.5px] text-faint">
              <span>lib/screens/main_screen.dart</span>
              <span>0 warnings</span>
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-[1.7] text-muted">
              <code>
                <span className="text-text font-medium">Future&lt;void&gt;</span> _onUploadPressed() <span className="text-text font-medium">async</span> {"{"}
                {"\n"}  <span className="text-faint">{"// generated by FlutterSketch 2.2"}</span>
                {"\n"}  photo = <span className="text-text font-medium">await</span> fsPickImage(<span className="text-accent-ink">&apos;gallery&apos;</span>);
                {"\n"}  <span className="text-text font-medium">if</span> (!mounted || photo.isEmpty) <span className="text-text font-medium">return</span>;
                {"\n"}  avatarUrl = <span className="text-text font-medium">await</span> fsSbUpload(
                {"\n"}    <span className="text-accent-ink">&apos;avatars&apos;</span>,
                {"\n"}    <span className="text-accent-ink">&apos;$fsSbUserId.png&apos;</span>,
                {"\n"}    photo,
                {"\n"}  );
                {"\n"}  <span className="text-text font-medium">if</span> (mounted) setState(() {"{}"});
                {"\n"}{"}"}
              </code>
            </pre>
          </div>
        </div>
      </section>

      {/* FAQ — stripped-box editorial native <details> accordion */}
      <section id="faq" className="border-t border-line bg-panel/40 py-24">
        <div className="mx-auto max-w-3xl px-5">
          <h2 data-reveal className="reveal text-[28px] font-semibold tracking-[-0.03em] sm:text-[36px]">
            Frequently asked questions
          </h2>
          <div className="faq-list mt-8 divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex items-center justify-between gap-4 text-[15px] font-medium text-text">
                  <span>{q}</span>
                  <span className="shrink-0 font-mono text-[18px] leading-none text-muted transition-transform duration-200 group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="pt-3 pr-8 text-[14.5px] leading-[1.65] text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Maker & Closing */}
      <section className="border-t border-line py-20">
        <div className="mx-auto flex max-w-5xl flex-col gap-8 px-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- GitHub avatar */}
            <img
              src={CREATOR.avatar}
              alt={CREATOR.name}
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-lg border border-line object-cover"
            />
            <div>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Built in the open by {CREATOR.name}</h2>
              <p className="mt-1 max-w-md text-[14px] leading-relaxed text-muted">
                Started as a modern Flutter successor to Sketchware. Contribute widgets, translations, or ideas on GitHub.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={CREATOR.site}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center rounded-md border border-line bg-panel px-3.5 text-[13px] font-medium text-text transition hover:border-line-strong"
            >
              usmoxan.space
            </a>
            <a
              href={`${GITHUB}/blob/main/CONTRIBUTING.md`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center rounded-md border border-line bg-panel px-3.5 text-[13px] font-medium text-text transition hover:border-line-strong"
            >
              Contribute
            </a>
            <Link
              href="/projects"
              className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-[13px] font-medium text-accent-fg transition hover:brightness-110 active:scale-[0.98]"
            >
              Open studio
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-7 text-[12.5px] text-muted sm:flex-row sm:items-center">
          <span className="flex items-center gap-2 text-text">
            <LogoMark size={18} />
            <span className="font-medium">FlutterSketch 2.2</span>
            <span className="text-faint">· MIT License</span>
          </span>
          <span className="flex-1" />
          <a href={GITHUB} target="_blank" rel="noreferrer" className="hover:text-text">GitHub</a>
          <a href={CREATOR.site} target="_blank" rel="noreferrer" className="hover:text-text">usmoxan.space</a>
          <Link href="/projects" className="hover:text-text">Studio</Link>
        </div>
      </footer>
    </div>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
