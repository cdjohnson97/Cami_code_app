// Point d'entrée du parcours embarqué (logiciel PC, Android) : les mêmes polices et styles que app/layout.tsx,
// puis l'appli elle-même (le même ClientApp que le site).
import "@fontsource/fraunces/400.css";
import "@fontsource/fraunces/400-italic.css";
import "@fontsource/fraunces/600.css";
import "@fontsource/fraunces/600-italic.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/fraunces/700-italic.css";
import "@fontsource/karla/400.css";
import "@fontsource/karla/500.css";
import "@fontsource/karla/600.css";
import "@fontsource/karla/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClientApp } from "@/components/ClientApp";
import { Capacitor } from "@capacitor/core";
import { installerBarre } from "./barre";
import { installerPontCapacitor } from "./pontCapacitor";

if (Capacitor.isNativePlatform()) installerPontCapacitor();
installerBarre();

createRoot(document.getElementById("kyacode")!).render(
  <StrictMode>
    <ClientApp />
  </StrictMode>,
);
