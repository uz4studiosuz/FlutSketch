"use client";

// Blockly ning brauzer `prompt` / `confirm` / `alert` oynalari o'rniga ilova
// uslubidagi dialoglar (telefonda maydon qiymatini o'zgartirish shu yerda).
import * as Blockly from "blockly/core";
import { useEffect, useRef, useState } from "react";

import { Button } from "../ui";

import { t } from "@/lib/i18n";
type Req =
  | { kind: "prompt"; message: string; value: string; done: (v: string | null) => void }
  | { kind: "confirm"; message: string; done: (v: boolean) => void }
  | { kind: "alert"; message: string; done: () => void };

let show: ((r: Req) => void) | null = null;
let installed = false;

function install() {
  if (installed) return;
  installed = true;
  Blockly.dialog.setPrompt((message, value, done) =>
    show ? show({ kind: "prompt", message, value, done }) : done(window.prompt(message, value)),
  );
  Blockly.dialog.setConfirm((message, done) => (show ? show({ kind: "confirm", message, done }) : done(window.confirm(message))));
  Blockly.dialog.setAlert((message, done) => {
    if (show) show({ kind: "alert", message, done: () => done?.() });
    else {
      window.alert(message);
      done?.();
    }
  });
}

/** LogicEditor ichida bir marta joylanadi. */
export default function BlocklyDialogs() {
  const [req, setReq] = useState<Req | null>(null);
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    install();
    show = (r) => {
      setReq(r);
      if (r.kind === "prompt") setValue(r.value);
    };
    return () => {
      show = null;
    };
  }, []);

  useEffect(() => {
    if (req?.kind !== "prompt") return;
    const t = setTimeout(() => {
      input.current?.focus();
      input.current?.select();
    }, 50);
    return () => clearTimeout(t);
  }, [req]);

  if (!req) return null;
  const close = (ok: boolean) => {
    setReq(null);
    if (req.kind === "prompt") req.done(ok ? value : null);
    else if (req.kind === "confirm") req.done(ok);
    else req.done();
  };
  const numeric = req.kind === "prompt" && /^-?\d+(\.\d+)?$/.test(req.value);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#17171c]/30 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={() => close(false)}
    >
      <form
        className="w-full max-w-[420px] rounded-t-[22px] border border-line bg-panel p-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-pop sm:rounded-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          close(true);
        }}
      >
        <div className="mb-3 text-[14px] font-semibold">
          {req.message.replace(/:\s*$/, "") || t("Edit value")}
        </div>
        {req.kind === "prompt" && (
          <input
            ref={input}
            className="field !h-11 !text-[16px]"
            inputMode={numeric ? "decimal" : "text"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && close(false)}
          />
        )}
        <div className="mt-4 flex justify-end gap-2">
          {req.kind !== "alert" && (
            <Button type="button" variant="ghost" onClick={() => close(false)} className="!h-10">
              {t("Cancel")}
            </Button>
          )}
          <Button type="submit" variant="primary" className="!h-10 !px-5">
            {req.kind === "confirm" ? t("Yes") : "OK"}
          </Button>
        </div>
      </form>
    </div>
  );
}
