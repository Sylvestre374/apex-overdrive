// Génère public/assets.json : liste des fichiers à télécharger au premier lancement (mode hors ligne).
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const skip = new Set(["sw.js", "assets.json"]);
const out = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (!skip.has(name)) out.push({ url: "./" + relative(root, full).split("\\").join("/"), size: statSync(full).size });
  }
})(root);
out.unshift({ url: "./index.html", size: 1800000 }); // taille estimée, remplacée par la vraie lors du téléchargement
writeFileSync(join(root, "assets.json"), JSON.stringify({ version: "apex-v1.23.2", assets: out }, null, 1));
console.log(`assets.json : ${out.length} fichiers`);
