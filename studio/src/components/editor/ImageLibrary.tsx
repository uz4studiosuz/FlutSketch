"use client";

// Free image library: photos (Lorem Picsum) and avatars (DiceBear). Tap to use the URL.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { useEditor } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";

const TOPICS = ["food", "city", "nature", "travel", "tech", "people", "sport", "fashion", "home", "abstract"];
const AVATARS = ["avataaars", "lorelei", "notionists", "adventurer", "micah", "personas", "thumbs", "shapes"];

export default function ImageLibrary({ onPick, onClose }: { onPick: (url: string) => void; onClose: () => void }) {
  const assets = useEditor((s) => s.project?.assets);
  const [tab, setTab] = useState<"photos" | "avatars" | "mine">(assets?.length ? "mine" : "photos");
  const [topic, setTopic] = useState("food");
  const [page, setPage] = useState(0);
  const photos = Array.from({ length: 12 }, (_, i) => `https://picsum.photos/seed/${encodeURIComponent(topic)}${page * 12 + i}/800/600`);
  const avatars = AVATARS.flatMap((style) =>
    Array.from({ length: 3 }, (_, i) => `https://api.dicebear.com/9.x/${style}/png?seed=${encodeURIComponent(topic)}${page * 3 + i}&size=256`),
  );
  const list = tab === "photos" ? photos : tab === "avatars" ? avatars : (assets ?? []).filter((a) => a.data.startsWith("data:image")).map((a) => a.data);
  const pickValue = (u: string) => (tab === "mine" ? `asset:${(assets ?? []).find((a) => a.data === u)?.name}` : u);
  return (
    <Modal title={t("Image library")} onClose={onClose} width={680}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(
          [
            ["photos", "photo_library", t("Photos")],
            ["avatars", "face", t("Avatars")],
            ["mine", "perm_media", t("My files")],
          ] as const
        ).map(([k, icon, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] ${tab === k ? "border-accent bg-accent-soft text-accent-ink" : "border-line"}`}
          >
            <Icon name={icon} size={16} /> {label}
          </button>
        ))}
        <input
          className="field !h-8 !w-40"
          value={topic}
          onChange={(e) => {
            setTopic(e.target.value);
            setPage(0);
          }}
          placeholder={t("Topic")}
        />
        <Button icon="refresh" onClick={() => setPage(page + 1)}>
          {t("More")}
        </Button>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {TOPICS.map((x) => (
          <button
            key={x}
            onClick={() => {
              setTopic(x);
              setPage(0);
            }}
            className={`rounded-full px-2.5 py-0.5 text-[12px] ${x === topic ? "bg-text text-bg" : "bg-panel-3 text-muted hover:text-text"}`}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === "mine" && !assets?.length && <p className="text-[13px] text-muted">{t("No files yet — upload them in Data & assets → Assets.")}</p>}
      <div className={`grid max-h-[55vh] gap-2 overflow-auto ${tab === "photos" ? "grid-cols-3" : "grid-cols-6"}`}>
        {list.map((u) => (
          <button
            key={u}
            onClick={() => {
              onPick(pickValue(u));
              onClose();
            }}
            className="overflow-hidden rounded-lg border border-line bg-panel-2 transition hover:ring-2 hover:ring-accent"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- external sample images */}
            <img src={u} alt="" loading="lazy" className={`w-full object-cover ${tab === "photos" ? "aspect-[4/3]" : "aspect-square"}`} />
          </button>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-faint">{t("Photos: Lorem Picsum (Unsplash). Avatars: DiceBear. Free to use.")}</p>
    </Modal>
  );
}
