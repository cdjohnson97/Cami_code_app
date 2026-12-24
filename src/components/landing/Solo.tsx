"use client";

import { big, MishkaLive, move, Replay, Two, usePlay } from "./kit";

const WEEKS = 12;
/** L'élève indépendant : pas d'école, pas de classe, un parcours entier et un certificat à son nom. */
export function Solo() {
  const { box, step, done, replay } = usePlay([700, ...Array<number>(WEEKS - 1).fill(190), 700]);
  return (
    <section id="seul" aria-labelledby="titre-seul" className="scroll-mt-16" style={{ background: "var(--paper)" }}>
      <div className="mx-auto max-w-[1200px] px-5 py-24 sm:py-28">
        <h2 id="titre-seul" className={`${big} max-w-[20ch]`}>Pas d’école&nbsp;? Pas de classe&nbsp;? Le parcours est à vous.</h2>
        <div className="mt-12 grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div className="grid gap-7">
            <Two a="Avancez seul, jamais perdu." b="Kya explique, la correction est immédiate, et le parcours reprend où vous l’avez laissé." className="text-[clamp(22px,2.3vw,30px)]" />
            <Two a="Repartez avec une preuve." b="Au bout des douze parties, un certificat à votre nom." className="text-[clamp(22px,2.3vw,30px)]" />
          </div>
          <div ref={box} className="min-w-0">
            <div className="relative overflow-hidden rounded-[22px] p-5 sm:p-7" style={{ background: "var(--accent-soft)" }} role="img" aria-label="Clara avance seule, étape après étape, puis reçoit son certificat. Mishka fête sa réussite.">
              <div className="flex items-baseline justify-between gap-3"><b className="font-display text-[21px]">Le parcours de Clara</b><span className="text-[15.5px]" style={{ color: "var(--ink-soft)" }}>{done ? "Terminé" : "À son rythme"}</span></div>
              <div className="mt-4 flex gap-1.5">{Array.from({ length: WEEKS }, (_, i) => <span key={i} className="h-3 flex-1 rounded-full transition-colors duration-300" style={{ background: i < step ? "var(--success)" : "var(--paper)" }} />)}</div>
              <div className="mt-5 flex min-h-[290px] items-end gap-1 sm:gap-6">
                <div className={`${move} mb-6 min-w-0 flex-1 rounded-[14px] border-[3px] border-double px-2 py-6 text-center sm:px-6 sm:py-8`} style={{ background: "var(--paper)", borderColor: "var(--accent)", opacity: done ? 1 : 0, transform: done ? "rotate(-2deg)" : "translateY(50px) rotate(3deg) scale(.86)" }}>
                  <span className="text-[15px]" style={{ color: "var(--ink-soft)" }}>Certificat de réussite</span>
                  <b className="block font-display text-[clamp(34px,4.6vw,54px)] leading-tight">Clara</b>
                  <span className="block text-[15px] leading-snug" style={{ color: "var(--ink-soft)" }}>a terminé avec succès le parcours KyaCode</span>
                </div>
                <div className="-mb-5 shrink-0 max-sm:-mr-6 sm:-mb-7"><MishkaLive mood={done ? "cheer" : step > 0 ? "look" : "idle"} size={270} /></div>
              </div>
            </div>
            <Replay show={done} onClick={replay} />
          </div>
        </div>
      </div>
    </section>
  );
}
