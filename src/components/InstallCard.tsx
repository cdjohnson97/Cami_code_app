"use client";

import { useState } from "react";
import { APP_RELEASE } from "@/lib/changelog";
import { openWhatsNew } from "./WhatsNew";
import {
  APP_VERSION,
  applyUpdate,
  checkForUpdate,
  formatVersion,
  promptInstall,
  updatesSupported,
  useInstallState,
  useUpdateState,
} from "@/lib/pwa";

/** Réglages → "Application": install KyaCode on this device, whatever the browser. */
export function InstallCard() {
  const { installed, canPrompt, ios } = useInstallState();
  const [declined, setDeclined] = useState(false);

  return (
    <div className="rounded-(--radius) border px-6 py-5 max-w-[640px] mb-5" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
      <h3 className="text-base mb-1.5">Application</h3>
      {installed ? (
        <p className="text-[13.5px]" style={{ color: "var(--success-ink)" }}>
          ✓ KyaCode est installée sur cet appareil. Elle fonctionne aussi sans connexion.
        </p>
      ) : (
        <>
          <p className="text-[13.5px] mb-3" style={{ color: "var(--ink-soft)" }}>
            Installe KyaCode comme une application : une icône sur ton écran d&apos;accueil, en plein écran, et
            utilisable même sans connexion.
          </p>
          {canPrompt ? (
            <>
              <button
                className="btn-primary btn-sm"
                onClick={async () => setDeclined(!(await promptInstall()))}
              >
                📲 Installer l&apos;application
              </button>
              {declined && (
                <p className="text-xs mt-2" style={{ color: "var(--ink-faint)" }}>
                  Pas de souci — tu pourras l&apos;installer plus tard depuis le menu du navigateur.
                </p>
              )}
            </>
          ) : ios ? (
            <p className="text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
              Sur iPhone / iPad : touche le bouton <b>Partager</b> (le carré avec une flèche ↑) en bas de Safari, puis{" "}
              <b>« Sur l&apos;écran d&apos;accueil »</b>.
            </p>
          ) : (
            <p className="text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
              Ouvre le menu du navigateur (<b>⋮</b>) et choisis <b>« Installer l&apos;application »</b> ou{" "}
              <b>« Ajouter à l&apos;écran d&apos;accueil »</b>. Sur ordinateur, l&apos;icône d&apos;installation se trouve
              aussi au bout de la barre d&apos;adresse.
            </p>
          )}
        </>
      )}
      <UpdateRow />
    </div>
  );
}

/** Version de l'app et « Rechercher une mise à jour » (seulement dans l'app publiée : en
 *  développement, il n'y a pas de service worker). */
function UpdateRow() {
  const { status, version } = useUpdateState();
  // (no service worker on the server, nor in `next dev`)
  const [supported] = useState(() => typeof window !== "undefined" && updatesSupported());
  const message: Record<string, { text: string; color: string } | null> = {
    idle: null,
    checking: { text: "Recherche d’une nouvelle version…", color: "var(--ink-soft)" },
    current: { text: "✓ KyaCode est à jour.", color: "var(--success-ink)" },
    offline: { text: "Pas de connexion : impossible de vérifier pour l’instant.", color: "var(--ink-soft)" },
    available: { text: `✨ Nouvelle version disponible${version ? ` (du ${formatVersion(version)})` : ""}.`, color: "var(--accent)" },
    applying: { text: "Mise à jour en cours…", color: "var(--ink-soft)" },
  };
  const shown = message[status];
  return (
    <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--line)" }}>
      <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
        Version {APP_RELEASE}
        {APP_VERSION ? ` · build du ${formatVersion(APP_VERSION)}` : ""}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2.5">
        <button type="button" className="btn-ghost btn-sm" onClick={openWhatsNew}>
          🗞️ Voir les nouveautés
        </button>
        {!supported ? null : status === "available" ? (
          <button type="button" className="btn-primary btn-sm" onClick={applyUpdate}>
            🔄 Mettre à jour maintenant
          </button>
        ) : (
          <button
            type="button"
            className="btn-ghost btn-sm"
            disabled={status === "checking" || status === "applying"}
            onClick={() => void checkForUpdate()}
          >
            🔍 Rechercher une mise à jour
          </button>
        )}
        {supported && shown && (
          <span role="status" className="text-[13px]" style={{ color: shown.color }}>
            {shown.text}
          </span>
        )}
      </div>
    </div>
  );
}
