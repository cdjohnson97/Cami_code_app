// Logiciel PC : la barre de titre de Windows est cachée (electron/main.cjs, titleBarStyle "hidden"). On dessine la
// nôtre, aux couleurs du thème, et on recolore les boutons réduire / agrandir / fermer de Windows à chaque
// changement de thème. Hors du logiciel PC (Android, essais dans un navigateur) : rien.
type PontBarre = { plateforme?: string; couleursBarre?: (fond: string, texte: string) => void };

/** `#abc`, `#aabbcc` ou `rgb(…)` → `#aabbcc` (ce que Windows accepte). */
function enHex(couleur: string): string | null {
  const c = couleur.trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + [...c.slice(1)].map((x) => x + x).join("");
  const m = c.match(/^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
  return m ? "#" + m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("") : null;
}

export function installerBarre(): void {
  const pont = (window as unknown as { kyacodeNatif?: PontBarre }).kyacodeNatif;
  if (pont?.plateforme !== "electron" || !pont.couleursBarre) return;

  document.documentElement.classList.add("kya-bureau");
  const barre = document.createElement("div");
  barre.id = "kya-barre";
  barre.innerHTML = `<img src="/favicon.svg" alt="" width="18" height="18"><span>Kya<b>Code</b></span>`;
  document.body.prepend(barre);

  let derniere = "";
  const recolorer = () => {
    const styles = getComputedStyle(document.documentElement);
    const fond = enHex(styles.getPropertyValue("--sidebar"));
    const texte = enHex(styles.getPropertyValue("--ink"));
    if (!fond || !texte || fond + texte === derniere) return;
    derniere = fond + texte;
    pont.couleursBarre?.(fond, texte);
  };
  recolorer();
  new MutationObserver(recolorer).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", recolorer);
}
