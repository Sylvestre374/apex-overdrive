import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Polices embarquées (sous-ensemble latin) : le jeu fonctionne entièrement hors ligne.
// Orbitron = chiffres signature (vitesse, compte à rebours) — ADN techno racing.
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/barlow-condensed/latin-900.css";
import "@fontsource/barlow-condensed/latin-600-italic.css";
import "@fontsource/barlow-condensed/latin-700-italic.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import "@fontsource/orbitron/latin-700.css";
import "@fontsource/orbitron/latin-800.css";
import "@fontsource/orbitron/latin-900.css";
import "@fontsource/dm-mono/latin-400.css";
import "@fontsource/dm-mono/latin-500.css";
import "@fontsource/manrope/latin-400.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/manrope/latin-800.css";
import "./index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// PWA : mode hors ligne + installation. Pas de service worker en développement local,
// ni dans l'application Capacitor / Electron (les fichiers y sont déjà embarqués).
const isLocalDev = ["localhost", "127.0.0.1"].includes(location.hostname) && location.port !== "" && location.port !== "443";
const isNativeShell = "Capacitor" in window || location.protocol === "file:";
if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !isLocalDev && !isNativeShell) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  });
}
