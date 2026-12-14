"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { signIn, getCsrfToken } from "next-auth/react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { swal } from "@/lib/swal";
import { NeuralNet } from "@/components/NeuralNet";
import { CitySketch, SKETCHES, randomSketch, type SketchId } from "@/components/sketch/CitySketch";
import { useStandaloneApp } from "@/lib/standalone";
import { useResolvedTheme } from "@/lib/theme";
import { useAppStore } from "@/store/useAppStore";
import { LoginKya } from "./LoginKya";
import { useLoginIntro } from "./useLoginIntro";
import {
  LOGIN_ERROR_MESSAGES,
  PASSWORD_MIN,
  isValidEmail,
  normalizeEmail,
  passwordProblem,
} from "@/lib/credentials";
import { safeCallbackUrl } from "@/lib/classJoin";

/** Sans destination demandée, /accueil envoie chacun·e chez soi (prof, admin ou élève). */
const afterLogin = (callbackUrl: string) => (callbackUrl === "/" ? "/accueil" : callbackUrl);

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  OAuthCallback: "La connexion avec Google a échoué.",
  OAuthSignin: "La connexion avec Google a échoué.",
  OAuthCallbackError: "La connexion avec Google a échoué.",
  OAuthAccountNotLinked:
    "Cet email est déjà utilisé par un compte créé avec un mot de passe. Connectez-vous avec votre email et votre mot de passe.",
  AccessDenied: "Connexion refusée.",
};

/** Message à afficher pour une erreur Auth.js (`error`) et son éventuel `code` (provider email). */
function loginErrorMessage(error: string, code: string | null): string {
  if (error === "CredentialsSignin") return LOGIN_ERROR_MESSAGES[code ?? ""] ?? LOGIN_ERROR_MESSAGES.credentials;
  return AUTH_ERROR_MESSAGES[error] ?? "La connexion a échoué. Réessayez.";
}

