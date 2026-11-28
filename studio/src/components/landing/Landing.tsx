import Link from "next/link";

import { SITE } from "@/lib/site";

import { FeatureScroller, ScrollEffects, StarCount, type Step } from "./LandingClient";

const REPO = "uz4studiosuz/FlutSketch";
const GITHUB = `https://github.com/${REPO}`;
const CREATOR = { name: "Usmoxan", site: "https://usmoxan.space", github: "https://github.com/uz4studiosuz", avatar: "https://github.com/uz4studiosuz.png?size=160" };

const STEPS: Step[] = [
  {
    key: "design",
    kicker: "01 · Design",
    title: "Drag, drop, done. Real Flutter widgets.",
    body: "37 widgets, a widget tree, Figma-style styling and device frames from iPhone to iMac. What you see is rendered by Flutter itself — not an imitation.",
    points: ["Auto / fixed / fill sizing, gradients, shadows, per-corner radius", "Simulated keyboard and frameless mode", "List templates: one card repeats for every item"],
    image: "/landing/design.webp",
  },
  {
    key: "logic",
    kicker: "02 · Logic",
    title: "Blocks or flows. Your choice — same app.",
    body: "Write logic with 110+ Sketchware-style blocks, or switch to Action Flow and build it like a flowchart. Both views edit the same model, live.",
    points: ["Variables, lists, timers, dialogs, navigation", "HTTP + JSON, Supabase auth and tables", "Custom blocks with Block Maker"],
    image: "/landing/flow.webp",
  },
  {
    key: "studio",
    kicker: "03 · Widget Studio",
    title: "Draw your own widgets like in Figma.",
    body: "A free canvas with shapes, text, icons and images — snap, resize, layer — that compiles to clean Stack + Positioned. Save it as a component and reuse it anywhere.",
    points: ["Smart guides and pixel nudging", "6,600+ Material icons", "Import frames straight from Figma"],
    image: "/landing/studio.webp",
  },
  {
    key: "debug",
    kicker: "04 · Run & debug",
    title: "Instant preview. Real debugger.",
    body: "Blocks run immediately through an interpreter. Watch variables change live, set breakpoints, step through blocks — and let AI fix the error for you.",
    points: ["Console, live variables, breakpoints, step mode", "“Fix with AI” on any error", "Scan a QR code to try it on your phone"],
    image: "/landing/debug.webp",
  },
  {
    key: "ai",
    kicker: "05 · SketchAgent",
    title: "Describe it. Or show a screenshot.",
    body: "The built-in agent builds screens, styles and logic through validated tools — with Claude, ChatGPT, Gemini, DeepSeek, OpenRouter, Groq or a local model, on your own key.",
    points: ["Every change undoable in one step", "Builds a screen from a picture", "Speaks your language"],
    image: "/landing/agent.webp",
  },
  {
    key: "ship",
    kicker: "06 · Ship",
    title: "Clean Dart. APK. Google Play.",
    body: "Export a project that passes flutter analyze with zero warnings, build an APK or a signed AAB for Google Play on your machine or in the cloud, or publish as a website.",
    points: ["One-click local builds with a tiny agent", "Upload-key signing for Play Store", "Web export to any static host"],
    image: "/landing/code.webp",
  },
];

const MORE = [
  ["account_tree", "Screen map", "See every screen and how they connect — navigate blocks, bottom bar, drawer."],
  ["auto_fix_high", "App icon maker", "Design launcher icons with gradients, shapes and 6,600 icons — exported in every size."],
  ["devices", "11 device frames", "Phones, tablets, laptops and watches, side by side."],
  ["history", "Version history", "Automatic snapshots every 10 minutes and named versions."],
  ["share", "Share as a link", "The whole project lives in the URL — no server, no account."],
  ["cloud", "Supabase & HTTP", "Sign-in, cloud tables and any REST API with JSON helpers."],
  ["translate", "Your language", "English and Uzbek built in; adding a language is one file."],
  ["dark_mode", "Light & dark", "A calm, focused editor in both themes."],
  ["terminal", "Command palette", "Ctrl K to jump anywhere, add widgets, switch devices."],
];

