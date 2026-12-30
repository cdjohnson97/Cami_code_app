package com.kyacode.app;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import androidx.core.content.FileProvider;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Les espaces (classe, prof, admin) dans l'appli : le site, dans une vue posée sur le parcours. La vue s'ouvre avec le jeton de
 * l'appli, que le serveur échange contre le cookie de session du site (/api/app/session) ; la page ne voit jamais le jeton.
 * Ce qui sort de l'espace est rendu au parcours par l'événement « sortie » (embarque/pontCapacitor.ts décide où aller).
 */
@CapacitorPlugin(name = "Espace")
public class EspacePlugin extends Plugin {

    // Les mêmes pages que src/lib/app/espaces.ts ; /api/ : l'ouverture de la session et les fichiers.
    private static final Pattern RESTE = Pattern.compile("^/(eleve|enseignant|admin|rejoindre|accueil|api)(/.*)?$");
    private static final String SESSION = "/api/app/session";

    private BridgeWebChromeClient chrome;
    private FrameLayout cadre;
    private WebView vue;
    private String serveur = "";
    private volatile String theme = "light";

    @Override
    public void load() {
        // Ici et pas à l'ouverture : il inscrit le choix de fichier (photo de profil), ce qu'Android refuse une fois l'écran affiché.
        chrome = new BridgeWebChromeClient(getBridge());
    }

    @PluginMethod
    public void ouvrir(PluginCall call) {
        String base = call.getString("serveur");
        String chemin = call.getString("chemin");
        String jeton = call.getString("jeton");
        if (base == null || chemin == null || jeton == null) {
            call.reject("Il manque l'adresse ou le compte");
            return;
        }
        theme = call.getBoolean("sombre", false) ? "dark" : "light";
        getActivity().runOnUiThread(() -> {
            fermerVue();
            serveur = base;
            creerVue();
            Map<String, String> entetes = Collections.singletonMap("Authorization", "Bearer " + jeton);
            vue.loadUrl(base + SESSION + "?vers=" + Uri.encode(chemin), entetes);
            call.resolve();
        });
    }

