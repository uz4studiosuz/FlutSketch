"use client";

import { useState } from "react";

import { validateIdentifier } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import { usedNames } from "@/lib/tree";

import { Button, Modal } from "../ui";

import { t } from "@/lib/i18n";
/** Yangi ekran o'zgaruvchisi (son, matn, ha/yo'q, ro'yxat). */
export default function AddVarModal({ onClose }: { onClose: () => void }) {
  const screen = useScreen();
  const [name, setName] = useState("");
  const [type, setType] = useState("number");
  const [initial, setInitial] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [global, setGlobal] = useState(false);
  const project = useEditor((s) => s.project);
  const hints: Record<string, string> = { number: "0", text: "Salom", bool: t("true or false"), list: t("apple, pear, 3") };
  const submit = () => {
    const n = name.trim();
    const taken = global ? (project?.screens ?? []).some((s) => usedNames(s, project).has(n)) : usedNames(screen, project).has(n);
    const e = validateIdentifier(n) ?? (taken ? t("This name is taken") : null);
    if (e) return setErr(e);
    useEditor.getState().mutate((p, s) => {
      const v = { name: n, type, initial: initial.trim() };
      if (global) (p.globals ??= []).push(v);
      else s.variables.push(v);
    });
    onClose();
  };
  return (
    <Modal
      title={t("New variable")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("Cancel")}</Button>
          <Button variant="primary" onClick={submit}>{t("Add")}</Button>
        </>
      }
    >
      <label className="block">
        <span className="field-label">{t("Name")}</span>
        <input className="field" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        {err && <span className="mt-1 block text-[12px] text-danger">{err}</span>}
      </label>
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-panel-2 p-1">
        {(
          [
            ["number", t("Number")],
            ["text", t("Text")],
            ["bool", t("Yes/No")],
            ["list", t("List")],
          ] as const
        ).map(([t, l]) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`rounded-md py-1.5 text-[13px] ${type === t ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-2.5">
        <input type="checkbox" className="mt-0.5 accent-[var(--accent)]" checked={global} onChange={(e) => setGlobal(e.target.checked)} />
        <span className="text-[13px] leading-snug">
          <span className="font-medium">Global</span>
          <span className="block text-[12px] text-muted">{t("Shared by all screens — for passing data between screens (cart, selected product, user)")}</span>
        </span>
      </label>
      <label className="block">
        <span className="field-label">{t("Initial value")}</span>
        <input className="field" value={initial} placeholder={hints[type]} onChange={(e) => setInitial(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </label>
    </Modal>
  );
}
