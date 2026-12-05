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
    index: "1",
    title: "Design on a real Flutter canvas",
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
    index: "2",
    title: "Add logic with blocks",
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
    index: "3",
    title: "Ask the agent, with your own key",
    body: "Describe screens or paste a reference screenshot. SketchAgent generates layouts and logic through validated tools using your own Claude, GPT, Gemini, DeepSeek, or local Ollama key.",
    points: [
      "Every agent run collapses into a single undo step",
      "No credits to buy. Use the provider you already pay for",
      "One-click error diagnosis from the runtime console",
    ],
    image: "/landing/agent.webp",
  },
  {
    key: "ship",
    index: "4",
    title: "Test on your phone, ship to Play",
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
    "Is it free?",
    "Yes. FlutterSketch is MIT-licensed, there is no account and no paid export. The AI agent uses your own API key or a local Ollama model.",
  ],
  [
    "Do I need Flutter installed?",
    "No. Designing, logic and the live preview all run in the browser. You only need Flutter if you want to build an APK on your own machine.",
  ],
  [
    "Where are my projects saved?",
    "In your browser (IndexedDB), with version snapshots. You can export a project as JSON or share it with a link.",
  ],
  [
    "Can I keep working in VS Code or Android Studio?",
    "Yes. Export gives you an ordinary Flutter project with readable files and no flutter analyze warnings. Nothing depends on FlutterSketch at runtime.",
  ],
  [
    "What changed in 2.2?",
    "Simple mode for people who have never built an app, colour and number variables with light and dark values, and a quieter interface. See the changelog above.",
  ],
];

const CHANGES: { title: string; body: string; image: string }[] = [
  {
    title: "Simple mode",
    body: "Plain words instead of widget names. Press + on the canvas to add a heading, a button, a list or a picture exactly where you want it.",
    image: "/landing/studio.webp",
  },
  {
    title: "Variables",
    body: "Colours with a light and a dark value, plus spacing and radius numbers. Export turns them into AppColors, AppSpacing and AppTextStyles.",
    image: "/landing/map.webp",
  },
  {
    title: "A quieter studio",
    body: "Neutral panels so your app is the most colourful thing on screen. One accent colour, used only where you can act.",
    image: "/landing/debug.webp",
  },
];

const btn = "inline-flex h-9 items-center gap-2 rounded-md px-4 text-[14px] font-medium transition active:translate-y-px";

