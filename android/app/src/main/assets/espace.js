// Ajouté par EspacePlugin.java au début de chaque page d'espace (classe, prof, admin) affichée dans l'appli. Même rôle que
// electron/espace-preload.cjs : dire à la page où elle est, suivre le thème, et rendre au parcours les liens qui en sortent.
(function () {
  if (window !== window.top || window.kyacodeEspace || !window.KyaPont) return;
  window.kyacodeEspace = "android";
  var pont = window.KyaPont;
  var theme = pont.themeVoulu();
  try {
    var CLE = "cami_state_v1"; // useAppStore : le thème y est lu par useStandaloneApp
    var garde = JSON.parse(localStorage.getItem(CLE) || "null") || { state: {}, version: 0 };
    garde.state = Object.assign({}, garde.state, { theme: theme });
    localStorage.setItem(CLE, JSON.stringify(garde));
  } catch (e) {}

  var suivre = function () {
    var racine = document.documentElement;
    new MutationObserver(function () {
      var t = racine.getAttribute("data-theme");
      if ((t !== "dark" && t !== "light") || t === theme) return;
      theme = t;
      pont.theme(t);
    }).observe(racine, { attributes: true, attributeFilter: ["data-theme"] });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", suivre);
  else suivre();

  // Un lien vers le cours : le parcours du site ne doit pas se charger ici, à côté de celui de l'appli.
  document.addEventListener(
    "click",
    function (e) {
      var a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || e.button !== 0 || a.hasAttribute("download")) return;
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin || pont.reste(u.pathname)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      pont.sortir(u.href);
    },
    true,
  );

  // Fichier créé par la page (export d'une classe) : une vue Android ne sait pas télécharger un blob:, l'appli le partage.
  var blobs = {};
  var creer = URL.createObjectURL;
  URL.createObjectURL = function (b) {
    var url = creer.call(URL, b);
    if (b instanceof Blob) blobs[url] = b;
    return url;
  };
  var oublier = URL.revokeObjectURL;
  URL.revokeObjectURL = function (url) {
    delete blobs[url];
    return oublier.call(URL, url);
  };
  var cliquer = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var b = this.hasAttribute("download") && blobs[this.href];
    if (!b) return cliquer.call(this);
    var nom = this.download || "fichier";
    var lecteur = new FileReader();
    lecteur.onload = function () {
      pont.partager(nom, b.type || "application/octet-stream", String(lecteur.result).split(",")[1] || "");
    };
    lecteur.readAsDataURL(b);
  };
})();
