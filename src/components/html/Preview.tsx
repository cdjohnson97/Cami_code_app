"use client";

import { useEffect, useRef, useState } from "react";
import { DESKTOP, PHONE } from "@/lib/html/page";
import { previewDoc } from "@/lib/html/preview";
import { soft } from "../parts/ui";

export type Screen = "phone" | "desktop";
const SIZE: Record<Screen, [width: number, height: number]> = { phone: [PHONE, 600], desktop: [DESKTOP, 620] };
const NAMES: Record<Screen, string> = { phone: "Téléphone", desktop: "Ordinateur" };

/** La page de l'élève, affichée par le vrai navigateur à la taille d'un téléphone ou d'un ordinateur, puis réduite pour tenir dans la place.
 *  `sandbox=""` : ni script, ni formulaire envoyé, ni accès à KyaCode. */
export function Preview({ code, screen, onScreen }: { code: string; screen: Screen; onScreen: (s: Screen) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [doc, setDoc] = useState(() => previewDoc(code));

  useEffect(() => {
    const t = window.setTimeout(() => setDoc(previewDoc(code)), 300);
    return () => window.clearTimeout(t);
  }, [code]);
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [w, h] = SIZE[screen];
  const scale = room ? Math.min(1, room / w) : 0;
  return (
    <section aria-label="Aperçu" className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-[15px]">Ta page</h2>
        <div className="flex gap-1" role="group" aria-label="Taille de l’écran">
          {(["phone", "desktop"] as const).map((s) => (
            <button key={s} onClick={() => onScreen(s)} aria-pressed={s === screen} className="min-h-9 rounded-full px-3 text-[13px] font-semibold" style={s === screen ? { background: "var(--accent-soft)", color: "var(--accent)" } : soft}>
              {NAMES[s]}
            </button>
          ))}
        </div>
      </div>
      <div ref={box} style={{ height: h * (scale || 0.8) }}>
        <div className="mx-auto overflow-hidden rounded-[14px]" style={{ width: w * scale, height: h * scale, boxShadow: "0 0 0 1px var(--line-strong)", background: "#fff" }}>
          <iframe title="Aperçu de ta page" sandbox="" srcDoc={doc} className="block origin-top-left border-0" style={{ width: w, height: h, transform: `scale(${scale})`, colorScheme: "light" }} />
        </div>
      </div>
    </section>
  );
}