/** Wide screen (Kya bigger, next to the form). False on the first render, then measured. */
function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(min-width: 768px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 768px)").matches,
    () => false,
  );
}

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [redirecting, setRedirecting] = useState(false);
  // Kya closes her eyes while the password is being typed
  const [peeking, setPeeking] = useState(false);
  const reduced = !!useReducedMotion();
  const wide = useWide();
  // Kya's entrance: the card starts on her side, she pushes it to its place, then introduces herself
  const kyaColumn = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const intro = useLoginIntro({ reduced, column: kyaColumn, card: cardRef, kyaSize: 200 });
  // the saved theme (and Kya's look) — /login is outside the course app
  const ready = useStandaloneApp();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const dark = useResolvedTheme(theme) === "dark";
  // Où revenir après la connexion (`/login?callbackUrl=/rejoindre?code=…` depuis un QR code de
  // classe). Seulement un chemin interne : voir safeCallbackUrl.
  const [callbackUrl, setCallbackUrl] = useState("/");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const target = safeCallbackUrl(params.get("callbackUrl"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lu dans l'URL après le montage (pas de rendu serveur de window)
    setCallbackUrl(target);
    // Auth.js renvoie vers /login?error=…&code=… quand une connexion échoue (Google surtout :
    // pour l'email, handleSubmit lit l'erreur sans changer de page).
    const err = params.get("error");
    if (err) {
      swal({
        icon: "error",
        title: "Erreur de connexion",
        text: loginErrorMessage(err, params.get("code")),
        confirmButtonText: "OK",
      });
      const keep = target === "/" ? "" : `?callbackUrl=${encodeURIComponent(target)}`;
      window.history.replaceState({}, document.title, window.location.pathname + keep);
    }
  }, []);

  /** Vérifie si un email est déjà associé à un compte (appel API serveur). */
  async function checkEmailExists(email: string): Promise<boolean> {
    try {
      const r = await fetch("/api/auth/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!r.ok) return false;
      const d = await r.json();
      return !!d.exists;
    } catch {
      return false;
    }
  }

  function showError(title: string, text: string) {
    setRedirecting(false);
    swal({ icon: "error", title, text, confirmButtonText: "Réessayer" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRedirecting(true);
    const form = e.currentTarget as HTMLFormElement;
    const formData = new FormData(form);
    const email = normalizeEmail(formData.get("email"));
    const password = String(formData.get("password") ?? "");

    if (!email || !password) return showError("Champs requis", "Email et mot de passe sont requis.");

    if (mode === "signup") {
      if (!isValidEmail(email)) return showError("Email invalide", LOGIN_ERROR_MESSAGES.invalid_email);
      const problem = passwordProblem(password);
      if (problem) return showError("Mot de passe trop court", problem);

      // Vérifier d'abord si l'email est déjà utilisé.
      if (await checkEmailExists(email)) {
        setRedirecting(false);
        const result = await swal({
          icon: "warning",
          title: "Ce compte existe déjà",
          text: "Un compte KyaCode est déjà associé à cet email. Voulez-vous vous connecter à la place ?",
          showCancelButton: true,
          confirmButtonText: "Se connecter",
          cancelButtonText: "Réessayer",
          reverseButtons: true,
        });
        if (result.isConfirmed) setMode("signin");
        return;
      }
    }

    try {
      const csrfToken = await getCsrfToken();
      // `X-Auth-Return-Redirect` : Auth.js répond en JSON `{ url }` au lieu de rediriger. Sans lui,
      // fetch suivait la redirection vers /login?error=… et recevait un 200 : un échec passait
      // pour une réussite, et l'élève revenait à l'accueil sans être connecté·e ni prévenu·e.
      const res = await fetch("/api/auth/callback/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Auth-Return-Redirect": "1" },
        body: JSON.stringify({ email, password, action: mode, csrfToken, callbackUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string };
      const target = data.url ? new URL(data.url, window.location.origin) : null;
      const err = target?.searchParams.get("error");
      if (!res.ok || !target || err) {
        return showError(
          mode === "signup" ? "Inscription impossible" : "Connexion impossible",
          loginErrorMessage(err ?? "default", target?.searchParams.get("code") ?? null),
        );
      }
      window.location.assign(afterLogin(callbackUrl));
    } catch {
      showError("Connexion impossible", "Le serveur ne répond pas. Vérifiez votre connexion et réessayez.");
    }
  }

  async function handleGoogle() {
    setRedirecting(true);
    void signIn("google", { redirectTo: afterLogin(callbackUrl) });
  }

  const field =
    "w-full rounded-xl border-2 px-4 py-3 text-[15px] outline-none transition-[border-color,box-shadow] duration-200 focus:border-(--accent) focus:shadow-[0_0_0_4px_var(--accent-soft)]";
  const fieldStyle = { borderColor: "var(--line)", background: "var(--bg)", color: "var(--ink)" };
  const spring = reduced ? { duration: 0 } : { type: "spring" as const, stiffness: 260, damping: 26 };

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-clip" style={{ background: "var(--bg)", color: "var(--ink)" }}>
      {/* Brazzaville, far behind: the Nabemba tower, drawn in pencil */}
      <BrazzavilleBackdrop dark={dark} reduced={reduced} />
      {/* an artificial neural network thinking in the background */}
      <NeuralNet reduced={reduced} />
      {/* a soft pool of light where Kya stands */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed -left-[20%] top-[-10%] h-[70vmax] w-[70vmax] rounded-full"
        style={{ background: "radial-gradient(circle, var(--accent-soft) 0%, transparent 62%)" }}
        animate={reduced ? {} : { x: [0, 30, 0], y: [0, 20, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />

      <header className="relative z-10 flex items-center justify-between px-6 pt-6 md:px-10">
        <Link href="/" className="font-display text-[20px] font-semibold no-underline" style={{ color: "var(--ink)" }}>
          Kya<span style={{ color: "var(--accent)" }}>Code</span>
        </Link>
        {/* light / dark: switches from the theme on screen (like the phone top bar) */}
        <button
          type="button"
          disabled={!ready}
          onClick={() => setTheme(dark ? "light" : "dark")}
          className="relative flex h-9 w-[68px] items-center rounded-full border p-1"
          style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
          aria-label={dark ? "Passer au thème clair" : "Passer au thème sombre"}
          title={dark ? "Thème clair" : "Thème sombre"}
        >
          <motion.span
            layout
            transition={spring}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[15px]"
            style={{ background: "var(--accent-soft)", marginLeft: dark ? "auto" : 0 }}
          >
            {dark ? "🌙" : "☀️"}
          </motion.span>
        </button>
      </header>

      {/* fills what the header leaves: on a computer nothing scrolls (the form stays put) */}
      <main className="relative z-10 mx-auto grid w-full max-w-[980px] flex-1 content-center items-center gap-6 px-5 pb-8 pt-4 md:grid-cols-[1fr_440px] md:gap-12 md:px-10 md:pb-6">
        {/* Kya, what she says — and, under her, the way out without an account */}
        {/* (during her entrance she walks in front of the card: the column goes on top, without catching clicks) */}
        <div ref={kyaColumn} className={`min-w-0 ${intro.playing ? "pointer-events-none relative z-20" : ""}`}>
          <LoginKya mode={mode} peeking={peeking} wide={wide} reduced={reduced} intro={intro.kya} />
          <motion.div className="hidden md:block" initial={false} animate={{ opacity: intro.playing ? 0 : 1 }} transition={{ duration: 0.5 }}>
            <NoAccountLink />
          </motion.div>
        </div>

        {/* the form */}
        <motion.section
          ref={cardRef}
          initial={{ opacity: 0, y: 24 }} // (same on the server: with reduced motion the transition is instant)
          animate={{ opacity: intro.card.visible ? 1 : 0, y: 0, x: intro.card.x, rotate: intro.card.tilt ?? 0 }}
          transition={{
            ...spring,
            delay: 0.15,
            x:
              intro.card.ms > 0
                ? { duration: intro.card.ms / 1000, ease: intro.card.ease }
                : intro.card.ms === 0
                  ? { duration: 0 }
                  : { type: "spring", ...(intro.card.spring ?? { stiffness: 160, damping: 24 }) },
            // it tilts under the blow, then straightens up
            rotate: { type: "spring", stiffness: 260, damping: 12 },
          }}
          // touching the card while Kya is pushing it: it goes straight to its place
          onPointerDownCapture={intro.playing ? intro.skip : undefined}
          onFocusCapture={intro.playing ? intro.skip : undefined}
          className="relative z-10 rounded-3xl border p-6 md:p-8"
          style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}
          aria-labelledby="login-title"
        >
          {/* sign in / create an account: the pill slides from one to the other */}
          <div role="tablist" aria-label="Se connecter ou créer un compte" className="relative mb-6 grid grid-cols-2 rounded-full p-1" style={{ background: "var(--bg)" }}>
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className="relative rounded-full py-2 text-[14px] font-semibold transition-colors"
                style={{ color: mode === m ? "var(--accent-ink)" : "var(--ink-soft)" }}
              >
                {mode === m && (
                  <motion.span layoutId="login-tab" transition={spring} className="absolute inset-0 rounded-full" style={{ background: "var(--accent)" }} />
                )}
                <span className="relative">{m === "signin" ? "Se connecter" : "Créer un compte"}</span>
              </button>
            ))}
          </div>

          <div className="mb-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.h1
              key={mode}
              id="login-title"
              initial={reduced ? false : { opacity: 0, x: mode === "signup" ? 16 : -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? {} : { opacity: 0, x: mode === "signup" ? -16 : 16 }}
              transition={{ duration: 0.2 }}
              className="font-display m-0 text-[26px] font-semibold leading-tight"
            >
              {mode === "signup" ? "Crée ton compte" : "Bon retour !"}
            </motion.h1>
          </AnimatePresence>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" id="login-form">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-[13.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete={mode === "signup" ? "email" : "username"}
                required
                className={field}
                style={fieldStyle}
              />
            </div>
            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-[13.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>
                Mot de passe
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
                minLength={mode === "signup" ? PASSWORD_MIN : undefined}
                aria-describedby={mode === "signup" ? "password-hint" : undefined}
                onFocus={() => setPeeking(true)}
                onBlur={() => setPeeking(false)}
                className={field}
                style={fieldStyle}
              />
              <AnimatePresence initial={false}>
                {mode === "signup" && (
                  <motion.p
                    id="password-hint"
                    initial={reduced ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={reduced ? {} : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="overflow-hidden text-[12.5px]"
                    style={{ color: "var(--ink-faint)" }}
                  >
                    <span className="block pt-1.5">Au moins {PASSWORD_MIN} caractères.</span>
                  </motion.p>
                )}
              </AnimatePresence>
            </div>

            <motion.button
              type="submit"
              disabled={redirecting}
              whileTap={{ scale: reduced ? 1 : 0.98 }}
              className="btn-primary flex w-full items-center justify-center gap-2 py-3 text-[15px]"
            >
              {redirecting && (
                <motion.span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                />
              )}
              {mode === "signup" ? "Créer mon compte" : "Se connecter"}
            </motion.button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
            <span className="h-px flex-1" style={{ background: "var(--line)" }} />
            ou
            <span className="h-px flex-1" style={{ background: "var(--line)" }} />
          </div>

          <motion.button
            type="button"
            onClick={handleGoogle}
            disabled={redirecting}
            whileTap={{ scale: reduced ? 1 : 0.98 }}
            className="btn-ghost flex w-full items-center justify-center gap-2.5 py-3 text-[15px]"
          >
            <GoogleMark />
            Continuer avec Google
          </motion.button>
        </motion.section>

        {/* on a phone, Kya is above the form: the link stays at the very bottom */}
        <div className="md:hidden">
          <NoAccountLink />
        </div>
      </main>
    </div>
  );
}

/** Combien de temps chaque croquis reste affiché (il se trace, puis on le regarde un peu). */
const SLIDE_MS = 17_000;

/** Où va chaque croquis : la tour (en hauteur) à gauche de Kya sur ordinateur (au milieu, la carte la
 *  cacherait), les tours jumelles (en largeur) au centre, posées en bas, le pont sous la colonne de Kya (la carte
 *  cacherait un pylône). Au centre sur téléphone. */
const BACKDROP_CLASS: Record<SketchId, string> = {
  nabemba: "absolute bottom-[-2vh] left-1/2 h-[94vh] w-auto max-w-none -translate-x-1/2 md:left-[max(15vw,calc(50vw-560px))]",
  jumelles: "absolute bottom-[-1vh] left-1/2 h-[58vh] w-auto max-w-none -translate-x-1/2 md:left-[40%] md:h-[84vh]",
  pont: "absolute bottom-[-1vh] left-1/2 h-auto w-[170vw] max-w-none -translate-x-1/2 md:left-[27%] md:w-[108vw]",
};

/** Brazzaville au crayon (les croquis de l'utilisateur, en SVG), en diaporama : la tour Nabemba, les
 *  tours jumelles et le pont de la Corniche, à tour de rôle, en commençant par l'un d'eux au hasard.
 *  Chacun se trace à son arrivée et s'efface quand le suivant vient. Seulement des traits, couleur de l'encre de la page,
 *  très légers pour que tout ce qui est devant reste lisible ; ils s'effacent vers le bas.
 *  Tiré au hasard seulement dans le navigateur (le serveur n'en affiche aucun : pas d'écart à
 *  l'hydratation). Mouvement réduit : un seul croquis, déjà dessiné, qui ne change pas. */
function BrazzavilleBackdrop({ dark, reduced }: { dark: boolean; reduced: boolean }) {
  const [shown, setShown] = useState<{ id: SketchId; n: number } | null>(null);
  useEffect(() => {
    const first = window.setTimeout(() => setShown({ id: randomSketch(), n: 0 }), 120);
    if (reduced) return () => window.clearTimeout(first);
    const next = window.setInterval(
      () => setShown((s) => (s ? { id: SKETCHES[(SKETCHES.indexOf(s.id) + 1) % SKETCHES.length], n: s.n + 1 } : s)),
      SLIDE_MS,
    );
    return () => {
      window.clearTimeout(first);
      window.clearInterval(next);
    };
  }, [reduced]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      <AnimatePresence>
        {shown && (
          <motion.div
            key={shown.n}
            className="absolute inset-0"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 1.4, ease: "easeInOut" } }}
            transition={{ duration: 0.4 }}
          >
            <CitySketch
              id={shown.id}
              draw={!reduced}
              className={BACKDROP_CLASS[shown.id]}
              style={{
                color: "var(--ink)",
                opacity: dark ? 0.3 : 0.24,
                maskImage: "linear-gradient(to bottom, #000 72%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(to bottom, #000 72%, transparent 100%)",
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** « Continuer sans compte ». Lien de page complet : /login n'est pas dans l'app du parcours (pas de goTo ici). */
function NoAccountLink() {
  return (
    <p className="m-0 mt-4 text-center text-[14px]" style={{ color: "var(--ink-soft)" }}>
      Pas tout de suite ?{" "}
      <Link href="/" className="font-semibold underline-offset-2" style={{ color: "var(--accent)" }}>
        Continuer sans compte
      </Link>
    </p>
  );
}

/** The Google « G », for the Google sign-in button. */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
