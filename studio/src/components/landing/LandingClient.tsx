"use client";

import { useEffect, useState } from "react";

/** Reveal-on-scroll for every [data-reveal] element + the top progress bar. */
export function ScrollEffects() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            (e.target as HTMLElement).dataset.in = "1";
            io.unobserve(e.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    const bar = document.getElementById("scroll-progress");
    const onScroll = () => {
      const h = document.documentElement;
      const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
      if (bar) bar.style.transform = `scaleX(${p})`;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  return <div id="scroll-progress" className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-left scale-x-0 bg-gradient-to-r from-accent via-fuchsia-500 to-amber-400" />;
}

/** Live GitHub star count (falls back to just "Star"). */
export function StarCount({ repo }: { repo: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    fetch(`https://api.github.com/repos/${repo}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && typeof j.stargazers_count === "number" && setN(j.stargazers_count))
      .catch(() => {});
  }, [repo]);
  if (!n) return null;
  return <span className="tabular-nums">{n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n}</span>;
}

export interface Step {
  key: string;
  kicker: string;
  title: string;
  body: string;
  points: string[];
  image: string;
}

/** Sticky product showcase: the screenshot follows the step you are reading. */
export function FeatureScroller({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const els = steps.map((s) => document.getElementById(`step-${s.key}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [steps]);

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] lg:gap-16">
      <div>
        {steps.map((s, i) => (
          <div
            key={s.key}
            id={`step-${s.key}`}
            data-i={i}
            className={`flex min-h-[70vh] flex-col justify-center border-l-2 py-10 pl-6 transition-colors duration-500 lg:pl-8 ${
              active === i ? "border-accent" : "border-line"
            }`}
          >
            <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-accent-ink">{s.kicker}</div>
            <h3 className={`mt-3 text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] transition-colors duration-500 sm:text-[36px] ${active === i ? "text-text" : "text-faint"}`}>
              {s.title}
            </h3>
            <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-muted">{s.body}</p>
            <ul className="mt-5 space-y-2">
              {s.points.map((p) => (
                <li key={p} className="flex gap-2.5 text-[14px] text-muted">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  {p}
                </li>
              ))}
            </ul>
            {/* Mobile: image inline */}
            {/* eslint-disable-next-line @next/next/no-img-element -- static screenshot */}
            <img src={s.image} alt={s.title} loading="lazy" className="mt-8 w-full rounded-xl border border-line shadow-pop lg:hidden" />
          </div>
        ))}
      </div>
      <div className="relative hidden lg:block">
        <div className="sticky top-[16vh]">
          <div className="relative aspect-[1440/936] w-full overflow-hidden rounded-2xl border border-line bg-panel shadow-pop">
            <div className="flex h-9 items-center gap-1.5 border-b border-line px-3.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
              <span className="ml-3 font-mono text-[11px] text-faint">fluttersketch — {steps[active]?.kicker.toLowerCase()}</span>
            </div>
            {steps.map((s, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- static screenshot
              <img
                key={s.key}
                src={s.image}
                alt={s.title}
                className={`absolute inset-x-0 bottom-0 top-9 h-[calc(100%-36px)] w-full object-cover object-top transition-all duration-700 ${
                  active === i ? "scale-100 opacity-100" : "scale-[1.03] opacity-0"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
