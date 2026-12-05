"use client";

import { useEffect, useState } from "react";

import { t } from "@/lib/i18n";

import { Button, Icon, Modal } from "../ui";

/** Bump with each release that has something to tell: the window opens once per version. */
export const WHATS_NEW_VERSION = "2.3";
const KEY = "fs.whatsnew";

/** Opens the window once after an update (never on the very first visit — there is nothing "new" yet). */
export function useWhatsNew(): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      const seen = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- shown once per release
      if (seen && seen !== WHATS_NEW_VERSION) setOpen(true);
      if (!seen) localStorage.setItem(KEY, WHATS_NEW_VERSION);
    } catch {}
  }, []);
  const set = (v: boolean) => {
    if (!v)
      try {
        localStorage.setItem(KEY, WHATS_NEW_VERSION);
      } catch {}
    setOpen(v);
  };
  return [open, set];
}

export default function WhatsNewModal({ onClose }: { onClose: () => void }) {
  const items: [string, string, string][] = [
    ["dashboard", t("Islands layout"), t("Panels are separate rounded sheets on a quiet frame — easier to see where you are.")],
    ["code", t("A real script editor"), t("Events in the properties panel get colours, suggestions for blocks, widgets and variables, and errors on their line.")],
    ["keyboard", t("Your own shortcuts"), t("Every action can have a key. Ctrl+/ opens the list; click a row and press the new keys.")],
    ["cloud_sync", t("API tester"), t("Try an API with method, headers and body, see the status, time and JSON — and make a collection from the answer.")],
    ["inventory_2", t("Packages"), t("Export custom widgets, blocks and design tokens as one file and import them into another project.")],
    ["view_sidebar", t("Pages, map and data"), t("Pages panel with thumbnails, linking screens on the map, real sample data in design and Ctrl+P to jump anywhere.")],
  ];
  return (
    <Modal
      title={t("What's new in {v}", { v: WHATS_NEW_VERSION })}
      onClose={onClose}
      width={520}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t("Got it")}
        </Button>
      }
    >
      <ul className="space-y-3.5">
        {items.map(([icon, title, text]) => (
          <li key={title} className="flex gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-panel-3 text-text">
              <Icon name={icon} size={18} />
            </span>
            <div>
              <div className="text-[13.5px] font-semibold">{title}</div>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
