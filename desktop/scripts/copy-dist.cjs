// Copie le build Vite (../dist) dans desktop/app avant le lancement ou l'empaquetage.
const fs = require("fs");
const path = require("path");
const src = path.join(__dirname, "..", "..", "dist");
const dst = path.join(__dirname, "..", "app");
if (!fs.existsSync(path.join(src, "index.html"))) {
  console.error("✗ ../dist/index.html introuvable. Lancez d'abord « npm run build » à la racine du projet.");
  process.exit(1);
}
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log("✓ jeu copié dans desktop/app");
