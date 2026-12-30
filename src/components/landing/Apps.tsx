"use client";

/* eslint-disable @next/next/no-img-element */
import { ANDROID_APK, WINDOWS_APP } from "@/lib/androidApk";
import { estAppli } from "@/lib/plateforme";
import { big, MishkaLive, move, Two, usePlay } from "./kit";

/** Le même parcours sur le téléphone et sur l'ordinateur. De vraies captures de l'appli (public/vitrine/app-*.webp). */
export function Apps() {
  const { box, step } = usePlay([500, 1300, 900]);
  const line = "text-[clamp(20px,2vw,26px)]";
  return (
    <section id="applis" aria-labelledby="titre-applis" className="scroll-mt-16 overflow-x-clip" style={{ background: "var(--paper)" }}>
      <div className="mx-auto max-w-[1200px] px-5 py-24 sm:py-28">
        <h2 id="titre-applis" className={`${big} max-w-[19ch]`}>Une application dans la poche. Un logiciel sur le bureau.</h2>
        <div ref={box} className="relative mx-auto mt-12 max-w-[1040px] pb-10" role="img" aria-label="Un exercice commencé sur le téléphone est repris sur l’ordinateur. Mishka montre le passage.">
          <div className={`${move} ml-[16%] overflow-hidden rounded-[12px] sm:mr-[15%] sm:rounded-[18px]`} style={{ background: "#10233A", boxShadow: "0 0 0 1px var(--line-strong), var(--shadow-lg)", opacity: step >= 3 ? 1 : 0.3, transform: step >= 3 ? "none" : "translateY(14px)" }}>
            <div className="flex h-6 items-center gap-3 px-3 text-[12px] sm:h-9 sm:px-4 sm:text-[14px]" style={{ color: "#C3D2E2" }}><span className="mr-auto font-semibold">KyaCode</span><span>–</span><span>□</span><span>×</span></div>
            <img src="/vitrine/app-pc.webp" alt="" width={1280} height={800} loading="lazy" className="block h-auto w-full" />
          </div>
          {/* la progression passe du téléphone à l'ordinateur */}
          <span className="absolute left-[12%] top-[40%] z-20 h-5 w-5 rounded-full transition-all duration-[900ms] ease-in-out motion-reduce:hidden" style={{ background: "#FFC36B", boxShadow: "0 0 0 8px rgba(255,195,107,0.35)", opacity: step === 2 ? 1 : 0, transform: step >= 2 ? "translateX(min(34vw, 360px))" : "none" }} />
          <div className={`${move} absolute -bottom-2 left-0 z-10 w-[31%] max-w-[238px] overflow-hidden rounded-[16px] border-[4px] sm:rounded-[34px] sm:border-[9px]`} style={{ borderColor: "#10233A", background: "#10233A", boxShadow: "var(--shadow-lg)", opacity: step >= 1 ? 1 : 0, transform: step >= 1 ? "none" : "translateY(70px)" }}>
            <img src="/vitrine/app-tel.webp" alt="" width={390} height={800} loading="lazy" className="block h-auto w-full" />
          </div>
          <div className="absolute -bottom-2 right-0 z-10 hidden sm:block"><MishkaLive mood={step >= 3 ? "clap" : "wave"} size={340} facing={-1} /></div>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-3">
          <div>
            <Two a="Sur téléphone." b="KyaCode s’installe comme une application, avec ses touches pour écrire du code." className={line} />
            {!estAppli() && <a href={ANDROID_APK.url} download className="btn-ghost btn-sm mt-4 inline-block no-underline">Télécharger pour Android ({ANDROID_APK.size} Mo)</a>}
          </div>
          <div>
            <Two a="Sur ordinateur." b="Un logiciel Windows, qui vous rappelle de revenir coder." className={line} />
            {!estAppli() && <a href={WINDOWS_APP.url} className="btn-ghost btn-sm mt-4 inline-block no-underline">Télécharger pour Windows ({WINDOWS_APP.size} Mo)</a>}
          </div>
          <Two a="Même sans internet." b="Les leçons s’ouvrent hors connexion. La progression suit le compte." className={line} />
        </div>
      </div>
    </section>
  );
}
