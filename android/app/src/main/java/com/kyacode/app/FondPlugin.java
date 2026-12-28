package com.kyacode.app;

import android.content.res.Configuration;
import android.graphics.Color;
import android.view.View;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * La couleur derrière la barre d'état et la barre de gestes. Depuis Android 15, une appli ne peut plus colorer ces barres : elles
 * sont transparentes et laissent voir le fond de la fenêtre, qu'on peint ici aux couleurs du thème (embarque/pontCapacitor.ts).
 */
@CapacitorPlugin(name = "Fond")
public class FondPlugin extends Plugin {

    private Integer couleur = null;

    @PluginMethod
    public void peindre(PluginCall call) {
        try {
            couleur = Color.parseColor(call.getString("couleur", ""));
        } catch (IllegalArgumentException e) {
            call.reject("Couleur inconnue");
            return;
        }
        getActivity().runOnUiThread(() -> {
            fenetre().setBackgroundColor(couleur);
            call.resolve();
        });
    }

    /** Capacitor remet le fond d'origine quand l'écran tourne ou change de mode : on repasse après lui. */
    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        if (couleur != null) fenetre().post(() -> fenetre().post(() -> fenetre().setBackgroundColor(couleur)));
    }

    private View fenetre() {
        return getActivity().getWindow().getDecorView();
    }
}
