"use client";

import { useState } from "react";

import { validateIdentifier } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import { usedNames } from "@/lib/tree";

import { Button, Modal } from "../ui";

/** Yangi ekran o'zgaruvchisi (son, matn, ha/yo'q, ro'yxat). */
export default function AddVarModal({ onClose }: { onClose: () => void }) {
  const screen = useScreen();
  const [name, setName] = useState("");
  const [type, setType] = useState("number");
  const [initial, setInitial] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [global, setGlobal] = useState(false);
  const project = useEditor((s) => s.project);
  const hints: Record<string, string> = { number: "0", text: "Salom", bool: "true yoki false", list: "olma, nok, 3" };
  const submit = () => {
    const n = name.trim();
    const taken = global ? (project?.screens ?? []).some((s) => usedNames(s, project).has(n)) : usedNames(screen, project).has(n);
    const e = validateIdentifier(n) ?? (taken ? "Bu nom band" : null);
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
      title="Yangi o'zgaruvchi"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Bekor</Button>
          <Button variant="primary" onClick={submit}>Qo&apos;shish</Button>
        </>
      }
    >
      <label className="block">
        <span className="field-label">Nomi</span>
        <input className="field" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        {err && <span className="mt-1 block text-[12px] text-danger">{err}</span>}
      </label>
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-panel-2 p-1">
        {(
          [
            ["number", "Son"],
            ["text", "Matn"],
            ["bool", "Ha/Yo'q"],
            ["list", "Ro'yxat"],
          ] as const
        ).map(([t, l]) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`rounded-md py-1.5 text-[13px] ${type === t ? "bg-accent text-white" : "text-muted hover:text-text"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-2.5">
        <input type="checkbox" className="mt-0.5 accent-[var(--accent)]" checked={global} onChange={(e) => setGlobal(e.target.checked)} />
        <span className="text-[13px] leading-snug">
          <span className="font-medium">Global</span>
          <span className="block text-[12px] text-muted">Barcha ekranlarda bir xil — ekranlar orasida ma&apos;lumot uzatish uchun (savat, tanlangan mahsulot, foydalanuvchi)</span>
        </span>
      </label>
      <label className="block">
        <span className="field-label">Boshlang&apos;ich qiymat</span>
        <input className="field" value={initial} placeholder={hints[type]} onChange={(e) => setInitial(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </label>
    </Modal>
  );
}
