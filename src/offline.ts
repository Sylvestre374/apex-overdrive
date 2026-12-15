/* Installation des données du jeu en local (mode hors ligne).
 * Au premier lancement : télécharge chaque fichier de assets.json dans le cache du service worker,
 * en rapportant une progression réelle (octets). Les lancements suivants n'ont plus besoin de réseau. */

export const CACHE_NAME = "apex-v1.23.3"; // doit correspondre à VERSION dans public/sw.js
const FLAG = "apex.data." + CACHE_NAME;

type Manifest = { version: string; assets: { url: string; size: number }[] };

/** true si le jeu est déjà embarqué (application native / fichier local) : rien à télécharger */
export function isEmbedded(): boolean {
  return "Capacitor" in window || location.protocol === "file:" || !("caches" in window) || !("serviceWorker" in navigator);
}

export async function isDataInstalled(): Promise<boolean> {
  if (isEmbedded()) return true;
  try {
    if (localStorage.getItem(FLAG) !== "1") return false;
    return await caches.has(CACHE_NAME);
  } catch {
    return false;
  }
}

/** télécharge tout ; renvoie true si OK. onProgress(0..1, fichier) */
export async function installData(onProgress: (p: number, label: string) => void): Promise<boolean> {
  if (isEmbedded()) { onProgress(1, ""); return true; }
  try {
    const mres = await fetch("./assets.json", { cache: "no-store" });
    if (!mres.ok) throw new Error("assets.json");
    const man = (await mres.json()) as Manifest;
    const cache = await caches.open(CACHE_NAME);
    const total = man.assets.reduce((a, b) => a + b.size, 0) || 1;
    let done = 0;
    for (const a of man.assets) {
      const label = a.url.replace("./", "");
      const already = await cache.match(a.url);
      if (already && a.url.includes("audio/")) { done += a.size; onProgress(Math.min(1, done / total), label); continue; }
      const res = await fetch(a.url, { cache: "reload" });
      if (!res.ok) throw new Error(a.url);
      const copy = res.clone();
      let got = 0;
      if (res.body) {
        const rd = res.body.getReader();
        for (;;) {
          const { done: end, value } = await rd.read();
          if (end) break;
          got += value.byteLength;
          onProgress(Math.min(0.999, (done + Math.min(got, a.size * 1.2)) / total), label);
        }
      } else {
        await res.arrayBuffer();
      }
      await cache.put(a.url, copy);
      done += a.size;
      onProgress(Math.min(1, done / total), label);
    }
    localStorage.setItem(FLAG, "1");
    onProgress(1, "");
    return true;
  } catch {
    return false; // pas de réseau : on réessaiera au prochain lancement
  }
}

/** espace occupé par les données locales, pour l'affichage */
export async function dataSizeMB(): Promise<number> {
  try {
    const m = (await (await fetch("./assets.json")).json()) as Manifest;
    return m.assets.reduce((a, b) => a + b.size, 0) / 1048576;
  } catch { return 0; }
}
