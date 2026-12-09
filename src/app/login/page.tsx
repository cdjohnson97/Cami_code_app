"use client";

import { useEffect, useState } from "react";
import { signIn, getCsrfToken } from "next-auth/react";
import Link from "next/link";
import { motion } from "framer-motion";
import { swal } from "@/lib/swal";
import { Mascot } from "@/components/Mascot";
import { Shell } from "@/app/admin/ui";
import {
  LOGIN_ERROR_MESSAGES,
  PASSWORD_MIN,
  isValidEmail,
  normalizeEmail,
  passwordProblem,
} from "@/lib/credentials";
import { safeCallbackUrl } from "@/lib/classJoin";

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

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [redirecting, setRedirecting] = useState(false);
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
      window.location.assign(callbackUrl);
    } catch {
      showError("Connexion impossible", "Le serveur ne répond pas. Vérifiez votre connexion et réessayez.");
    }
  }

  async function handleGoogle() {
    setRedirecting(true);
    void signIn("google", { redirectTo: callbackUrl });
  }

  return (
    <Shell>
      <div className="max-w-[460px] mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center mb-8"
        >
          <Mascot mood="wave" size={72} className="mb-3" />
          <h1 className="text-2xl font-bold" style={{ color: "var(--ink)" }}>
            {mode === "signup" ? "Créer un compte" : "Connexion"}
          </h1>
          <p className="text-[14px]" style={{ color: "var(--ink-soft)" }}>
            KyaCode — apprendre à coder, puis apprivoiser l’IA.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-(--radius) border p-6 mb-6"
          style={{ background: "var(--paper)", borderColor: "var(--line)" }}
        >
          <form onSubmit={handleSubmit} className="space-y-3.5" id="login-form">
            <div>
              <label htmlFor="login-email" className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--ink-soft)" }}>
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete={mode === "signup" ? "email" : "username"}
                required
                className="rounded-[9px] border px-4 py-3 text-[14px] outline-none w-full"
                style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--ink-soft)" }}>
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
                className="rounded-[9px] border px-4 py-3 text-[14px] outline-none w-full"
                style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
              />
              {mode === "signup" && (
                <p id="password-hint" className="mt-1.5 text-[12px]" style={{ color: "var(--ink-faint)" }}>
                  Au moins {PASSWORD_MIN} caractères.
                </p>
              )}
            </div>
          </form>

          <div className="mt-5 border-t pt-4 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={redirecting}
                className="btn-ghost text-[13px] flex items-center justify-center gap-2"
              >
                🔑 Google
              </button>
              <button
                type="submit"
                form="login-form"
                disabled={redirecting}
                className="w-full btn-ghost text-[13px] flex items-center justify-center gap-2"
              >
                {mode === "signup" ? "Créer un compte" : "Se connecter"}
              </button>
            </div>
          </div>

          <p className="mt-5 text-center text-[13px]" style={{ color: "var(--ink-faint)" }}>
            {mode === "signup" ? "Déjà un compte ?" : "Pas encore de compte ?"}{" "}
            <button
              type="button"
              onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
              className="underline underline-offset-2"
              style={{ color: "var(--accent)" }}
            >
              {mode === "signup" ? "Se connecter" : "Créer un compte"}
            </button>
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-center"
        >
          <p className="text-[13px] mb-3" style={{ color: "var(--ink-soft)" }}>
            Continuer sans compte :
          </p>
          {/* Lien de page complet : /login n'est pas dans l'app du parcours (pas de goTo ici). */}
          <Link href="/" className="btn-ghost btn-sm text-[13px]">
            Découvrir le parcours
          </Link>
        </motion.div>
      </div>
    </Shell>
  );
}