export default function Landing() {
  return (
    <div className="landing min-h-full bg-panel text-text">
      <ScrollEffects />

      <header className="sticky top-0 z-50 h-14 border-b border-line bg-panel/90 backdrop-blur">
        <div className="mx-auto flex h-full max-w-[1080px] items-center gap-6 px-6">
          <Link href="/" className="flex items-center gap-2">
            <LogoMark size={22} />
            <span className="text-[15px] font-semibold tracking-[-0.01em]">FlutterSketch</span>
          </Link>
          <nav className="hidden items-center gap-5 text-[14px] text-muted md:flex">
            <a href="#changelog" className="hover:text-text">Changelog</a>
            <a href="#how" className="hover:text-text">How it works</a>
            <a href="#faq" className="hover:text-text">FAQ</a>
          </nav>
          <div className="flex-1" />
          <a href={GITHUB} target="_blank" rel="noreferrer" className="hidden items-center gap-2 text-[14px] text-muted hover:text-text sm:inline-flex">
            <GitHubMark />
            <StarCount repo={REPO} />
          </a>
          <Link href="/projects" className={`${btn} h-8 bg-text px-3.5 text-[13.5px] text-panel hover:opacity-90`}>
            Open studio
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-[1080px] px-6 pb-16 pt-20 sm:pt-28">
        <h1 className="max-w-[16ch] text-[44px] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[64px]">
          Build Flutter apps without writing the boilerplate.
        </h1>
        <p className="mt-6 max-w-[52ch] text-[17px] leading-[1.6] text-muted">
          Place widgets on a real Flutter canvas, add logic with blocks, try it on your phone, then export a normal Flutter project.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/projects" className={`${btn} h-10 bg-accent px-5 text-accent-fg hover:bg-accent-ink`}>
            Open studio
          </Link>
          <span className="text-[13.5px] text-faint">Free and open source · runs in your browser · no sign-up</span>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
        <img
          data-reveal
          src="/landing/hero.webp"
          alt="The FlutterSketch editor with a live Flutter preview"
          className="reveal-up mt-16 block w-full rounded-lg border border-line"
        />
      </section>

      <section id="changelog" className="border-t border-line">
        <div className="mx-auto grid max-w-[1080px] gap-10 px-6 py-20 md:grid-cols-[200px_1fr]">
          <div>
            <h2 className="text-[15px] font-semibold">Version 2.2</h2>
            <p className="mt-1 text-[14px] text-faint">December 2026</p>
          </div>
          <div className="grid gap-12">
            {CHANGES.map((c) => (
              <article key={c.title} data-reveal className="reveal grid gap-6 sm:grid-cols-[1fr_1.2fr] sm:items-start">
                <div>
                  <h3 className="text-[20px] font-semibold tracking-[-0.02em]">{c.title}</h3>
                  <p className="mt-2 text-[15px] leading-[1.65] text-muted">{c.body}</p>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
                <img src={c.image} alt={c.title} className="block aspect-[16/10] w-full rounded-md border border-line object-cover object-top" />
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="border-t border-line">
        <div className="mx-auto max-w-[1080px] px-6 py-20">
          <h2 data-reveal className="reveal max-w-[22ch] text-[32px] font-semibold leading-[1.15] tracking-[-0.03em]">
            From the first screen to a signed Play Store bundle.
          </h2>
          <div className="mt-12">
            <FeatureScroller steps={STEPS} />
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-[1080px] items-start gap-12 px-6 py-20 lg:grid-cols-[0.85fr_1.15fr]">
          <div data-reveal className="reveal">
            <h2 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.03em]">The code is yours.</h2>
            <p className="mt-4 text-[15.5px] leading-[1.65] text-muted">
              Every screen becomes a plain Dart file that passes <code className="font-mono text-[14px] text-text">flutter analyze</code> without warnings.
              Export a ZIP at any point and continue in your own editor.
            </p>
            <p className="mt-6 text-[14px] text-faint">59 widgets · 110+ logic blocks · 6,600+ Material icons</p>
          </div>
          <pre data-reveal className="reveal-up overflow-x-auto rounded-lg border border-line bg-panel-2 p-5 font-mono text-[13px] leading-[1.7] text-muted">
            <code>
              <span className="text-faint">{"// lib/screens/profile_screen.dart"}</span>
              {"\n"}<span className="text-text">Future&lt;void&gt;</span> _onUploadPressed() <span className="text-text">async</span> {"{"}
              {"\n"}  photo = <span className="text-text">await</span> fsPickImage(<span className="text-accent-ink">&apos;gallery&apos;</span>);
              {"\n"}  <span className="text-text">if</span> (!mounted || photo.isEmpty) <span className="text-text">return</span>;
              {"\n"}  avatarUrl = <span className="text-text">await</span> fsSbUpload(
              {"\n"}    <span className="text-accent-ink">&apos;avatars&apos;</span>,
              {"\n"}    <span className="text-accent-ink">&apos;$fsSbUserId.png&apos;</span>,
              {"\n"}    photo,
              {"\n"}  );
              {"\n"}  <span className="text-text">if</span> (mounted) setState(() {"{}"});
              {"\n"}{"}"}
            </code>
          </pre>
        </div>
      </section>

      <section id="faq" className="border-t border-line">
        <div className="mx-auto grid max-w-[1080px] gap-10 px-6 py-20 md:grid-cols-[200px_1fr]">
          <h2 className="text-[15px] font-semibold">Questions</h2>
          <div className="faq-list divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex items-center justify-between gap-4 text-[15.5px] font-medium">
                  <span>{q}</span>
                  <span className="shrink-0 text-[18px] leading-none text-faint transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="pb-1 pr-8 pt-2.5 text-[15px] leading-[1.65] text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-6 py-16 sm:flex-row sm:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- GitHub avatar */}
          <img src={CREATOR.avatar} alt={CREATOR.name} width={44} height={44} className="h-11 w-11 rounded-full" />
          <p className="max-w-[60ch] text-[15px] leading-[1.6] text-muted">
            Made by <a href={CREATOR.site} target="_blank" rel="noreferrer" className="text-text underline decoration-line-strong underline-offset-4 hover:decoration-text">{CREATOR.name}</a>,
            as the Flutter tool I wanted after Sketchware. Issues, widgets and translations are welcome on{" "}
            <a href={`${GITHUB}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noreferrer" className="text-text underline decoration-line-strong underline-offset-4 hover:decoration-text">GitHub</a>.
          </p>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-6 text-[13px] text-faint">
          <span>FlutterSketch 2.2 · MIT</span>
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
