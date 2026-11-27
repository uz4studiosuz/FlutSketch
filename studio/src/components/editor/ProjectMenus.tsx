"use client";

import { useState } from "react";

import { createScreen, isValidPackageId, validateIdentifier, walkBlocks } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";
import ColorField from "./ColorField";

/** `compact` — telefon sarlavhasi uchun ixchamroq tugma. */
export function ScreenMenu({ compact = false }: { compact?: boolean } = {}) {
  const project = useEditor((s) => s.project)!;
  const screenId = useEditor((s) => s.screenId);
  const { openScreen, mutate } = useEditor.getState();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const current = project.screens.find((s) => s.id === screenId) ?? project.screens[0];

  const remove = (id: string) => {
    if (!confirm("Ekran va uning mantiqi o'chirilsinmi?")) return;
    mutate((p) => {
      p.screens = p.screens.filter((s) => s.id !== id);
      for (const s of p.screens)
        for (const stack of Object.values(s.events))
          for (const b of stack.flatMap((x) => [...walkBlocks(x)]))
            if (b.type === "navigate" && b.fields.screen === id) delete b.fields.screen;
    });
    openScreen(useEditor.getState().project!.screens[0].id);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-text hover:bg-panel-3 active:bg-panel-3 ${compact ? "text-[12px]" : "text-[13px]"}`}
      >
        <Icon name="smartphone" size={16} className="text-muted" />
        {current.name}
        <Icon name="expand_more" size={18} className="text-muted" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-9 z-40 w-64 overflow-hidden rounded-xl border border-line bg-panel p-1 shadow-pop">
            {project.screens.map((s, i) => (
              <div key={s.id} className="group flex items-center rounded-lg hover:bg-panel-3">
                <button
                  className="flex flex-1 items-center gap-2 px-3 py-2 text-left text-[13px]"
                  onClick={() => {
                    openScreen(s.id);
                    setOpen(false);
                  }}
                >
                  <Icon name={s.id === screenId ? "radio_button_checked" : "radio_button_unchecked"} size={16} className="text-accent" />
                  <span className="flex-1 truncate">
                    {s.name} <span className="text-muted">· {s.title}</span>
                  </span>
                </button>
                {i > 0 && (
                  <button
                    title="O'chirish"
                    className={`mr-2 text-muted hover:text-danger group-hover:block ${compact ? "block" : "hidden"}`}
                    onClick={() => remove(s.id)}
                  >
                    <Icon name="delete" size={16} />
                  </button>
                )}
              </div>
            ))}
            <button
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-line px-3 py-2 text-[13px] font-medium text-accent hover:bg-panel-3"
              onClick={() => {
                setOpen(false);
                setCreating(true);
              }}
            >
              <Icon name="add" size={16} /> Yangi ekran
            </button>
          </div>
        </>
      )}
      {creating && <NewScreenModal onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewScreenModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [name, setName] = useState("second");
  const [title, setTitle] = useState("Ikkinchi ekran");
  const [err, setErr] = useState<string | null>(null);
  const submit = () => {
    const n = name.trim();
    const e =
      validateIdentifier(n) ??
      (n !== n.toLowerCase() ? "Kichik harflar bilan yozing" : null) ??
      (project.screens.some((s) => s.name === n) ? "Bu nom band" : null);
    if (e) return setErr(e);
    const s = createScreen(n, title.trim());
    useEditor.getState().mutate((p) => void p.screens.push(s));
    useEditor.getState().openScreen(s.id);
    onClose();
  };
  return (
    <Modal
      title="Yangi ekran"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Bekor</Button>
          <Button variant="primary" onClick={submit}>Yaratish</Button>
        </>
      }
    >
      <label className="block">
        <span className="field-label">Kod nomi (masalan: profile)</span>
        <input className="field" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        {err && <span className="mt-1 block text-[12px] text-danger">{err}</span>}
      </label>
      <label className="block">
        <span className="field-label">Sarlavha</span>
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </label>
    </Modal>
  );
}

export function ProjectSettingsModal({ onClose }: { onClose: () => void }) {
  const p = useEditor((s) => s.project)!;
  const [name, setName] = useState(p.name);
  const [pkg, setPkg] = useState(p.packageId);
  const [color, setColor] = useState(p.primaryColor);
  const [dark, setDark] = useState(p.dark);
  const [err, setErr] = useState<string | null>(null);
  const save = () => {
    if (!isValidPackageId(pkg.trim())) return setErr("Masalan: uz.example.myapp (kichik harflar)");
    useEditor.getState().mutate((x) => {
      x.name = name.trim() || x.name;
      x.packageId = pkg.trim();
      x.primaryColor = color || "#3F51B5";
      x.dark = dark;
    });
    onClose();
  };
  return (
    <Modal
      title="Loyiha sozlamalari"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Bekor</Button>
          <Button variant="primary" onClick={save}>Saqlash</Button>
        </>
      }
    >
      <label className="block">
        <span className="field-label">Ilova nomi</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block">
        <span className="field-label">Paket (uz.kompaniya.ilova)</span>
        <input className="field" value={pkg} onChange={(e) => setPkg(e.target.value)} />
        {err && <span className="mt-1 block text-[12px] text-danger">{err}</span>}
      </label>
      <ColorField label="Asosiy rang" value={color} onChange={setColor} />
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Qorong&apos;i tema
      </label>
    </Modal>
  );
}