    @PluginMethod
    public void fermer(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            fermerVue();
            call.resolve();
        });
    }

    /** Bouton retour d'Android : page précédente de l'espace, sinon le parcours. `gere` = un espace était ouvert. */
    @PluginMethod
    public void retour(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject r = new JSObject();
            r.put("gere", vue != null);
            if (vue != null && vue.canGoBack()) vue.goBack();
            else fermerVue();
            call.resolve(r);
        });
    }

    /** Autre compte, ou plus de compte : rien de l'ancien ne reste (téléphone partagé). */
    @PluginMethod
    public void oublier(PluginCall call) {
        String base = call.getString("serveur", "");
        getActivity().runOnUiThread(() -> {
            fermerVue();
            WebStorage.getInstance().deleteOrigin(base);
            CookieManager.getInstance().removeAllCookies((fait) -> {
                CookieManager.getInstance().flush();
                call.resolve();
            });
        });
    }

    @SuppressLint({ "SetJavaScriptEnabled", "JavascriptInterface" })
    private void creerVue() {
        boolean sombre = "dark".equals(theme);
        int fond = Color.parseColor(sombre ? "#0F1622" : "#F4F7FB");

        TextView attente = new TextView(getActivity());
        attente.setText("Ouverture de ton espace…");
        attente.setTextColor(Color.parseColor(sombre ? "#A9B8CB" : "#4A5B70"));
        attente.setBackgroundColor(fond);
        attente.setTextSize(16);
        attente.setGravity(Gravity.CENTER);

        vue = new WebView(getActivity());
        vue.setBackgroundColor(fond);
        vue.getSettings().setJavaScriptEnabled(true);
        vue.getSettings().setDomStorageEnabled(true);
        vue.getSettings().setAllowFileAccess(false);
        vue.getSettings().setAllowContentAccess(false);
        vue.addJavascriptInterface(new Pont(), "KyaPont");
        vue.setWebChromeClient(chrome);

        String script = script();
        boolean tot = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT);
        if (tot) WebViewCompat.addDocumentStartJavaScript(vue, script, Collections.singleton(origine(serveur)));
        vue.setWebViewClient(new Client(attente, tot ? null : script));

        cadre = new FrameLayout(getActivity());
        cadre.setClickable(true); // rien ne traverse vers le parcours, dessous
        cadre.addView(vue, plein());
        cadre.addView(attente, plein());
        ((ViewGroup) getBridge().getWebView().getParent()).addView(cadre, new ViewGroup.LayoutParams(-1, -1));
        // Caché, le parcours met ses animations en pause (Kya en 3D).
        getBridge().getWebView().setVisibility(View.INVISIBLE);
        vue.requestFocus();
    }

    private void fermerVue() {
        if (vue == null) return;
        ((ViewGroup) cadre.getParent()).removeView(cadre);
        cadre.removeAllViews();
        vue.destroy();
        vue = null;
        cadre = null;
        getBridge().getWebView().setVisibility(View.VISIBLE);
        getBridge().getWebView().requestFocus();
    }

    @Override
    protected void handleOnDestroy() {
        fermerVue();
    }

    private static FrameLayout.LayoutParams plein() {
        return new FrameLayout.LayoutParams(-1, -1);
    }

    private static String origine(String url) {
        Uri u = Uri.parse(url);
        return u.getScheme() + "://" + u.getEncodedAuthority();
    }

    private String script() {
        try (InputStream f = getContext().getAssets().open("espace.js")) {
            java.io.ByteArrayOutputStream tout = new java.io.ByteArrayOutputStream();
            byte[] bloc = new byte[4096];
            for (int n; (n = f.read(bloc)) > 0; ) tout.write(bloc, 0, n);
            return new String(tout.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    private boolean reste(Uri u) {
        return origine(u.toString()).equals(origine(serveur)) && u.getPath() != null && RESTE.matcher(u.getPath()).matches();
    }

    /** Ferme l'espace et laisse le parcours ouvrir la bonne page. */
    private void sortir(String url) {
        if (vue == null) return;
        // Un autre site s'ouvre par-dessus : l'espace reste ouvert dessous.
        if (origine(url).equals(origine(serveur))) fermerVue();
        prevenir("sortie", "url", url);
    }

    private void echec(int code) {
        if (vue == null) return;
        fermerVue();
        JSObject o = new JSObject();
        o.put("code", code);
        notifyListeners("echec", o, true);
    }

    private void prevenir(String evenement, String cle, String valeur) {
        JSObject o = new JSObject();
        o.put(cle, valeur);
        notifyListeners(evenement, o, true);
    }

    /** Vrai si l'événement vient bien de la vue affichée (et pas d'une vue déjà fermée). */
    private boolean actuelle(WebView v) {
        return v == vue;
    }

    private class Client extends WebViewClient {

        private final View attente;
        private final String script;

        Client(View attente, String script) {
            this.attente = attente;
            this.script = script;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame() || reste(r.getUrl())) return false;
            String url = r.getUrl().toString();
            // Après le retour de cette méthode : fermer détruit la vue qui l'appelle.
            v.post(() -> {
                if (actuelle(v)) sortir(url);
            });
            return true;
        }

        /** Changement de page sans chargement (router.push) : le parcours du site ne doit pas s'afficher ici. */
        @Override
        public void doUpdateVisitedHistory(WebView v, String url, boolean recharge) {
            if (!reste(Uri.parse(url))) v.post(() -> {
                if (actuelle(v)) sortir(url);
            });
        }

        @Override
        public void onPageStarted(WebView v, String url, Bitmap icone) {
            if (script != null && reste(Uri.parse(url))) v.evaluateJavascript(script, null);
        }

        @Override
        public void onPageCommitVisible(WebView v, String url) {
            attente.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) v.post(() -> {
                if (actuelle(v)) echec(0);
            });
        }

        @Override
        public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse reponse) {
            int code = reponse.getStatusCode();
            if (r.isForMainFrame() && (code >= 500 || SESSION.equals(r.getUrl().getPath()))) v.post(() -> {
                if (actuelle(v)) echec(code);
            });
        }

        /** Android a arrêté la page (mémoire pleine) : sans ça, toute l'appli s'arrêterait. */
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
            if (actuelle(v)) echec(0);
            return true;
        }
    }

    /** Ce que la page d'espace peut demander à l'appli (assets/espace.js). Appelé hors du fil principal. */
    private class Pont {

        @JavascriptInterface
        public String themeVoulu() {
            return theme;
        }

        @JavascriptInterface
        public void theme(String t) {
            if (!"dark".equals(t) && !"light".equals(t)) return;
            theme = t;
            prevenir("theme", "theme", t);
        }

        @JavascriptInterface
        public boolean reste(String chemin) {
            return chemin != null && RESTE.matcher(chemin).matches();
        }

        @JavascriptInterface
        public void sortir(String url) {
            getActivity().runOnUiThread(() -> EspacePlugin.this.sortir(url));
        }

        @JavascriptInterface
        public void partager(String nom, String type, String base64) {
            File dossier = new File(getContext().getCacheDir(), "partage");
            File fichier = new File(dossier, nom.replaceAll("[^\\p{L}\\p{N}._-]+", "-"));
            dossier.mkdirs();
            try (FileOutputStream f = new FileOutputStream(fichier)) {
                f.write(Base64.decode(base64, Base64.DEFAULT));
            } catch (IOException | IllegalArgumentException e) {
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", fichier);
            Intent envoi = new Intent(Intent.ACTION_SEND).setType(type.split(";")[0]).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().runOnUiThread(() -> getActivity().startActivity(Intent.createChooser(envoi, nom)));
        }
    }
}
