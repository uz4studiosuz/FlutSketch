"use client";

// Project rules for the agent (markdown, like AGENTS.md) and custom "/" commands.
import { useState } from "react";

import { BUILTIN_RECIPES } from "@/lib/agent/recipes";
import { t } from "@/lib/i18n";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton, Modal } from "../ui";

export default function AgentRulesModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const [rules, setRules] = useState(project.agentRules ?? "");
  const [cmd, setCmd] = useState("");
  const [title, setTitle] = useState("");
  const [md, setMd] = useState("");
  const custom = project.agentRecipes ?? [];

  return (
    <Modal
      title={t("Agent rules & commands")}
      onClose={onClose}
      width={640}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("Close")}
          </Button>
          <Button
            variant="primary"
            icon="check"
            onClick={() => {
              mutate((p) => void (p.agentRules = rules.trim() || undefined));
              onClose();
            }}
          >
            {t("Save")}
          </Button>
        </>
      }
    >
      <div className="max-h-[64vh] space-y-5 overflow-auto pr-1">
        <section>
          <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Project rules (markdown)")}</h3>
          <p className="mb-2 text-[12px] text-muted">{t("The agent follows these in every message — style, naming, language, what never to change.")}</p>
          <textarea
            className="field min-h-[150px] resize-y py-2 font-mono text-[12.5px]"
            placeholder={"# Uslub\n- Asosiy rang #16A34A, burchaklar 16\n- Matnlar o'zbek tilida\n# Mantiq\n- Ma'lumotlar doim saqlansin (save_data)"}
            value={rules}
            onChange={(e) => setRules(e.target.value)}
          />
        </section>

        <section>
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Your commands")}</h3>
          <div className="space-y-1.5">
            {custom.map((r) => (
              <div key={r.cmd} className="flex items-start gap-2 rounded-xl border border-line p-2.5">
                <code className="rounded bg-panel-3 px-1.5 text-[12px]">/{r.cmd}</code>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium">{r.title}</div>
                  <div className="line-clamp-2 text-[11.5px] text-muted">{r.md}</div>
                </div>
                <IconButton
                  icon="delete"
                  title={t("Delete")}
                  size={28}
                  onClick={() => mutate((p) => void (p.agentRecipes = (p.agentRecipes ?? []).filter((x) => x.cmd !== r.cmd)))}
                />
              </div>
            ))}
          </div>
          <form
            className="mt-2 space-y-2 rounded-xl border border-dashed border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              const c = cmd.trim().replace(/^\//, "").replace(/[^a-z0-9_-]/gi, "").toLowerCase();
              if (!c || !md.trim()) return;
              mutate((p) => void (p.agentRecipes = [...(p.agentRecipes ?? []).filter((x) => x.cmd !== c), { cmd: c, title: title.trim() || c, md: md.trim() }]));
              setCmd("");
              setTitle("");
              setMd("");
            }}
          >
            <div className="flex gap-2">
              <input className="field !h-8 !w-36 font-mono" placeholder="/buyruq" value={cmd} onChange={(e) => setCmd(e.target.value)} />
              <input className="field !h-8 flex-1" placeholder={t("Title")} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <textarea
              className="field min-h-[80px] resize-y py-2 font-mono text-[12px]"
              placeholder={t("Markdown instructions. {arg} = text typed after the command.")}
              value={md}
              onChange={(e) => setMd(e.target.value)}
            />
            <Button icon="add">{t("Add command")}</Button>
          </form>
        </section>

        <section>
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Built-in commands")}</h3>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {BUILTIN_RECIPES.map((r) => (
              <div key={r.cmd} className="flex items-center gap-2 rounded-lg bg-panel-2 px-2.5 py-1.5 text-[12.5px]">
                <Icon name="bolt" size={14} className="text-accent" />
                <code className="text-[12px]">/{r.cmd}</code>
                <span className="truncate text-muted">{r.title}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Modal>
  );
}
