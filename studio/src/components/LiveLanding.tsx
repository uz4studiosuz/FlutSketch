"use client";

import { useEffect, useState } from "react";

import RunApp from "./RunApp";
import { Icon } from "./ui";

import { t } from "@/lib/i18n";
import { PLAYER_APK_URL, playerIntent } from "@/lib/live";

/** The page behind the studio's live QR: open in the Player app, or run in the browser. */
export default function LiveLanding({ id }: { id: string }) {
  const [web, setWeb] = useState(false);
  const [android, setAndroid] = useState(false);
  const [host, setHost] = useState("");

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- read on the client */
    setHost(window.location.origin);
    setAndroid(/android/i.test(navigator.userAgent));
    if (new URLSearchParams(window.location.search).get("web") === "1") setWeb(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  if (web) return <RunApp liveId={id} />;
  return (
    <div className="grid min-h-dvh place-items-center bg-bg p-5">
      <div className="w-full max-w-[380px] space-y-4 rounded-3xl border border-line bg-panel p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white">
            <Icon name="play_arrow" size={30} />
          </span>
          <div>
            <h1 className="text-[18px] font-bold">{t("Live test")}</h1>
            <p className="font-mono text-[15px] tracking-[0.25em] text-muted">{id}</p>
          </div>
        </div>
        <p className="text-[13px] leading-relaxed text-muted">
          {t("Every change in the studio appears here within a second. The Player app runs it natively — like the real APK.")}
        </p>
        {android && host && (
          <a href={playerIntent(host, id)} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-fg">
            <Icon name="bolt" size={20} /> {t("Open in FlutSketch Player")}
          </a>
        )}
        <button type="button" onClick={() => setWeb(true)} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line-strong text-[14px] font-medium">
          <Icon name="language" size={19} /> {t("Run in the browser")}
        </button>
        <a href={PLAYER_APK_URL} className="flex items-center justify-center gap-1.5 pt-1 text-[13px] font-medium text-accent">
          <Icon name="download" size={17} /> {t("Download FlutSketch Player (Android)")}
        </a>
      </div>
    </div>
  );
}
