"use client";

import { useEffect, useRef, useState } from "react";

const TYPE_MS = 24;

/** Types `text` out; calls onDone once it is all shown (straight away when `instant`). */
export function Typewriter({ text, instant, onDone }: { text: string; instant: boolean; onDone: () => void }) {
  const chars = Array.from(text); // code points, so an emoji is never cut in half
  const [n, setN] = useState(0);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  const finished = instant || n >= chars.length;
  useEffect(() => {
    if (finished) {
      const id = window.setTimeout(() => doneRef.current(), 0);
      return () => window.clearTimeout(id);
    }
    const id = window.setInterval(() => setN((k) => k + 1), TYPE_MS);
    return () => window.clearInterval(id);
  }, [finished]);
  return (
    <>
      {finished ? text : chars.slice(0, n).join("")}
      {!finished && <span className="inline-block w-[2px] h-[1em] align-[-0.12em] ml-0.5 animate-pulse" style={{ background: "currentColor" }} />}
    </>
  );
}
