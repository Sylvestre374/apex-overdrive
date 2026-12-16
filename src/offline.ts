/* Installation des donnÃ©es du jeu en local (mode hors ligne).
 * Au premier lancement : tÃ©lÃ©charge chaque fichier de assets.json dans le cache du service worker,
 * en rapportant une progression rÃ©elle (octets). Les lancements suivants n'ont plus besoin de rÃ©seau. */

export const CACHE_NAME = "apex-v1.23.6"; // doit correspondre Ã  VERSION dans public/sw.js
const FLAG = "apex.data." + CACHE_NAME;

type Manifest = { version: string; assets: { url: string; size: number }[] };

/** true si le jeu est dÃ©jÃ  embarquÃ© (application native / fichier local) : rien Ã  tÃ©lÃ©charger */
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

/** tÃ©lÃ©charge tout ; renvoie true si OK. onProgress(0..1, fichier).
 * Robuste : un fichier dÃ©jÃ  en cache avec la bonne taille est sautÃ© (reprise aprÃ¨s coupure),
 * chaque requÃªte a un timeout et 3 essais ; une erreur sur un fichier n'avorte plus le reste. */
const FETCH_TIMEOUT_MS = 60000;
const ATTEMPTS_PER_FILE = 3;

function fetchSignal(): AbortSignal | undefined {
  try {
    return "timeout" in AbortSignal ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined;
  } catch { return undefined; }
}

async function fetchWithRetry(url: string): Promise<Response> {
  let lastErr: unknown = null;
  for (let i = 0; i < ATTEMPTS_PER_FILE; i++) {
    try {
      const res = await fetch(url, { cache: "reload", signal: fetchSignal() });
      if (res.ok) return res;
      lastErr = new Error("HTTP " + res.status + " " + url);
    } catch (e) { lastErr = e; }
    if (i < ATTEMPTS_PER_FILE - 1) await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function cachedSizeOk(cache: Cache, url: string, expected: number): Promise<boolean> {
  try {
    const already = await cache.match(url);
    if (!already) return false;
    if (url.includes("audio/")) return true; // les audios relus depuis le cache acceptent les Range
    const len = Number(already.headers.get("Content-Length") ?? "-1");
    return len === expected;
  } catch { return false; }
}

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
      if (await cachedSizeOk(cache, a.url, a.size)) {
        done += a.size;
        onProgress(Math.min(1, done / total), label);
        continue;
      }
      const res = await fetchWithRetry(a.url);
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
      try {
        await cache.put(a.url, copy);
      } catch {
        // quota dÃ©passÃ© ou cache fermÃ© : on retentera au prochain essai, sans perdre la progression
        continue;
      }
      done += a.size;
      onProgress(Math.min(1, done / total), label);
    }
    localStorage.setItem(FLAG, "1");
    onProgress(1, "");
    return true;
  } catch {
    return false; // pas de rÃ©seau : on rÃ©essaiera au prochain lancement (avec reprise)
  }
}

/** espace occupÃ© par les donnÃ©es locales, pour l'affichage */
export async function dataSizeMB(): Promise<number> {
  try {
    const m = (await (await fetch("./assets.json")).json()) as Manifest;
    return m.assets.reduce((a, b) => a + b.size, 0) / 1048576;
  } catch { return 0; }
}
