"use client";

import { useEffect, useState } from "react";

/** Subtle reveal-on-scroll for [data-reveal] elements (IntersectionObserver, no scroll listeners). */
export function ScrollEffects() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            (e.target as HTMLElement).dataset.in = "1";
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.08 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}

/** Live GitHub star count (falls back cleanly when offline or rate-limited). */
export function StarCount({ repo }: { repo: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    fetch(`https://api.github.com/repos/${repo}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && typeof j.stargazers_count === "number" && setN(j.stargazers_count))
      .catch(() => {});
  }, [repo]);
  if (!n) return null;
  return <span className="font-mono text-[12px] tabular-nums text-muted">{n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n}</span>;
}

export interface Step {
  key: string;
  index: string;
  title: string;
  body: string;
  points: string[];
  image: string;
}

/** Interactive workflow showcase: click or scroll steps to inspect each part of the studio. */
export function FeatureScroller({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)] lg:items-start lg:gap-12">
      <div className="divide-y divide-line border-y border-line">
        {steps.map((s, i) => {
          const isCurrent = active === i;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setActive(i)}
              className={`block w-full py-5 text-left transition-colors ${isCurrent ? "text-text" : "text-muted hover:text-text"}`}
            >
              <div className="flex items-baseline gap-3">
                <span className={`font-mono text-[11px] tabular-nums ${isCurrent ? "text-accent" : "text-faint"}`}>{s.index}</span>
                <span className="text-[17px] font-semibold tracking-[-0.02em]">{s.title}</span>
              </div>
              {isCurrent && (
                <div className="mt-3 pl-7">
                  <p className="text-[14px] leading-relaxed text-muted">{s.body}</p>
                  <ul className="mt-3.5 space-y-1.5">
                    {s.points.map((p) => (
                      <li key={p} className="flex items-start gap-2 text-[13px] text-muted">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-text/50" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                  {/* Mobile inline image */}
                  {/* eslint-disable-next-line @next/next/no-img-element -- static product screenshot */}
                  <img
                    src={s.image}
                    alt={s.title}
                    loading="lazy"
                    className="mt-5 w-full rounded-lg border border-line lg:hidden"
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="hidden lg:block">
        <div className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="flex h-9 items-center gap-1.5 border-b border-line bg-panel-2 px-3.5">
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="ml-3 font-mono text-[11px] text-faint">
              flutsketch — {steps[active]?.title.toLowerCase()}
            </span>
          </div>
          <div className="relative aspect-[1440/936] w-full bg-panel">
            {steps.map((s, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- static product screenshot
              <img
                key={s.key}
                src={s.image}
                alt={s.title}
                className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300 ${
                  active === i ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
