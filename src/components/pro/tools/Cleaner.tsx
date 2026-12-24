"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { clean, restore, type Cleaned } from "@/lib/pro/clean";
import { card, cardStyle, soft } from "../../parts/ui";
import { CopyButton, inputCls, inputStyle, ToolHead } from "./kit";

const EXAMPLE = "Bonjour,\nMme Albertine Mabiala (matricule 4471) demande une avance sur salaire. Son mari Exaucé est malade. Vous pouvez la joindre au 05 111 22 33 ou à a.mabiala@exemple.test. Son salaire est de 320 000 FCFA.\nMerci,\nDestin Moukoko";

/** Rien n'est gardé : ni sur l'appareil, ni sur le compte. Le texte vit le temps de la page. */
export function Cleaner() {
  const [text, setText] = useState("");
  const [extra, setExtra] = useState<string[]>([]);
  const [spared, setSpared] = useState<string[]>([]);
  const [more, setMore] = useState("");
  const [reread, setReread] = useState("");
  const [answer, setAnswer] = useState("");
  const slow = useDeferredValue(text);
  const out = useMemo(() => clean(slow, extra, spared), [slow, extra, spared]);
  const ready = reread === out.text; // une seule lettre change : il faut relire

  const hide = (word: string) => {
    const w = word.trim();
    if (!w) return;
    setSpared((l) => l.filter((x) => x.toLowerCase() !== w.toLowerCase()));
    setExtra((l) => (l.some((x) => x.toLowerCase() === w.toLowerCase()) ? l : [...l, w]));
    setMore("");
  };
  const leave = (word: string) => {
    setExtra((l) => l.filter((x) => x.toLowerCase() !== word.toLowerCase()));
    setSpared((l) => [...l.filter((x) => x !== word), word]);
  };
  const restart = (next: string) => {
    setText(next);
    setExtra([]);
    setSpared([]);
    setAnswer("");
    setReread("");
  };

  return (
    <>
      <ToolHead title="Nettoyeur de données">
        Masquez les noms, téléphones et numéros avant d’envoyer un texte à une intelligence artificielle. Tout se passe sur votre appareil : rien n’est envoyé, rien n’est gardé.
      </ToolHead>

      <label className="mt-7 block text-[16px] font-semibold" htmlFor="brut">Votre texte</label>
      <textarea id="brut" value={text} maxLength={20_000} rows={8} spellCheck={false} onChange={(e) => setText(e.target.value)} placeholder="Collez ici un mail, une note, une demande…" className={`${inputCls} mt-2 resize-y`} style={inputStyle} />
      <div className="mt-2 flex flex-wrap gap-2">
        {!text && <button type="button" className="btn-ghost btn-sm" onClick={() => restart(EXAMPLE)}>Essayer avec un exemple</button>}
        {text && <button type="button" className="btn-ghost btn-sm" onClick={() => restart("")}>Tout effacer</button>}
      </div>

      {text.trim() && (
        <>
          <section className="mt-9">
            <h2 className="m-0 text-[22px]">{out.found.length ? `${out.found.length} donnée${out.found.length > 1 ? "s" : ""} masquée${out.found.length > 1 ? "s" : ""}` : "Aucune donnée reconnue"}</h2>
            {out.found.length > 0 && (
              <ul className="m-0 mt-3 list-none border-t p-0" style={{ borderColor: "var(--line-strong)" }}>
                {out.found.map((f) => (
                  <li key={f.value} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-2 text-[15.5px]" style={{ borderColor: "var(--line)" }}>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{f.value}{f.count > 1 && <span style={soft}> ({f.count} fois)</span>}</span>
                    <b style={{ color: "var(--accent)" }}>{f.tag}</b>
                    <button type="button" className="min-h-9 text-[14.5px] underline underline-offset-2" style={soft} onClick={() => leave(f.value)} aria-label={`Ne pas masquer ${f.value}`}>Ne pas masquer</button>
                  </li>
                ))}
              </ul>
            )}
            {spared.length > 0 && (
              <p className="m-0 mt-3 text-[15px]" style={soft}>
                Laissés visibles : {spared.map((w) => <button key={w} type="button" className="mr-2 min-h-9 underline underline-offset-2" onClick={() => setSpared((l) => l.filter((x) => x !== w))} aria-label={`Masquer de nouveau ${w}`}>{w}</button>)}
              </p>
            )}
            {out.doubts.length > 0 && (
              <div className="mt-5">
                <p className="m-0 text-[15.5px]"><b>À vérifier.</b> Ces mots sont peut-être des noms. Touchez ceux qu’il faut masquer.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {out.doubts.map((w) => <button key={w} type="button" className="btn-ghost btn-sm" onClick={() => hide(w)} aria-label={`Masquer ${w}`}>{w}</button>)}
                </div>
              </div>
            )}
            <form className="mt-5 flex max-w-[460px] flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); hide(more); }}>
              <label className="min-w-0 flex-1 text-[15px] font-semibold">
                Masquer un autre mot
                <input value={more} maxLength={80} onChange={(e) => setMore(e.target.value)} placeholder="Un prénom, une entreprise…" className={`${inputCls} mt-1 font-normal`} style={inputStyle} />
              </label>
              <button className="btn-ghost" disabled={!more.trim()}>Masquer</button>
            </form>
          </section>

          <section className={`${card} mt-9 p-5 sm:p-6`} style={cardStyle}>
            <h2 className="m-0 text-[22px]">Le texte nettoyé</h2>
            <p className="m-0 mt-3 whitespace-pre-wrap text-[16px] leading-relaxed [overflow-wrap:anywhere]" data-testid="nettoye"><Tagged out={out} /></p>
            <label className="mt-5 flex min-h-11 items-start gap-3 text-[15.5px] leading-snug">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={ready} onChange={(e) => setReread(e.target.checked ? out.text : "")} />
              <span>J’ai relu ce texte : il ne contient plus rien de privé. L’outil peut oublier un nom ou un détail qui permet de reconnaître quelqu’un.</span>
            </label>
            <div className="mt-3"><CopyButton text={out.text} label="Copier le texte nettoyé" disabled={!ready} /></div>
          </section>

          {out.found.length > 0 && (
            <section className="mt-9">
              <h2 className="m-0 text-[22px]">Remettre les vraies données</h2>
              <p className="m-0 mt-1 max-w-[64ch] text-[16px] leading-relaxed" style={soft}>Collez la réponse reçue : les étiquettes comme {out.found[0].tag} redeviennent les vraies données, ici, sur votre appareil.</p>
              <textarea aria-label="La réponse de l’intelligence artificielle" value={answer} maxLength={40_000} rows={5} spellCheck={false} onChange={(e) => setAnswer(e.target.value)} placeholder="Collez la réponse ici…" className={`${inputCls} mt-3 resize-y`} style={inputStyle} />
              {answer.trim() && (
                <div className={`${card} mt-3 p-5`} style={cardStyle}>
                  <p className="m-0 mb-4 whitespace-pre-wrap text-[16px] leading-relaxed [overflow-wrap:anywhere]" data-testid="remis">{restore(answer, out.found)}</p>
                  <CopyButton text={restore(answer, out.found)} label="Copier la réponse complète" />
                </div>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}

/** Les étiquettes en évidence, pour relire d'un coup d'œil. */
function Tagged({ out }: { out: Cleaned }) {
  const tags = new Set(out.found.map((f) => f.tag));
  return <>{out.text.split(/(\[[^\[\]\n]{1,20}\])/).map((t, i) => (tags.has(t) ? <mark key={i} className="whitespace-nowrap rounded-[6px] px-1 font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{t}</mark> : t))}</>;
}
