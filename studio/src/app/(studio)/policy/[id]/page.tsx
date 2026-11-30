import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";

import { kv } from "@/lib/server/kv";

export const metadata: Metadata = { title: "Privacy policy", robots: { index: false } };

/** Minimal markdown: "# / ##" headings, "- " lists, paragraphs. */
function Blocks({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`l${out.length}`} className="my-3 list-disc space-y-1 pl-6">{list.map((l, i) => <li key={i}>{l}</li>)}</ul>);
    list = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("- ")) {
      list.push(line.slice(2));
      continue;
    }
    flush();
    if (!line) continue;
    if (line.startsWith("## ")) out.push(<h2 key={out.length} className="mb-2 mt-7 text-[19px] font-semibold">{line.slice(3)}</h2>);
    else if (line.startsWith("# ")) out.push(<h1 key={out.length} className="mb-4 text-[28px] font-bold">{line.slice(2)}</h1>);
    else out.push(<p key={out.length} className="my-3 leading-relaxed">{line}</p>);
  }
  flush();
  return <>{out}</>;
}

export default async function PolicyPage({ params }: PageProps<"/policy/[id]">) {
  await connection();
  const { id } = await params;
  const store = kv();
  const raw = store && /^[A-Za-z0-9_-]{6,16}$/.test(id) ? await store.get(`policy:${id}`) : null;
  if (!raw) notFound();
  const p = JSON.parse(raw) as { app: string; text: string; at: number };
  return (
    <main className="mx-auto min-h-dvh max-w-[760px] bg-white px-6 py-12 text-[15px] text-neutral-800">
      <Blocks text={p.text} />
      <p className="mt-10 border-t pt-4 text-[12px] text-neutral-400">
        {p.app} · {new Date(p.at).toISOString().slice(0, 10)}
      </p>
    </main>
  );
}