const FAQ = [
  ["Is FlutterSketch free?", "Yes. It is open source under the MIT license. You only pay your own AI provider if you use SketchAgent."],
  ["Do I need to install Flutter?", "No — design, logic and the live preview run in the browser. Install Flutter only to build APKs on your own computer; cloud builds need nothing."],
  ["Can I export the code?", "Yes. You get a standard Flutter project with clean Dart code (0 analyzer warnings). No lock-in — open it in VS Code or Android Studio."],
  ["Where are my projects stored?", "In your browser. Export them as JSON, share them as links or keep versions in the history."],
  ["How is it different from Sketchware or FlutterFlow?", "Sketchware-style blocks and a FlutterFlow-style action flow in one editor, a real Flutter preview, a Figma-like widget studio and an AI agent — free and open source."],
];

function I({ n, className = "" }: { n: string; className?: string }) {
  return <span className={`icon ${className}`}>{n}</span>;
}

export default function Landing() {
  return (
    <div className="landing min-h-full bg-bg text-text">
      <ScrollEffects />

      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo */}
            <img src="/icon-192.png" alt="FlutterSketch" width={28} height={28} className="rounded-[8px]" />
            <span className="text-[15px] font-semibold tracking-tight">FlutterSketch</span>
            <span className="font-mono text-[11px] text-faint">2.0</span>
          </Link>
          <nav className="ml-6 hidden items-center gap-6 text-[13.5px] text-muted md:flex">
            <a href="#features" className="hover:text-text">Features</a>
            <a href="#how" className="hover:text-text">How it works</a>
            <a href="#open-source" className="hover:text-text">Open source</a>
            <a href="#creator" className="hover:text-text">Creator</a>
            <a href="#faq" className="hover:text-text">FAQ</a>
          </nav>
          <div className="flex-1" />
          <a href={GITHUB} target="_blank" rel="noreferrer" className="hidden h-9 items-center gap-2 rounded-lg border border-line px-3 text-[13px] font-medium hover:border-line-strong sm:flex">
            <GitHubMark />
            Star <StarCount repo={REPO} />
          </a>
          <Link href="/projects" className="flex h-9 items-center gap-1.5 rounded-lg bg-text px-3.5 text-[13px] font-semibold text-bg transition hover:opacity-90">
            Open studio <I n="arrow_forward" className="!text-[17px]" />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" />
        <div className="relative mx-auto max-w-6xl px-5 pb-12 pt-20 sm:pt-28">
          <a href={GITHUB} target="_blank" rel="noreferrer" data-reveal className="reveal inline-flex items-center gap-2 rounded-full border border-line bg-panel/60 px-3 py-1 font-mono text-[11.5px] text-muted hover:text-text">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Open source · MIT · now with Widget Studio & Action Flow
          </a>
          <h1 data-reveal className="reveal mt-6 max-w-4xl text-[44px] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-[72px]">
            Sketch your app.
            <br />
            <span className="text-[0.62em] leading-[1.1] tracking-[-0.035em] text-muted">Ship real Flutter — with blocks, flows, AI and a live preview.</span>
          </h1>
          <p data-reveal className="reveal mt-6 max-w-xl text-[16.5px] leading-relaxed text-muted">
            FlutterSketch is a free visual builder for Flutter. Design with real widgets, add logic with blocks, debug it live,
            and export clean Dart code or a Play-ready app — right from your browser.
          </p>
          <div data-reveal className="reveal mt-8 flex flex-wrap items-center gap-3">
            <Link href="/projects" className="flex h-11 items-center gap-2 rounded-xl bg-text px-5 text-[14.5px] font-semibold text-bg transition hover:opacity-90">
              Start building — it&apos;s free <I n="arrow_forward" className="!text-[18px]" />
            </Link>
            <a href={GITHUB} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-xl border border-line-strong px-5 text-[14.5px] font-medium hover:bg-panel">
              <GitHubMark /> Star on GitHub <StarCount repo={REPO} />
            </a>
            <span className="font-mono text-[12px] text-faint">No sign-up · runs in your browser</span>
          </div>
        </div>

        {/* Product shot */}
        <div className="relative mx-auto max-w-6xl px-5 pb-20">
          <div data-reveal className="reveal-up hero-shot overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_40px_120px_-30px_rgb(98_80_247/0.45)]">
            <div className="flex h-9 items-center gap-1.5 border-b border-line px-3.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
              <span className="ml-3 font-mono text-[11px] text-faint">flutsketch.vercel.app/editor</span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
            <img src="/landing/hero.webp" alt="FlutterSketch editor with a live Flutter preview" className="block w-full" />
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="border-y border-line bg-panel/40">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px px-5 sm:grid-cols-5">
          {[
            ["37", "Flutter widgets"],
            ["110+", "logic blocks"],
            ["6,600+", "Material icons"],
            ["7", "AI providers"],
            ["0", "lines of code needed"],
          ].map(([v, l], i) => (
            <div key={l} data-reveal className="reveal py-8 text-center" style={{ transitionDelay: `${i * 70}ms` }}>
              <div className="text-[32px] font-semibold tracking-tight">{v}</div>
              <div className="mt-1 font-mono text-[11.5px] uppercase tracking-wider text-faint">{l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Sticky showcase */}
      <section id="features" className="mx-auto max-w-6xl px-5 py-24">
        <div data-reveal className="reveal max-w-2xl">
          <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-faint">Everything in one editor</div>
          <h2 className="mt-3 text-[36px] font-semibold leading-[1.08] tracking-[-0.035em] sm:text-[48px]">
            From idea to installed app. <span className="text-muted">Without leaving the tab.</span>
          </h2>
        </div>
        <div className="mt-10">
          <FeatureScroller steps={STEPS} />
        </div>
      </section>

      {/* More features */}
      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {MORE.map(([icon, title, body], i) => (
            <div key={title} data-reveal className="reveal group bg-bg p-7 transition hover:bg-panel" style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent-ink transition group-hover:scale-110">
                <I n={icon} />
              </div>
              <h3 className="mt-4 text-[16px] font-semibold">{title}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-line bg-panel/40">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <h2 data-reveal className="reveal text-[36px] font-semibold tracking-[-0.035em] sm:text-[44px]">
            Three steps. <span className="text-muted">Zero setup.</span>
          </h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              ["Design", "Pick a sample or start blank. Drag widgets onto a real device frame, or import your Figma frames."],
              ["Add logic", "Connect events to actions with blocks or Action Flow. Hit Run — it works instantly, with a debugger."],
              ["Ship", "Download clean Flutter code, build an APK or a Google Play bundle, or publish it as a website."],
            ].map(([title, body], i) => (
              <div key={title} data-reveal className="reveal rounded-2xl border border-line bg-bg p-7" style={{ transitionDelay: `${i * 100}ms` }}>
                <div className="font-mono text-[13px] text-accent-ink">0{i + 1}</div>
                <h3 className="mt-3 text-[20px] font-semibold">{title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Code */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 lg:grid-cols-2">
        <div data-reveal className="reveal">
          <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-faint">No lock-in</div>
          <h2 className="mt-3 text-[36px] font-semibold leading-[1.08] tracking-[-0.035em] sm:text-[44px]">
            Real Flutter. <span className="text-muted">Real Dart. Yours.</span>
          </h2>
          <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-muted">
            Every screen becomes readable Dart — the kind you would write by hand. It passes <code className="font-mono text-text">flutter analyze</code> with zero
            warnings, so you can keep building in your IDE whenever you outgrow the visual editor.
          </p>
        </div>
        <pre data-reveal className="reveal-up overflow-auto rounded-2xl border border-line bg-panel p-6 font-mono text-[12.5px] leading-relaxed text-muted shadow-pop">
          <code>
            <span className="text-fuchsia-400">class</span> <span className="text-amber-300">CounterScreen</span> <span className="text-fuchsia-400">extends</span> StatefulWidget {"{"}
            {"\n"}  <span className="text-faint">{"// generated by FlutterSketch"}</span>
            {"\n"}  <span className="text-fuchsia-400">int</span> count = <span className="text-sky-400">0</span>;
            {"\n"}
            {"\n"}  <span className="text-fuchsia-400">void</span> <span className="text-amber-300">_onAddPressed</span>() {"{"}
            {"\n"}    setState(() =&gt; count += <span className="text-sky-400">1</span>);
            {"\n"}    <span className="text-fuchsia-400">if</span> (count == <span className="text-sky-400">10</span>) {"{"}
            {"\n"}      ScaffoldMessenger.of(context).showSnackBar(
            {"\n"}        <span className="text-fuchsia-400">const</span> SnackBar(content: Text(<span className="text-emerald-400">&apos;Ten!&apos;</span>)));
            {"\n"}    {"}"}
            {"\n"}  {"}"}
            {"\n"}{"}"}
          </code>
        </pre>
      </section>

      {/* Open source */}
      <section id="open-source" className="mx-auto max-w-6xl px-5 pb-24">
        <div data-reveal className="reveal-up relative overflow-hidden rounded-3xl border border-line bg-panel p-10 text-center sm:p-16">
          <div className="pointer-events-none absolute -bottom-32 left-1/2 h-72 w-[700px] -translate-x-1/2 rounded-full bg-accent/25 blur-[100px]" />
          <div className="relative">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-400/15 text-amber-400">
              <I n="star" className="!text-[30px] [font-variation-settings:'FILL'_1]" />
            </div>
            <h2 className="mt-6 text-[34px] font-semibold tracking-[-0.035em] sm:text-[46px]">Built in the open. Powered by stars.</h2>
            <p className="mx-auto mt-4 max-w-xl text-[16px] leading-relaxed text-muted">
              FlutterSketch is free and open source. If it saves you time, please give it a ⭐ on GitHub — it is the simplest way to help the project
              grow, reach more makers and keep it free.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a href={GITHUB} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-xl bg-text px-5 text-[14.5px] font-semibold text-bg hover:opacity-90">
                <GitHubMark /> Star on GitHub <StarCount repo={REPO} />
              </a>
              <a href={`${GITHUB}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-xl border border-line-strong px-5 text-[14.5px] font-medium hover:bg-bg">
                <I n="code" /> Contribute
              </a>
              <a href={`${GITHUB}/tree/main/studio/src/locales`} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-xl border border-line-strong px-5 text-[14.5px] font-medium hover:bg-bg">
                <I n="translate" /> Translate
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Creator */}
      <section id="creator" className="border-y border-line bg-panel/40">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 py-20 md:flex-row md:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- GitHub avatar */}
          <img data-reveal src={CREATOR.avatar} alt={CREATOR.name} width={96} height={96} className="reveal h-24 w-24 rounded-3xl border border-line object-cover" />
          <div data-reveal className="reveal flex-1">
            <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-faint">The maker</div>
            <h2 className="mt-2 text-[30px] font-semibold tracking-[-0.03em]">Made by {CREATOR.name}</h2>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">
              Developer and designer building tools that make app creation accessible to everyone. FlutterSketch started as a love letter to
              Sketchware and grew into a full Flutter studio. See more of my work and say hi.
            </p>
          </div>
          <div data-reveal className="reveal flex flex-wrap gap-3">
            <a href={CREATOR.site} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-xl bg-text px-5 text-[14px] font-semibold text-bg hover:opacity-90">
              <I n="language" /> usmoxan.space
            </a>
            <a href={CREATOR.github} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-xl border border-line-strong px-5 text-[14px] font-medium hover:bg-bg">
              <GitHubMark /> GitHub
            </a>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-24">
        <h2 data-reveal className="reveal text-center text-[36px] font-semibold tracking-[-0.035em]">Questions</h2>
        <div className="mt-10 divide-y divide-line rounded-2xl border border-line">
          {FAQ.map(([q, a]) => (
            <details key={q} data-reveal className="reveal group px-6 py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15.5px] font-medium">
                {q}
                <I n="add" className="text-muted transition group-open:rotate-45" />
              </summary>
              <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-6xl px-5 pb-24 text-center">
        <h2 data-reveal className="reveal text-[40px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[60px]">
          Your next app
          <br />
          <span className="text-muted">is one sketch away.</span>
        </h2>
        <div data-reveal className="reveal mt-8 flex justify-center gap-3">
          <Link href="/projects" className="flex h-12 items-center gap-2 rounded-xl bg-text px-6 text-[15px] font-semibold text-bg hover:opacity-90">
            Open FlutterSketch <I n="arrow_forward" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-[13px] text-muted sm:flex-row sm:items-center">
          <span className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo */}
            <img src="/icon-192.png" alt="" width={20} height={20} className="rounded-[6px]" /> FlutterSketch · MIT License
          </span>
          <span className="flex-1" />
          <a href={GITHUB} target="_blank" rel="noreferrer" className="hover:text-text">GitHub</a>
          <a href={CREATOR.site} target="_blank" rel="noreferrer" className="hover:text-text">usmoxan.space</a>
          <Link href="/projects" className="hover:text-text">Studio</Link>
          <span className="font-mono text-[11.5px] text-faint">{SITE.title.split(" — ")[0]}</span>
        </div>
      </footer>
    </div>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
