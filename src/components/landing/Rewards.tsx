"use client";

import { big, move, Replay, Two, usePlay } from "./kit";

/*
 * Les cadeaux du trimestre : les badges de l'école se comptent, les trois premiers montent sur le podium et les cadeaux
 * tombent dessus. Annonce de l'utilisateur (2026-12-18) : chaque trimestre, les trois élèves de chaque école qui ont le plus de badges.
 */
const PODIUM = [
  { name: "Dieuson", badges: 14, place: 2, height: 120, gifts: ["📱", "👕"] },
  { name: "Clara", badges: 17, place: 1, height: 170, gifts: ["💻", "🧥"] },
  { name: "Rayane", badges: 12, place: 3, height: 90, gifts: ["📲", "📡"] },
];
const GIFTS: [string, string][] = [
  ["💻", "Ordinateurs"], ["📲", "Tablettes"], ["📱", "Téléphones"], ["👕", "T-shirts et pulls KyaCode"], ["📡", "Objets connectés à programmer"],
];

export function Rewards() {
  // 0 rien, 1 à 3 les badges se comptent, 4 le podium monte, 5 les cadeaux tombent
  const { box, step, done, replay } = usePlay([600, 500, 500, 500, 900, 900]);
  return (
    <section id="cadeaux" aria-labelledby="titre-cadeaux" className="mx-auto max-w-[1200px] scroll-mt-16 px-5 py-24 sm:py-28">
      <h2 id="titre-cadeaux" className={`${big} max-w-[19ch]`}>Chaque trimestre, les trois meilleurs de chaque école sont récompensés.</h2>
      <div className="mt-12 grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="grid gap-7">
          <Two a="Les badges comptent." b="Les trois élèves de l’école qui en gagnent le plus pendant le trimestre repartent avec un cadeau." className="text-[clamp(22px,2.3vw,30px)]" />
          <ul className="m-0 grid list-none gap-2.5 p-0">
            {GIFTS.map(([e, t]) => <li key={t} className="flex items-center gap-3 text-[18px]"><span aria-hidden="true" className="text-[26px]">{e}</span>{t}</li>)}
          </ul>
        </div>
        <div ref={box} className="min-w-0">
          <div className="relative overflow-hidden rounded-[22px] px-4 pt-6 sm:px-8" style={{ background: "var(--accent-soft)" }} role="img" aria-label="Classement des badges de l’école : Clara 17, Dieuson 14, Rayane 12. Les trois montent sur le podium et reçoivent leurs cadeaux.">
            <b className="font-display text-[21px]">Fin du trimestre, toute l’école</b>
            <div className="mt-6 flex items-end justify-center gap-2 sm:gap-4">
              {PODIUM.map((s) => (
                <div key={s.name} className="flex w-[31%] max-w-[170px] flex-col items-center">
                  <div className="flex h-10 gap-1 text-[28px] sm:text-[34px]" aria-hidden="true">
                    {s.gifts.map((g, i) => <span key={g} className={move} style={{ opacity: step >= 5 ? 1 : 0, transform: step >= 5 ? "none" : "translateY(-90px)", transitionDelay: `${(3 - s.place) * 120 + i * 90}ms` }}>{g}</span>)}
                  </div>
                  <b className="mt-2 font-display text-[clamp(18px,2vw,23px)]">{s.name}</b>
                  <span className="text-[15.5px] tabular-nums" style={{ color: "var(--ink-soft)" }}>🏅 {Math.round((s.badges * Math.min(step, 3)) / 3)} badges</span>
                  <div className={`${move} mt-2 flex w-full items-start justify-center rounded-t-[12px] pt-3 font-display text-[30px] font-semibold`} style={{ height: step >= 4 ? s.height : 14, background: s.place === 1 ? "var(--accent)" : "var(--paper)", color: s.place === 1 ? "var(--accent-ink)" : "var(--ink)" }}>{step >= 4 ? s.place : ""}</div>
                </div>
              ))}
            </div>
          </div>
          <Replay show={done} onClick={replay} />
        </div>
      </div>
    </section>
  );
}
