"use client";

import { useState } from "react";

import { t } from "@/lib/i18n";
import { newId, type ProjectTask } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon, IconButton } from "../ui";

const COLUMNS: { key: ProjectTask["status"]; title: string; icon: string; tone: string }[] = [
  { key: "todo", title: "To do", icon: "radio_button_unchecked", tone: "text-muted" },
  { key: "doing", title: "In progress", icon: "progress_activity", tone: "text-amber-500" },
  { key: "done", title: "Done", icon: "check_circle", tone: "text-ok" },
];

/** Kanban board for planning the app — tasks can point at a screen. */
export default function TasksBoard() {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const tasks = project.tasks ?? [];
  const [draft, setDraft] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const update = (fn: (list: ProjectTask[]) => void) => mutate((p) => fn((p.tasks ??= [])));
  const add = (status: ProjectTask["status"] = "todo") => {
    const title = draft.trim();
    if (!title) return;
    update((l) => void l.push({ id: newId(), title, status }));
    setDraft("");
  };
  const done = tasks.filter((x) => x.status === "done").length;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line bg-panel px-5 py-3">
        <span className="text-[15px] font-semibold">{t("Tasks")}</span>
        <span className="text-[12px] text-muted">{t("{a} of {b} done", { a: done, b: tasks.length })}</span>
        <div className="h-1.5 w-40 overflow-hidden rounded-full bg-panel-3">
          <div className="h-full bg-ok transition-all" style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
        </div>
        <div className="flex-1" />
        <input
          className="field !w-80"
          placeholder={t("New task — press Enter")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto p-5 md:grid-cols-3">
        {COLUMNS.map((col) => (
          <div
            key={col.key}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(col.key);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={() => {
              if (drag) update((l) => void (l.find((x) => x.id === drag)!.status = col.key));
              setDrag(null);
              setOver(null);
            }}
            className={`flex min-h-[200px] flex-col rounded-2xl border p-3 transition ${over === col.key ? "border-accent bg-accent-soft" : "border-line bg-panel"}`}
          >
            <div className="mb-3 flex items-center gap-2 px-1 text-[13px] font-semibold">
              <Icon name={col.icon} size={17} className={col.tone} />
              {t(col.title)}
              <span className="rounded-full bg-panel-3 px-2 text-[11px] text-muted">{tasks.filter((x) => x.status === col.key).length}</span>
            </div>
            <div className="space-y-2">
              {tasks
                .filter((x) => x.status === col.key)
                .map((task) => (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => setDrag(task.id)}
                    onDragEnd={() => setDrag(null)}
                    className={`group cursor-grab rounded-xl border border-line bg-bg p-3 shadow-card ${drag === task.id ? "opacity-40" : ""}`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => update((l) => void (l.find((x) => x.id === task.id)!.status = task.status === "done" ? "todo" : "done"))}
                        className={task.status === "done" ? "text-ok" : "text-faint hover:text-text"}
                      >
                        <Icon name={task.status === "done" ? "check_circle" : "radio_button_unchecked"} size={18} fill={task.status === "done"} />
                      </button>
                      <input
                        className={`min-w-0 flex-1 bg-transparent text-[13.5px] outline-none ${task.status === "done" ? "text-muted line-through" : ""}`}
                        value={task.title}
                        onChange={(e) => update((l) => void (l.find((x) => x.id === task.id)!.title = e.target.value))}
                      />
                      <IconButton icon="close" title={t("Delete")} onClick={() => update((l) => l.splice(l.findIndex((x) => x.id === task.id), 1))} size={22} />
                    </div>
                    <select
                      className="mt-2 w-full rounded-md bg-panel-2 px-1.5 py-1 text-[11.5px] text-muted outline-none"
                      value={task.screen ?? ""}
                      onChange={(e) => update((l) => void (l.find((x) => x.id === task.id)!.screen = e.target.value || undefined))}
                    >
                      <option value="">{t("No screen")}</option>
                      {project.screens.map((s) => (
                        <option key={s.id} value={s.id}>
                          📱 {s.name}
                        </option>
                      ))}
                    </select>
                    {task.screen && (
                      <button
                        onClick={() => {
                          const st = useEditor.getState();
                          st.openScreen(task.screen!);
                          st.setTab("design");
                        }}
                        className="mt-1.5 text-[11.5px] font-medium text-accent hover:underline"
                      >
                        {t("Open screen")} →
                      </button>
                    )}
                  </div>
                ))}
            </div>
            {col.key === "todo" && tasks.length === 0 && <p className="px-1 text-[12.5px] text-muted">{t("Plan your app: add a task above and drag it between columns.")}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
