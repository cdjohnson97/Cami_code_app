"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { copyToClipboard } from "@/lib/clipboard";
import { AppLink } from "../../AppLink";
import { soft } from "../../parts/ui";

export const inputCls = "block w-full rounded-[12px] border px-3.5 py-2.5 text-[16px] leading-relaxed";
export const inputStyle = { background: "var(--paper)", borderColor: "var(--line-strong)", color: "var(--ink)", fontFamily: "inherit" } as const;

export function ToolHead({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <AppLink to="pro" className="text-[15px] no-underline" style={{ color: "var(--accent)" }}>← Ma formation</AppLink>
      <h1 className="m-0 pt-3 text-[clamp(28px,5vw,40px)] leading-tight">{title}</h1>
      <p className="m-0 mt-2 max-w-[64ch] text-[17px] leading-relaxed" style={soft}>{children}</p>
    </>
  );
}

/** `crypto.randomUUID` manque hors https : un identifiant local suffit ici. */
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Copie, et le dit deux secondes. */
export function CopyButton({ text, label, disabled }: { text: string; label: string; disabled?: boolean }) {
  const [state, setState] = useState<"" | "ok" | "ko">("");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await copyToClipboard(text);
    setState(ok ? "ok" : "ko");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState(""), 2400);
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button type="button" className="btn-primary" disabled={disabled || !text} onClick={() => void copy()}>{label}</button>
      <span role="status" className="text-[14.5px]" style={{ color: state === "ko" ? "var(--error)" : "var(--success)" }}>
        {state === "ok" ? "C’est copié." : state === "ko" ? "La copie n’a pas marché : sélectionnez le texte." : ""}
      </span>
    </span>
  );
}
