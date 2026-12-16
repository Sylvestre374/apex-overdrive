import { useEffect, useRef, useState, type MutableRefObject, type ReactNode, type Ref } from "react";
import { installData, isDataInstalled } from "./offline";
import { createGame, type FrameData, type ResultsData } from "./game/engine";
import {
  CARS, TOTAL_LEVELS, PILOTS, SERIES, CLASS_LETTERS, CLASS_GATE, RIVALS,
  levelDef, carById, loadSave, persistSave, payoutFor, starsForPosition, starsForRace, isBoss, REPLAY_RATE, DAMAGE_BLOCK, repairCost, RADAR_FINE,
  seriesOfLevel, seriesOpen, redeemValue, eraseSave, CHAPTER_MILESTONES, chapterReward, upgradedCar, paintedCar, PAINTS, upgradeCost, UPG_MAX, UPG_KEYS, carScore, carClass, rewardFor, dailyState, todayKey, DAILY_REWARDS, PAINT_COST_GEMS,
  type SaveData, type Settings,
} from "./game/data";
import { tr } from "./i18n";
import { Gyro } from "./gyro";
import { CarSide, Coach, CountUp, DailyWindow, Hand, Icon, RoadGlyph, SettingsWindow, Star, TurnSign, fmt, type CoachPose } from "./ui/parts";
import "./ui/screens.css";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Phase = "loading" | "home" | "career" | "detail" | "raceload" | "countdown" | "race" | "paused" | "finished";
type Tut = null | "hello" | "choose" | "career" | "tile" | "race" | "curve" | "drift" | "nitro" | "finish" | "other";

const INTRO_MS = 10500;
const DOT_COLORS = ["#f0ede2", "#ffb020", "#2fae76", "#4a9fe8", "#ff7a2f", "#e04a8a", "#38d0c0", "#ff2b33"];
const TIPS = [
  "Freinez en ligne droite, jamais en plein virage.",
  "Les vibreurs rouges aident à couper les cordes.",
  "Un flash radar coûte 150 ₵ — levez le pied.",
  "Le frein à main place la voiture dans les épingles.",
  "Aspirez la voiture devant vous avant de doubler.",
  "Coincé ou à l'envers ? Appuyez sur R pour revenir sur la piste.",
];
const clamp01 = (v: number) => Math.min(1, Math.max(0.06, v));

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<{ [k: string]: unknown } | null>(null);
  const speedRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<HTMLElement | null>(null);
  const bestRef = useRef<HTMLElement | null>(null);
  const nitroBarRef = useRef<HTMLElement | null>(null);
  const nitroPctRef = useRef<HTMLElement | null>(null);
  const dmgBarRef = useRef<HTMLElement | null>(null);
  const lapRef = useRef<HTMLElement | null>(null);
  const posRef = useRef<HTMLElement | null>(null);
  const gapAheadRef = useRef<HTMLElement | null>(null);
  const gapBehindRef = useRef<HTMLElement | null>(null);
  const vignetteRef = useRef<HTMLDivElement | null>(null);
  const linesRef = useRef<HTMLDivElement | null>(null);
  const mapDotsRef = useRef<(SVGCircleElement | null)[]>([]);
  const cdTimerRef = useRef<number | null>(null);
  const radarTimerRef = useRef<number | null>(null);
  const loadedKeyRef = useRef("");

  const [phase, setPhase] = useState<Phase>("loading");
  const phaseRef = useRef<Phase>("loading");
  const prePauseRef = useRef<Phase>("race");
  const [ready, setReady] = useState(false);
  const [intro, setIntro] = useState(false); // cinématique 3D jouée sur l'accueil, une fois le chargement terminé
  const [introGo, setIntroGo] = useState(false);
  useEffect(() => { if (!intro || introGo) return; const r = requestAnimationFrame(() => requestAnimationFrame(() => setIntroGo(true))); return () => cancelAnimationFrame(r); }, [intro, introGo]);
  useEffect(() => { if (!introGo) return; const id = window.setTimeout(() => setIntro(false), 10800); return () => window.clearTimeout(id); }, [introGo]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flyover, setFlyover] = useState(false); // survol caméra de la piste avant le décompte
  const [homeMode, setHomeMode] = useState<"menu" | "garage">("menu"); // menu de modes façon jeu pro
  const [goFlash, setGoFlash] = useState(0);
  const [results, setResults] = useState<ResultsData | null>(null);
  const [wrongWay, setWrongWay] = useState(false);
  const [toast, setToast] = useState<{ label: string; time: string } | null>(null);
  const [radar, setRadar] = useState<{ speed: number; limit: number } | null>(null);
  const [inRadar, setInRadar] = useState<number | null>(null);
  const [recordFlash, setRecordFlash] = useState(false);
  const [recordPrev, setRecordPrev] = useState(0);
  const [mapPath, setMapPath] = useState("");
  const [installEvt, setInstallEvt] = useState<InstallPromptEvent | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [isStandalone] = useState(() => typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || ("standalone" in window.navigator && (window.navigator as unknown as { standalone?: boolean }).standalone === true)));
  const [isIOS] = useState(() => typeof window !== "undefined" && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)));
  const [turn, setTurn] = useState<{ dir: number; dist: number; sharp: boolean } | null>(null);
  const [ahead, setAhead] = useState<number[]>([]);
  const aheadTickRef = useRef(0);

  const [save, setSave] = useState<SaveData>(() => loadSave());
  const saveRef = useRef(save);
  saveRef.current = save;
  const lang = save.settings.lang;
  const t = (k: string, v?: Record<string, string | number>) => tr(lang, k, v);
  const [level, setLevel] = useState(() => Math.min(loadSave().unlocked - 1, TOTAL_LEVELS - 1));
  const [seriesTab, setSeriesTab] = useState(() => seriesOfLevel(Math.min(loadSave().unlocked - 1, TOTAL_LEVELS - 1)));
  const [viewId, setViewId] = useState(() => loadSave().selected);
  const [classTab, setClassTab] = useState(() => carClass(carById(loadSave().selected)));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [upgOpen, setUpgOpen] = useState(false);
  const [previewPaint, setPreviewPaint] = useState<{ carId: string; idx: number } | null>(null); // aperçu gratuit avant achat
  const [dailyOpen, setDailyOpen] = useState(false);
  const [tut, setTutState] = useState<Tut>(null);
  const tutRef = useRef<Tut>(null);
  const setTut = (v: Tut) => { tutRef.current = v; setTutState(v); };
  const tutPauseRef = useRef(false);
  const tutRaceRef = useRef({ step: 0, last: 0 });
  const [isTouch] = useState(() => typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0));
  const [load, setLoad] = useState<{ label: string; cinematic: boolean } | null>(null);
  const cineVideoRef = useRef<HTMLVideoElement | null>(null);
  const loaderBarRef = useRef<HTMLElement | null>(null);
  const loaderCarRef = useRef<HTMLElement | null>(null);
  const loaderPctRef = useRef<HTMLElement | null>(null);
  const loaderStageRef = useRef<HTMLElement | null>(null);
  const firstReadyRef = useRef(true);
  const pendingLabelRef = useRef("CLUB CIRCUIT");
  const dataPctRef = useRef(1);
  const dataStartedRef = useRef(false);

  /* ---------------- gyroscope ---------------- */
  const [gyro] = useState(() => new Gyro());
  const [gyroTick, setGyroTick] = useState(0);
  const [gyroDead, setGyroDead] = useState(false);
  const [tiltOn, setTiltOn] = useState(false);
  const gyroBaseRef = useRef(0);
  const gyroSmoothRef = useRef(0);
  const gyroLastTickRef = useRef(0);
  const settingsOpenRef = useRef(false);
  settingsOpenRef.current = settingsOpen;
  const calibrateGyro = () => { gyroBaseRef.current = gyro.state.raw; gyroSmoothRef.current = 0; };
  const askSensor = () => { void gyro.requestPermission().then(() => calibrateGyro()); };

  useEffect(() => {
    if (dataStartedRef.current) return;
    dataStartedRef.current = true;
    isDataInstalled().then((ok) => {
      if (ok) return;
      dataPctRef.current = 0;
      const attempt = () =>
        installData((p) => { dataPctRef.current = p; }).then((good) => {
          if (!good) { dataPctRef.current = 0.02; window.setTimeout(attempt, 4000); }
        });
      attempt();
    });
  }, []);

  /* son de la vidéo d'intro : on tente le démutage direct (OK si un geste a déjà eu lieu),
   * sinon on attend la première interaction (l'autoplay avec son est bloqué sans geste) */
  useEffect(() => {
    if (!load?.cinematic) return;
    const v = cineVideoRef.current;
    if (!v) return;
    const unmute = () => {
      if (!v.muted) return;
      v.muted = false;
      const p = v.play();
      if (p) p.catch(() => { v.muted = true; });
    };
    unmute();
    if (!v.muted) return;
    const unlock = () => { unmute(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [load?.label, load?.cinematic]);

  const runLoader = (label: string, done: () => void, cinematic = false) => {
    setLoad({ label, cinematic });
    const t0 = performance.now();
    const dur = cinematic ? INTRO_MS : 3200;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const eTime = cinematic ? p * p * (3 - 2 * p) * 0.35 + p * 0.65 : 1 - Math.pow(1 - p, 3);
      const dp = cinematic ? dataPctRef.current : 1;
      const waiting = dp < 1;
      const e = waiting ? Math.min(eTime, 0.04 + dp * 0.96) : eTime;
      if (loaderBarRef.current) loaderBarRef.current.style.width = `${(e * 100).toFixed(1)}%`;
      if (loaderCarRef.current) loaderCarRef.current.style.left = `calc(${(e * 100).toFixed(1)}% - ${Math.round(Math.min(52, e * 52))}px)`;
      if (loaderPctRef.current) loaderPctRef.current.textContent = `${Math.round(e * 100)} %`;
      if (loaderStageRef.current && cinematic) {
        loaderStageRef.current.textContent =
          waiting && eTime > e ? `TÉLÉCHARGEMENT DES DONNÉES DU JEU… ${Math.round(dp * 100)} %`
          : e < 0.2 ? "INITIALISATION DU MOTEUR 3D…" : e < 0.42 ? "CHARGEMENT DES CIRCUITS…"
          : e < 0.64 ? "ASSEMBLAGE DES VOITURES…" : e < 0.86 ? "MISE EN GRILLE DES PILOTES…" : "FEUX DE DÉPART…";
      }
      if (p < 1 || waiting) requestAnimationFrame(tick);
      else window.setTimeout(() => { setLoad(null); done(); }, 260);
    };
    requestAnimationFrame(tick);
  };

  const update = (fn: (s: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = fn(prev);
      persistSave(next);
      return next;
    });
  };
  const patchSettings = (patch: Partial<Settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  useEffect(() => {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    const h = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && typeof el.closest === "function" && el.closest("button")) {
        try { navigator.vibrate(8); } catch { /* vibration indisponible */ }
      }
    };
    window.addEventListener("pointerdown", h, { capture: true });
    return () => window.removeEventListener("pointerdown", h, { capture: true });
  }, []);

  const game = () => apiRef.current as unknown as ReturnType<typeof createGame>;

  const pauseForTut = (name: Tut) => {
    tutPauseRef.current = true;
    setTut(name);
    game().pause();
  };
  const dismissTutPause = () => {
    if (!tutPauseRef.current) return;
    tutPauseRef.current = false;
    setTut(null);
    game().resume();
  };

  /* ---------------- moteur ---------------- */
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const api = createGame(mount, {
      onReady: (mp) => {
        setMapPath(mp);
        setReady(true);
        if (firstReadyRef.current) {
          firstReadyRef.current = false;
          runLoader(pendingLabelRef.current, () => {
            setPhase("home");
            setIntro(true);
            game().startIntro();
            if (!saveRef.current.tutorialDone) setTut("hello");
          }, true);
        }
      },
      onSession: () => undefined,
      onCountdown: (n) => {
        setCountdown(n);
        if (cdTimerRef.current !== null) window.clearTimeout(cdTimerRef.current);
        if (n === 0) cdTimerRef.current = window.setTimeout(() => { setCountdown(null); cdTimerRef.current = null; }, 950);
      },
      onGo: () => {
        setPhase("race");
        setGoFlash((k) => k + 1);
        try { if ("vibrate" in navigator) navigator.vibrate(80); } catch { /* silencieux */ }
      },
      onFlyover: (active) => { setFlyover(active); if (active) setCountdown(null); },
      onLap: (lap, last, _best, total) => {
        if (lap <= total && last !== null) setToast({ label: lap === total ? "DERNIER TOUR" : `TOUR ${String(lap).padStart(2, "0")}`, time: fmt(last) });
      },
      onFrame: (f: FrameData) => {
        if (speedRef.current) speedRef.current.textContent = String(Math.round(f.speedKmh));
        if (timerRef.current) timerRef.current.textContent = fmt(f.timerMs);
        if (bestRef.current) bestRef.current.textContent = fmt(f.bestMs);
        if (lapRef.current) lapRef.current.textContent = String(f.lap);
        if (posRef.current) posRef.current.textContent = String(f.position);
        if (gapAheadRef.current) gapAheadRef.current.textContent = f.gapAhead === null ? "—" : `▲ ${f.gapAhead.toFixed(1)}s`;
        if (gapBehindRef.current) gapBehindRef.current.textContent = f.gapBehind === null ? "—" : `▼ ${f.gapBehind.toFixed(1)}s`;
        if (nitroBarRef.current) {
          nitroBarRef.current.style.strokeDashoffset = String(Math.round((1 - f.nitro) * 1000) / 10);
          nitroBarRef.current.classList.toggle("active", f.nitroActive);
          nitroBarRef.current.classList.toggle("turbo", f.nitroTurbo);
        }
        if (nitroPctRef.current) nitroPctRef.current.textContent = `${Math.round(f.nitro * 100)}%`;
        if (dmgBarRef.current) {
          const integ = Math.max(0, 100 - f.damage);
          dmgBarRef.current.style.width = `${integ}%`;
          dmgBarRef.current.className = integ < 35 ? "crit" : integ < 65 ? "warn" : "";
        }
        if (vignetteRef.current) vignetteRef.current.style.opacity = String(Math.max(0, f.speed01 - 0.42) * 1.1);
        if (linesRef.current) {
          const on = saveRef.current.settings.blur;
          linesRef.current.style.opacity = on ? String(Math.min(1, Math.max(0, f.speed01 - 0.55) * 1.6 + (f.nitroActive ? 0.55 : 0))) : "0";
        }
        f.cars.forEach((c, i) => {
          const di = i === f.cars.length - 1 ? DOT_COLORS.length - 1 : i;
          const dot = mapDotsRef.current[di];
          if (dot) { dot.setAttribute("cx", c.x.toFixed(1)); dot.setAttribute("cy", c.y.toFixed(1)); }
        });
        setInRadar((prev) => (prev === f.inRadar ? prev : f.inRadar));
        const now = performance.now();
        if (now - aheadTickRef.current > 90) {
          aheadTickRef.current = now;
          setAhead(f.ahead);
          setTurn(f.turn.dir !== 0 && f.turn.dist < 150 ? f.turn : null);
        }
        /* tutoriel en course : trois pauses pédagogiques — avec secours temporels pour
           ne jamais rester bloqué si la condition géométrique n'arrive pas, et coupure
           dès que la ligne d'arrivée est franchie */
        const tr0 = tutRaceRef.current;
        if (!saveRef.current.tutorialDone && phaseRef.current === "race" && !tutPauseRef.current && !f.finished && f.speedKmh > 25) {
          if (tr0.step === 0 && ((f.turn.dir !== 0 && f.turn.dist < 75) || f.timerMs > tr0.last + 12000)) { tr0.step = 1; tr0.last = f.timerMs; pauseForTut("curve"); }
          else if (tr0.step === 1 && f.timerMs > tr0.last + 3000 && f.turn.sharp && f.turn.dist < 65) { tr0.step = 2; tr0.last = f.timerMs; pauseForTut("drift"); }
          else if (tr0.step === 1 && f.timerMs > tr0.last + 14000) { tr0.step = 2; tr0.last = f.timerMs; pauseForTut("drift"); }
          else if (tr0.step === 2 && ((f.timerMs > tr0.last + 4000 && (f.turn.dir === 0 || f.turn.dist > 130)) || f.timerMs > tr0.last + 14000)) { tr0.step = 3; pauseForTut("nitro"); }
        }
      },
      onWrongWay: (v) => setWrongWay(v),
      onRadar: (d) => {
        setRadar({ speed: d.speed, limit: d.limit });
        if (radarTimerRef.current !== null) window.clearTimeout(radarTimerRef.current);
        radarTimerRef.current = window.setTimeout(() => { setRadar(null); radarTimerRef.current = null; }, 2600);
      },
      onResults: (r) => { tutPauseRef.current = false; setResults(r); setPhase("finished"); if (!saveRef.current.tutorialDone) setTut("finish"); },
      onPauseChange: (p) => {
        if (tutPauseRef.current) return;
        if (p) setPhase((prev) => { if (prev === "race" || prev === "countdown") prePauseRef.current = prev; return "paused"; });
        else setPhase((prev) => (prev === "paused" ? prePauseRef.current : prev));
      },
    });
    apiRef.current = api as unknown as { [k: string]: unknown };
    const s = loadSave();
    const lv = Math.min(s.unlocked - 1, TOTAL_LEVELS - 1);
    loadedKeyRef.current = `${lv}|${s.selected}|${s.damage[s.selected] ?? 0}|${(s.upgrades[s.selected] ?? []).join(",")}|${s.paints[s.selected] ?? 0}`;
    pendingLabelRef.current = levelDef(lv).track.name;
    (api as ReturnType<typeof createGame>).loadLevel(levelDef(lv), paintedCar(upgradedCar(carById(s.selected), s.upgrades[s.selected]), s.paints[s.selected]), s.damage[s.selected] ?? 0);
    return () => { (api as ReturnType<typeof createGame>).dispose(); apiRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { phaseRef.current = phase; }, [phase]);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallPromptEvent); };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(null), 2800); return () => window.clearTimeout(id); }, [toast]);
  useEffect(() => { if (!msg) return; const id = window.setTimeout(() => setMsg(null), 2600); return () => window.clearTimeout(id); }, [msg]);
  useEffect(() => { if (!hint) return; const id = window.setTimeout(() => setHint(null), 6500); return () => window.clearTimeout(id); }, [hint]);

  /* touches + / - / M */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = saveRef.current.settings;
      if (e.code === "Equal" || e.code === "NumpadAdd") { const v = Math.min(1, st.sound + 0.1); patchSettings({ sound: v }); setMsg(`${tr(st.lang, "sound")} ${Math.round(v * 100)} %`); }
      else if (e.code === "Minus" || e.code === "NumpadSubtract") { const v = Math.max(0, st.sound - 0.1); patchSettings({ sound: v }); setMsg(`${tr(st.lang, "sound")} ${Math.round(v * 100)} %`); }
      else if (e.code === "KeyM") { const v = st.music > 0 ? 0 : 0.8; patchSettings({ music: v }); setMsg(`${tr(st.lang, "music")} ${v > 0 ? tr(st.lang, "on") : tr(st.lang, "off")}`); }
      else if (e.code === "Escape") { setSettingsOpen(false); setDailyOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* réglages -> moteur */
  const st = save.settings;
  useEffect(() => {
    if (!ready) return;
    const g = game();
    g.setMusicLevel(st.music);
    g.setMusic(st.music > 0);
    g.setVolume(st.sound);
    g.setSound(st.sound > 0);
    g.setOptions({ camera: st.camera, quality: st.quality, autoSteer: save.touchMode === "auto" });
  }, [ready, st.music, st.sound, st.camera, st.quality, save.touchMode]);

  /* l'autoplay audio exige un geste utilisateur : la musique (menu + intro) démarre à la première interaction */
  useEffect(() => {
    if (!ready) return;
    let done = false;
    const kick = () => {
      if (done) return;
      done = true;
      try { game().ensureAudio(); } catch { /* audio indisponible */ }
      window.removeEventListener("pointerdown", kick, true);
      window.removeEventListener("keydown", kick, true);
    };
    window.addEventListener("pointerdown", kick, { capture: true });
    window.addEventListener("keydown", kick, { capture: true });
    return () => { window.removeEventListener("pointerdown", kick, true); window.removeEventListener("keydown", kick, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    if (phase === "countdown" && isTouch) {
      calibrateGyro();
      if (saveRef.current.touchMode === "gyro") {
        setGyroDead(false);
        window.setTimeout(() => {
          if (!gyro.state.seen && phaseRef.current !== "home") { setGyroDead(true); setMsg(tr(saveRef.current.settings.lang, "gyroFallback")); }
        }, 1500);
      }
    }
    if (phase !== "race" && phase !== "countdown") game().setSteer(save.touchMode === "gyro" && isTouch ? null : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, ready]);

  /* mobile : accélération auto + pilotage */
  useEffect(() => {
    if (!ready || !isTouch) return;
    game().setMobile(true);
    const useGyro = save.touchMode === "gyro";
    if (!useGyro && !settingsOpen) { gyro.stop(); setTiltOn(false); game().setSteer(null); return; }
    gyro.start(() => {
      setTiltOn(true);
      setGyroDead(false);
      const now = performance.now();
      if (settingsOpenRef.current && now - gyroLastTickRef.current > 70) { gyroLastTickRef.current = now; setGyroTick((n) => n + 1); }
      if (saveRef.current.touchMode !== "gyro") return;
      if (phaseRef.current !== "race" && phaseRef.current !== "countdown") return;
      const GMAX = 0.32 / Math.max(0.2, saveRef.current.settings.tiltSens); // plus la sensibilité est basse, plus il faut incliner
      let v = (gyro.state.raw - gyroBaseRef.current) / GMAX;
      v = Math.max(-1, Math.min(1, v));
      const dz = 0.05;
      v = Math.abs(v) < dz ? 0 : Math.sign(v) * ((Math.abs(v) - dz) / (1 - dz));
      gyroSmoothRef.current += (v - gyroSmoothRef.current) * 0.55;
      game().setSteer(gyroSmoothRef.current);
    });
    if (!useGyro) game().setSteer(null);
    return () => { gyro.stop(); game().setSteer(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, isTouch, save.touchMode, settingsOpen]);

  /* showroom : la voiture sélectionnée tourne derrière l'accueil */
  const viewCar = carById(viewId);
  const viewPaintShown = previewPaint && previewPaint.carId === viewId ? previewPaint.idx : (save.paints[viewId] ?? 0);
  useEffect(() => {
    if (ready && (phase === "home" || phase === "career" || phase === "detail")) game().showroom(paintedCar(viewCar, viewPaintShown));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, phase, viewId, viewPaintShown]);

  const ensureLoaded = (lv: number, force = false) => {
    const dmg = save.damage[save.selected] ?? 0;
    const key = `${lv}|${save.selected}|${dmg}|${(save.upgrades[save.selected] ?? []).join(",")}|${save.paints[save.selected] ?? 0}`;
    if (force || loadedKeyRef.current !== key) {
      game().loadLevel(levelDef(lv), paintedCar(upgradedCar(carById(save.selected), save.upgrades[save.selected]), save.paints[save.selected]), dmg);
      loadedKeyRef.current = key;
    }
  };

  const launch = (lv: number) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    if ((saveRef.current.damage[saveRef.current.selected] ?? 0) >= DAMAGE_BLOCK) { setMsg(tr(saveRef.current.settings.lang, "needRepair")); setResults(null); setPhase("detail"); return; }
    if (isTouch) {
      try { (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape").catch(() => undefined); } catch { /* non supporté */ }
      askSensor();
    }
    tutRaceRef.current = { step: 0, last: 0 };
    tutPauseRef.current = false;
    setResults(null); setToast(null); setRadar(null); setTurn(null); setAhead([]);
    setLevel(lv);
    setPhase("raceload");
    ensureLoaded(lv, true);
    if (tutRef.current === "race" || tutRef.current === "curve" || tutRef.current === "drift" || tutRef.current === "nitro") setTut(null);
    runLoader(levelDef(lv).track.name, () => { setPhase("countdown"); game().startRaceFlyover(); });
  };

  const goHome = () => {
    setResults(null); setToast(null); setCountdown(null);
    setFlyover(false);
    setPhase("home");
    game().closeGuide();
    game().toMenu();
    ensureLoaded(level);
  };

  const skipTutorial = () => {
    if (tutPauseRef.current) dismissTutPause();
    update((s) => ({ ...s, tutorialDone: true }));
    setTut(null);
  };

  /* ---------------- résultats ---------------- */
  const selectedCar = carById(save.selected);
  const startStarsRef = useRef(0);
  const starsEarned = results ? (results.wrecked ? 0 : starsForRace(results.position, level)) : 0;
  const replayRate = startStarsRef.current >= 3 ? REPLAY_RATE : 1; // déjà 3★ : 5 % du gain
  const gross = results ? Math.round((results.wrecked ? 0 : payoutFor(results.position, level) + starsEarned * 20) * replayRate) : 0;
  const fineTotal = results?.fines ?? 0;
  const net = Math.max(0, gross - fineTotal);
  const resultsAppliedRef = useRef(false);
  useEffect(() => { if (phase === "countdown") startStarsRef.current = saveRef.current.stars[level] ?? 0; }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase === "finished" && results && !resultsAppliedRef.current) {
      resultsAppliedRef.current = true;
      const prevBest = saveRef.current.bestMs[level] ?? 0;
      /* le banner ne s'allume que si un record existait déjà ET a été battu :
         le temps affiché est le temps TOTAL (même métrique que le record du circuit) */
      const beaten = !results.wrecked && !!results.totalMs && prevBest > 0 && results.totalMs < prevBest;
      setRecordFlash(beaten);
      setRecordPrev(beaten ? prevBest : 0);
      update((s) => {
        const stars = [...s.stars];
        const bestPos = [...s.bestPos];
        const bestMs = [...s.bestMs];
        stars[level] = Math.max(stars[level], starsEarned);
        bestPos[level] = bestPos[level] === 0 ? results.position : Math.min(bestPos[level], results.position);
        if (results.totalMs && results.position <= PILOTS) bestMs[level] = bestMs[level] === 0 ? results.totalMs : Math.min(bestMs[level], results.totalMs);
        const unlocked = !results.wrecked && results.position <= (isBoss(level) ? 1 : 3) ? Math.max(s.unlocked, Math.min(TOTAL_LEVELS, level + 2)) : s.unlocked;
        const damage = { ...s.damage, [selectedCar.id]: results.damage };
        const bossWin = !results.wrecked && results.position === 1 && isBoss(level); // 💎 rare : battre un boss
        const firstThree = starsEarned >= 3 && (s.stars[level] ?? 0) < 3; // 💎 rare : premier 3★ sur ce circuit
        return { ...s, credits: s.credits + net, gems: s.gems + (bossWin ? 1 : 0) + (firstThree ? 1 : 0), stars, bestPos, bestMs, unlocked, damage };
      });
    }
    if (phase !== "finished") {
      resultsAppliedRef.current = false;
      setRecordFlash(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, results]);

  /* classement vivant : après l'arrivée, les IA continuent et leurs temps s'affichent
     dès qu'elles franchissent la ligne (le panneau se met à jour tout seul) */
  useEffect(() => {
    if (phase !== "finished") return;
    const iv = window.setInterval(() => {
      try { setResults(game().getResults()); } catch { /* moteur démonté : ignore */ }
    }, 700);
    return () => window.clearInterval(iv);
  }, [phase]);

  const totalStars = save.stars.reduce((a, b) => a + b, 0);
  const trackNow = levelDef(level).track;
  const dailyInfo = dailyState(save.daily);
  const hudVisible = phase === "countdown" || phase === "race" || phase === "paused" || phase === "finished";
  const lightsOn = countdown === 3 ? 2 : countdown === 2 ? 4 : countdown === 1 ? 5 : 0;

  const claimDaily = () => {
    const ds = dailyState(save.daily);
    if (!ds.claimable) return;
    update((s) => ({ ...s, credits: s.credits + DAILY_REWARDS[ds.day], daily: { last: todayKey(), streak: ds.streak + 1 } }));
  };

  const redeemFails = useRef({ n: 0, until: 0 });
  const redeem = (raw: string): string => {
    const code = raw.trim().toUpperCase();
    const now = Date.now();
    if (now < redeemFails.current.until) return t("redeemWait", { n: Math.ceil((redeemFails.current.until - now) / 1000) });
    const v = redeemValue(code);
    if (v === undefined) {
      redeemFails.current.n += 1;
      if (redeemFails.current.n >= 5) redeemFails.current = { n: 0, until: now + 60000 }; // 5 essais ratés : pause d'une minute
      return t("redeemBad");
    }
    redeemFails.current.n = 0;
    if (save.redeemed.includes(code)) return t("redeemUsed");
    update((s) => ({ ...s, credits: s.credits + v, redeemed: [...s.redeemed, code] }));
    return t("redeemOk", { n: v });
  };

  const claimChapter = (series: number, m: number) => {
    const key = `${series}:${m}`;
    update((s) => {
      if (s.chapters.includes(key)) return s;
      const got = s.stars.slice(SERIES[series].from, SERIES[series].to + 1).reduce((x, y) => x + y, 0);
      if (got < m) return s;
      return { ...s, credits: s.credits + chapterReward(series, m), chapters: [...s.chapters, key] };
    });
  };
  const eraseAll = () => { eraseSave(); window.location.reload(); };

  const setMode = (m: SaveData["touchMode"]) => { if (m === "gyro") askSensor(); update((s) => ({ ...s, touchMode: m })); setGyroDead(false); };

  /* ---------------- accueil / showroom ---------------- */
  const classCars = CARS.filter((c) => carClass(c) === classTab);
  const owned = save.owned.includes(viewCar.id);
  const avail = save.unlocked >= viewCar.unlockLevel;
  const carDmg = save.damage[viewCar.id] ?? 0;
  const carDmgSel = save.damage[save.selected] ?? 0;
  const viewUp = upgradedCar(viewCar, save.upgrades[viewCar.id]);
  const nav = (d: number) => {
    const list = classCars.length ? classCars : CARS;
    const i = Math.max(0, list.findIndex((c) => c.id === viewId));
    setPreviewPaint(null);
    setViewId(list[(i + d + list.length) % list.length].id);
  };
  const pickClass = (k: number) => {
    setClassTab(k);
    const first = CARS.find((c) => carClass(c) === k);
    if (first) { setPreviewPaint(null); setViewId(first.id); }
  };
  const buyOrSelect = () => {
    if (owned) update((s) => ({ ...s, selected: viewCar.id }));
    else if (avail && save.credits >= viewCar.price) update((s) => ({ ...s, credits: s.credits - viewCar.price, owned: [...s.owned, viewCar.id], selected: viewCar.id }));
  };

  const openCareer = () => {
    if (tutRef.current === "career") setTut("tile");
    setSeriesTab(seriesOfLevel(Math.min(level, TOTAL_LEVELS - 1)));
    setPhase("career");
  };
  const openDetail = (i: number) => {
    setLevel(i);
    ensureLoaded(i);
    if (tutRef.current === "tile") setTut("race");
    setPhase("detail");
  };

  const nextAfter = () => {
    if (!saveRef.current.tutorialDone) {
      update((s) => ({ ...s, tutorialDone: true }));
      setTut("other");
      window.setTimeout(() => setTut(null), 5000);
      goHome();
      return;
    }
    const nl = level + 1;
    if (results && !results.wrecked && results.position <= (isBoss(level) ? 1 : 3) && nl < TOTAL_LEVELS && seriesOpen(seriesOfLevel(nl), totalStars + starsEarned, nl + 1)) launch(nl);
    else { goHome(); setPhase("career"); }
  };

  const lastRivalScore = (i: number) => 280 + level * 22 + i * 31;
  const hl = (name: Tut) => (tut === name ? " tut-hl" : "");

  const Bubble = ({ text, extra, pose, children }: { text: string; extra?: string; pose?: CoachPose; children?: ReactNode }) => (
    <div className="tut-bubble"><Coach pose={pose} /><div><p>{text}</p>{extra && <small>{extra}</small>}{children}</div></div>
  );

  return (
    <div className={`game-shell${isTouch ? " touch-ui" : ""}${save.settings.colorSafe ? " cb" : ""}`}>
      <div id="viewport" ref={mountRef} aria-label="Vue 3D du circuit">
        <div className="speed-vignette" ref={vignetteRef} aria-hidden="true" />
        <div className="speedlines" ref={linesRef} aria-hidden="true" />

        {intro && phase === "home" && (
          <div className={`intro2${introGo ? " go" : ""}`} onPointerDown={() => { setIntro(false); game().endIntro(); }} aria-hidden="true">
            <i className="i2-beam b1" /><i className="i2-beam b2" /><i className="i2-beam b3" />
            <i className="i2-speed" aria-hidden="true" />
            <i className="i2-slash" />
            <div className="i2-logo">
              <div className="i2-word">{"APEX".split("").map((ch, k) => <b key={k} style={{ animationDelay: `${0.35 + k * 0.12}s` }}>{ch}</b>)}</div>
              <span className="i2-sub">OVERDRIVE</span>
              <i className="i2-line" />
            </div>
            <i className="i2-car" aria-hidden="true">
              <svg viewBox="0 0 64 26">
                <path d="M3 17 L9 11 L20 9 L28 4 L44 4 L53 10 L61 13 L61 17 Z" fill="#e10600" />
                <path d="M28 5 L42 5 L48 9 L26 9 Z" fill="#0d1117" />
                <circle cx="16" cy="18" r="5.5" fill="#111318" /><circle cx="16" cy="18" r="2.2" fill="#9aa0a8" />
                <circle cx="48" cy="18" r="5.5" fill="#111318" /><circle cx="48" cy="18" r="2.2" fill="#9aa0a8" />
              </svg>
            </i>
            <div className="i2-stats">{t("introTag")}</div>
            <span className="i2-skip">{t("tapSkip")}</span>
            <i className="i2-flash" />
          </div>
        )}

        {(phase === "loading" || (load && load.cinematic)) && (
          <div className="loader cinematic">
            <video className="cine-video" src="./video/intro.mp4" ref={cineVideoRef} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
            <i className="cine-scrim" aria-hidden="true" />
            <i className="cine-bar top" aria-hidden="true" />
            <i className="cine-bar bottom" aria-hidden="true" />
            <i className="cine-streaks" aria-hidden="true" />
            <div className="cine-brand" aria-hidden="true"><b>APEX</b><span>OVERDRIVE</span></div>
            <div className="loader-dock">
              <div className="loader-title">
                <div className="eyebrow"><span className="eyebrow-line" /> PRÉPARATION DE LA SESSION</div>
                <h3>{load?.label ?? "CLUB CIRCUIT"}</h3>
              </div>
              <div className="loader-status">
                <span ref={loaderStageRef}>INITIALISATION…</span>
                <strong ref={loaderPctRef}>0 %</strong>
              </div>
              <div className="loader-road">
                <i ref={loaderBarRef} />
                <em ref={loaderCarRef}><CarSide /></em>
              </div>
            </div>
          </div>
        )}

        {/* ---------- chargement de course : tableau des adversaires ---------- */}
        {phase === "raceload" && (
          <div className="raceload">
            <div className="rl-brand" aria-hidden="true"><b>APEX</b> <span>OVERDRIVE</span></div>
            <div className="rl-head">
              <div><small>{t("level")} {level + 1}</small><h2>{trackNow.name}</h2></div>
              <div className="rl-pct"><span ref={loaderStageRef} hidden /></div>
            </div>
            <div className="rl-body">
              <table className="rl-table">
                <thead><tr><th>#</th><th>{t("pilot")}</th><th>{t("score")}</th></tr></thead>
                <tbody>
                  {RIVALS.map((r, i) => (
                    <tr key={r.name}><td>{i + 1}</td><td><i style={{ background: r.css }} />{r.name}</td><td>{lastRivalScore(i)}</td></tr>
                  ))}
                  <tr className="you"><td>{PILOTS}</td><td><i style={{ background: "#ff2b33" }} />{selectedCar.name}</td><td>{carScore(selectedCar)}</td></tr>
                </tbody>
              </table>
              <div className="rl-side">
                <MiniMap path={mapPath} />
                <p className="rl-tip"><b>{t("tip")}</b> {TIPS[level % TIPS.length]}</p>
              </div>
            </div>
            <div className="rl-dock">
              <strong className="rl-bigpct" ref={loaderPctRef}>0 %</strong>
              <div className="rl-road"><i ref={loaderBarRef} /><em ref={loaderCarRef}><CarSide /></em></div>
            </div>
          </div>
        )}

        {/* ---------- ACCUEIL (showroom) ---------- */}
        {phase === "home" && (
          <section className="home">
            {homeMode === "garage" && <button className="mode-back" onClick={() => setHomeMode("menu")} aria-label={t("back")}>‹ {t("back")}</button>}
            <header className="topbar">
              <div className="tb-left">
                <span className="chip-cur"><b>₵</b><b key={save.credits} className="cur-val">{save.credits.toLocaleString("fr-FR")}</b></span>
                <span className="chip-cur"><Star on /><b key={totalStars} className="cur-val">{totalStars}</b></span>
                <button className="chip-cur clickable" onClick={() => setHomeMode("garage")} aria-label={t("garage")}><Icon name="gem" /> <b key={save.gems} className="cur-val">{save.gems}</b></button>
              </div>
              <div className="tb-right">
                {(installEvt || (isIOS && !isStandalone)) && <button className="round" aria-label={t("install")} onClick={() => { if (installEvt) { const e = installEvt; setInstallEvt(null); void e.prompt(); } else setHint(t("installIos")); }}>⤓</button>}
                <button className="round gift" aria-label={t("daily")} onClick={() => setDailyOpen(true)}><Icon name="gift" />{dailyInfo.claimable && <i className="dot" />}</button>
                <button className="round" aria-label={t("settings")} onClick={() => setSettingsOpen(true)}><Icon name="gear" /></button>
              </div>
            </header>

            {homeMode === "menu" && (
              <nav className="mode-menu" aria-label={t("modes")}>
                <button className={`primary${hl("career")}`} onClick={openCareer}><span><Icon name="flag" /> {t("career")}</span><small>{t("modeCareerSub")}</small>{tut === "career" && <Hand />}</button>
                <button onClick={() => setHomeMode("garage")}><span><Icon name="wrench" /> {t("garage")}</span><small>{t("modeGarageSub")}</small></button>
                <button onClick={() => setMsg(t("pvpLocked"))}><span><Icon name="lock" /> {t("pvp")}</span><small>{t("modePvpSub")}</small></button>
              </nav>
            )}

            {homeMode === "garage" && (
              <>
                <nav className="class-tabs" aria-label="Classes">
                  {CLASS_LETTERS.map((L, k) => {
                    const has = CARS.some((c) => carClass(c) === k);
                    return <button key={L} disabled={!has} className={k === classTab ? "on" : ""} onClick={() => pickClass(k)}>{L}</button>;
                  })}
                </nav>

                <button className="arrow l" aria-label="←" onClick={() => nav(-1)}>‹</button>
                <button className="arrow r" aria-label="→" onClick={() => nav(1)}>›</button>
              </>
            )}

            {homeMode === "garage" ? (
            <aside className="car-card">
              <h2>{viewCar.name}</h2>
              <div className="bars">
                <span><label>{t("speed")}</label><i><b style={{ width: `${clamp01((viewUp.topSpeed - 70) / 24) * 100}%` }} /></i></span>
                <span><label>{t("accel")}</label><i><b style={{ width: `${clamp01((viewUp.accel - 1) / 0.36) * 100}%` }} /></i></span>
                <span><label>{t("grip")}</label><i><b style={{ width: `${clamp01((viewUp.grip - 1) / 0.26) * 100}%` }} /></i></span>
              </div>
              <div className="score-line">{t("score")} <b>{carScore(viewUp)}</b> · {CLASS_LETTERS[carClass(viewCar)]}</div>
              <div className="score-line"><small>{t("classNeed")} {CLASS_GATE[carClass(viewCar)]}</small></div>
              {owned && carDmg > 0 && (
                <button className="cta-s" disabled={save.credits < repairCost(carDmg)} onClick={() => update((s) => ({ ...s, credits: s.credits - repairCost(carDmg), damage: { ...s.damage, [viewCar.id]: 0 } }))}>
                  🔧 {t("repair")} ₵{repairCost(carDmg).toLocaleString("fr-FR")}
                </button>
              )}
              {owned && avail && <button className="cta-s" onClick={() => setUpgOpen(true)}>⚙ {t("upgrade")}</button>}
              {!avail ? (
                <div className="lock-line">🔒 {t("unlockAt", { n: viewCar.unlockLevel })}</div>
              ) : owned ? (
                <button className={`cta-s ${save.selected === viewCar.id ? "on" : ""}`} onClick={buyOrSelect}>{save.selected === viewCar.id ? `✓ ${t("selected")}` : t("select")}</button>
              ) : (
                <button className="cta-s buy" disabled={save.credits < viewCar.price} onClick={buyOrSelect}>{t("buy")} ₵{viewCar.price.toLocaleString("fr-FR")}</button>
              )}
            </aside>
            ) : (
              <aside className="car-card mini">
                <h2>{viewCar.name}</h2>
                <div className="score-line">{t("score")} <b>{carScore(viewUp)}</b> · {CLASS_LETTERS[carClass(viewCar)]}</div>
              </aside>
            )}

            {upgOpen && (
              <div className="modal-back" onPointerDown={(e) => { if (e.target === e.currentTarget) { setPreviewPaint(null); setUpgOpen(false); } }}>
                <section className="win upg-win" role="dialog" aria-modal="true">
                  <header className="win-head">
                    <h2>{viewCar.name}</h2>
                    <span className="chip-cur"><b>₵</b>{save.credits.toLocaleString("fr-FR")}</span>
                    <span className="chip-cur">💎 {save.gems}</span>
                    <button className="win-back" onClick={() => { setPreviewPaint(null); setUpgOpen(false); }} aria-label={t("back")}>✕</button>
                  </header>
                  <div className="upg-body">
                    <div className="paint-row" role="radiogroup" aria-label={t("paint")}>
                      <strong>{t("paint")}</strong>
                      <div className="swatches">
                        <button role="radio" aria-checked={!(save.paints[viewCar.id] ?? 0) && !previewPaint} className={`sw sw-default ${!(save.paints[viewCar.id] ?? 0) && !previewPaint ? "on" : ""}`} title={t("paintDefault")} aria-label={t("paintDefault")} style={{ background: viewCar.paintCss }}
                          onClick={() => { setPreviewPaint(null); update((s) => ({ ...s, paints: { ...s.paints, [viewCar.id]: 0 } })); }}><small>★</small></button>
                        {PAINTS.map((pt, pi) => {
                          const ownedPaint = save.paintsOwned.includes(pi + 1);
                          const curPaint = (save.paints[viewCar.id] ?? 0) === pi + 1;
                          const previewing = previewPaint?.carId === viewCar.id && previewPaint.idx === pi + 1;
                          return (
                            <button key={pt.css} role="radio" aria-checked={curPaint || previewing} aria-label={pt.name} title={ownedPaint ? pt.name : `${pt.name} · 💎${PAINT_COST_GEMS}`} className={`sw ${previewing ? "preview" : curPaint ? "on" : ""}`} style={{ background: pt.css }}
                              onClick={() => {
                                if (ownedPaint) { setPreviewPaint(null); update((s) => ({ ...s, paints: { ...s.paints, [viewCar.id]: pi + 1 } })); return; }
                                if (previewing) { setPreviewPaint(null); return; }
                                setPreviewPaint({ carId: viewCar.id, idx: pi + 1 });
                              }} />
                          );
                        })}
                      </div>
                      {previewPaint && previewPaint.carId === viewCar.id && !save.paintsOwned.includes(previewPaint.idx) && (
                        <div className="paint-preview-bar">
                          <span className="preview-note">{t("paintPreview")}</span>
                          <button className="cta-s buy" disabled={save.gems < PAINT_COST_GEMS} onClick={() => {
                            if (save.gems < PAINT_COST_GEMS) { setHint(tr(save.settings.lang, "needGem")); return; }
                            const idx = previewPaint.idx;
                            setPreviewPaint(null);
                            update((s) => ({ ...s, gems: s.gems - PAINT_COST_GEMS, paintsOwned: [...s.paintsOwned, idx], paints: { ...s.paints, [viewCar.id]: idx } }));
                          }}>{t("paintBuy")} 💎{PAINT_COST_GEMS}</button>
                          <button className="cta-s" onClick={() => setPreviewPaint(null)}>{t("paintCancel")}</button>
                        </div>
                      )}
                    </div>
                    {UPG_KEYS.map((k, ki) => {
                      const lvl = (save.upgrades[viewCar.id] ?? [0, 0, 0])[ki] ?? 0;
                      const cost = upgradeCost(viewCar, lvl);
                      const maxed = lvl >= UPG_MAX;
                      const name = t(k === "motor" ? "upgMotor" : k === "tires" ? "upgTires" : "upgAero");
                      return (
                        <div className="upg-row" key={k}>
                          <strong>{name}</strong>
                          <span className="pips">{Array.from({ length: UPG_MAX }, (_, p) => <i key={p} className={p < lvl ? "on" : ""} />)}</span>
                          <button className="cta-s" disabled={maxed || save.credits < cost} onClick={() => update((s) => {
                            const cur = [...(s.upgrades[viewCar.id] ?? [0, 0, 0])];
                            cur[ki] = (cur[ki] ?? 0) + 1;
                            return { ...s, credits: s.credits - cost, upgrades: { ...s.upgrades, [viewCar.id]: cur } };
                          })}>{maxed ? t("upgMax") : `₵${cost.toLocaleString("fr-FR")}`}</button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

          </section>
        )}

        {/* ---------- CARRIÈRE (fenêtre propre) ---------- */}
        {(phase === "career" || phase === "detail") && (
          <div className="modal-back career-back">
            <section className="win career-win" role="dialog" aria-modal="true">
              <header className="win-head">
                <button className="win-back" onClick={goHome} aria-label={t("back")}>‹</button>
                <h2>{t("career")}</h2>
                <div className="career-prog" aria-hidden="true">
                  <em><i style={{ width: `${Math.round((save.bestPos.filter((p) => p > 0).length / TOTAL_LEVELS) * 100)}%` }} /></em>
                  <span>{t("careerDone", { n: save.bestPos.filter((p) => p > 0).length, m: TOTAL_LEVELS })}</span>
                </div>
                <span className="chip-cur"><Star on />{totalStars}</span>
                <span className="chip-cur"><b>₵</b>{save.credits.toLocaleString("fr-FR")}</span>
              </header>
              <nav className="series-tabs">
                {SERIES.map((s, i) => {
                  const open = seriesOpen(i, totalStars, save.unlocked);
                  return (
                    <button key={s.id} className={`${i === seriesTab ? "on" : ""} ${open ? "" : "lockd"}`} onClick={() => setSeriesTab(i)}>
                      {!open && <span>🔒</span>}{t(`series_${s.id}`)}
                    </button>
                  );
                })}
              </nav>
              <div className="star-rule"><Star on /> {totalStars} · {t("starRule")}</div>
              {(() => {
                const sv = SERIES[seriesTab];
                const got = save.stars.slice(sv.from, sv.to + 1).reduce((x, y) => x + y, 0);
                return (
                  <div className="chapter-bar">
                    <strong>{t("chapter")} {seriesTab + 1} · <Star on /> {got}/30</strong>
                    <div className="ch-track" role="progressbar" aria-valuemin={0} aria-valuemax={30} aria-valuenow={got}>
                      <i style={{ width: `${(got / 30) * 100}%` }} />
                      {CHAPTER_MILESTONES.map((m) => {
                        const done = save.chapters.includes(`${seriesTab}:${m}`);
                        const ready = got >= m && !done;
                        return (
                          <button key={m} className={`ch-ms ${done ? "done" : ""} ${ready ? "ready" : ""}`} style={{ left: `${(m / 30) * 100}%` }} disabled={!ready} onClick={() => claimChapter(seriesTab, m)}
                            aria-label={`${m} ★ : ₵${chapterReward(seriesTab, m)}`}>
                            <small>{m}★</small><b>{done ? "✓" : `₵${chapterReward(seriesTab, m).toLocaleString("fr-FR")}`}</b>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
              <div className="series-body">
                <div className="tiles">
                  {Array.from({ length: SERIES[seriesTab].to - SERIES[seriesTab].from + 1 }, (_, k) => {
                    const i = SERIES[seriesTab].from + k;
                    const ld = levelDef(i);
                    const locked = i >= save.unlocked;
                    const stv = save.stars[i];
                    const first = k === 0;
                    return (
                      <button key={i} disabled={locked} className={`tile d${ld.track.difficulty} ${i === level ? "sel" : ""}${ld.boss ? " boss" : ""}${first ? hl("tile") : ""}`} onClick={() => openDetail(i)}>
                        <em>{i + 1}</em>
                        <small>{ld.track.name}</small>
                        <span className="tstars"><Star on={stv >= 1} /><Star on={stv >= 2} /><Star on={stv >= 3} /></span>
                        {ld.boss && <b className="boss-tag">{t("boss")}</b>}
                        {locked && <u>🔒</u>}
                        {first && tut === "tile" && <Hand />}
                      </button>
                    );
                  })}
                </div>
                {!seriesOpen(seriesTab, totalStars, save.unlocked) && (
                  <div className="series-lock">
                    <b>🔒</b>
                    <strong>{t("starsReq")}</strong>
                    <span className={`req ${totalStars >= SERIES[seriesTab].stars ? "ok" : "ko"}`}>{totalStars >= SERIES[seriesTab].stars ? "✔" : "✘"} <Star on /> {totalStars} / {SERIES[seriesTab].stars}</span>
                    <span className={`req ${save.unlocked > SERIES[seriesTab].from ? "ok" : "ko"}`}>{save.unlocked > SERIES[seriesTab].from ? "✔" : "✘"} {t("needLevel")}</span>
                    {totalStars < SERIES[seriesTab].stars && <em>{t("starsMissing", { n: SERIES[seriesTab].stars - totalStars })}</em>}
                    <small>{t("starRule")}<br />{t("starHelp")}</small>
                  </div>
                )}
              </div>
            </section>

            {phase === "detail" && (
              <div className="modal-back detail-back" onPointerDown={(e) => { if (e.target === e.currentTarget && tut !== "race") setPhase("career"); }}>
                <section className="win detail-win" role="dialog" aria-modal="true">
                  <header className="win-head">
                    <h2>{trackNow.name} <small>{t("level")} {level + 1}</small></h2>
                    <button className="win-x" onClick={() => setPhase("career")} aria-label={t("close")}>×</button>
                  </header>
                  <div className="detail-body">
                    <div className="detail-l">
                      <div className="mode-pill">{t("classic")} · {levelDef(level).laps} {t("laps")}</div>
                      <div className="rew-title">{t("rewards")}</div>
                      <div className="rew-row">
                        {([3, 2, 1] as const).map((p) => (
                          <div key={p} className={`rew p${p}`}><small>{p === 3 ? "3e" : p === 2 ? "2e" : "1er"}</small><b>₵ {rewardFor(p, level).toLocaleString("fr-FR")}</b><span>{Array.from({ length: starsForPosition(p) }, (_, k) => <Star key={k} on />)}</span></div>
                        ))}
                      </div>
                      <div className="best-line">{t("best")} <b>{fmt(save.bestMs[level] || null)}</b></div>
                    </div>
                    <div className="detail-r"><MiniMap path={mapPath} /></div>
                  </div>
                  <footer className="detail-foot">
                    <div className="car-strip"><b>{selectedCar.name}</b><span>{t("score")} {carScore(selectedCar)}</span>{(save.damage[selectedCar.id] ?? 0) > 0 && <em>{t("repairQ")} {100 - (save.damage[selectedCar.id] ?? 0)} %</em>}</div>
                    {carDmgSel > 0 && <button className="cta-s" disabled={save.credits < repairCost(carDmgSel)} onClick={() => update((s) => ({ ...s, credits: s.credits - repairCost(carDmgSel), damage: { ...s.damage, [selectedCar.id]: 0 } }))}>🔧 {t("repair")} ₵{repairCost(carDmgSel).toLocaleString("fr-FR")}</button>}
                    <button className={`cta big${hl("race")}`} disabled={carDmgSel >= DAMAGE_BLOCK} onClick={() => launch(level)}>{carDmgSel >= DAMAGE_BLOCK ? t("needRepairShort") : isBoss(level) ? t("bossDuel") : t("racing")}{tut === "race" && <Hand />}</button>
                  </footer>
                </section>
              </div>
            )}
          </div>
        )}

        {/* ---------- HUD ---------- */}
        {hudVisible && (
          <div className={`hud2${save.settings.hudCompact ? " compact" : ""}`}>
            <div className="h2-tl">
              {(phase === "race" || phase === "countdown") && (
                <button className="h2-pause" aria-label={t("pause")} onPointerDown={(e) => { e.preventDefault(); game().pause(); }}><i /><i /></button>
              )}
              {(phase === "race" || phase === "countdown") && (
                <button className="h2-pause h2-gear" aria-label={t("settings")} onPointerDown={(e) => { e.preventDefault(); game().pause(); setSettingsOpen(true); }}>⚙</button>
              )}
              <div className="h2-pos"><small>{t("position")}</small><strong><span ref={posRef}>8</span><i>/{PILOTS}</i></strong></div>
              <div className="h2-pos"><small>{t("lap")}</small><strong><span ref={lapRef}>1</span><i>/{levelDef(level).laps}</i></strong></div>
            </div>
            <div className="h2-nitro" aria-hidden="true">
              <svg viewBox="0 0 280 54" className="nitro-arc">
                <path className="na-track" d="M 10 6 Q 140 50 270 6" pathLength="100" />
                <path ref={nitroBarRef as unknown as Ref<SVGPathElement>} className="na-fill" d="M 10 6 Q 140 50 270 6" pathLength="100" strokeDasharray="100" strokeDashoffset="0" />
                <g className="na-ticks"><circle cx="75" cy="22.5" r="2.4" /><circle cx="140" cy="28" r="2.4" /><circle cx="205" cy="22.5" r="2.4" /></g>
                <text x="140" y="46" textAnchor="middle" className="na-label">NITRO <tspan ref={nitroPctRef as unknown as Ref<SVGTSpanElement>}>100%</tspan></text>
              </svg>
            </div>
            <div className="h2-top">
              <RoadGlyph pts={ahead} />
              {turn && phase === "race" && <TurnSign dir={turn.dir} sharp={turn.sharp} />}
            </div>
            <div className="h2-tr">
              <div className="h2-speed"><strong ref={speedRef}>0</strong><span>km/h</span></div>
              <div className="h2-time"><small>{t("time")}</small><b ref={timerRef}>00:00.000</b><small>{t("best")}</small><b ref={bestRef}>--:--.---</b></div>
              <div className="h2-gap"><span ref={gapAheadRef}>—</span><span ref={gapBehindRef}>—</span></div>
            </div>
            <div className="h2-bl">
              <div className="h2-car">
                <svg viewBox="0 0 64 26" aria-hidden="true"><path d="M3 17 L9 11 L20 9 L28 4 L44 4 L53 10 L61 13 L61 17 Z" fill="currentColor" /><circle cx="16" cy="18" r="5" fill="#111" /><circle cx="48" cy="18" r="5" fill="#111" /></svg>
                <div className="dmg"><i ref={dmgBarRef} /></div>
              </div>
              <div className="h2-map"><MiniMap path={mapPath} dots={mapDotsRef} /></div>
            </div>
            {inRadar !== null && phase === "race" && <div className="radar-zone"><span>⌖</span> RADAR {inRadar} KM/H</div>}

            {isTouch ? (
              <div className={`h2-controls${save.settings.leftHanded ? " lh" : ""}`}>
                <div className="h2-steer">
                  {(save.touchMode === "buttons" || (save.touchMode === "gyro" && gyroDead)) && (
                    <>
                      <button className="touch-btn" onPointerDown={(e) => { e.preventDefault(); game().input("left", true); }} onPointerUp={() => game().input("left", false)} onPointerLeave={() => game().input("left", false)} onPointerCancel={() => game().input("left", false)}>
                        <svg viewBox="0 0 24 24" width="26" height="26"><path d="M15 4 L7 12 L15 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </button>
                      <button className="touch-btn" onPointerDown={(e) => { e.preventDefault(); game().input("right", true); }} onPointerUp={() => game().input("right", false)} onPointerLeave={() => game().input("right", false)} onPointerCancel={() => game().input("right", false)}>
                        <svg viewBox="0 0 24 24" width="26" height="26"><path d="M9 4 L17 12 L9 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </button>
                    </>
                  )}
                  {save.touchMode === "gyro" && tiltOn && !gyroDead && (
                    <div className="tilt-hint" onPointerDown={calibrateGyro} role="button" aria-label={t("gyroCalib")}>
                      <div className="gyro-gauge small"><i style={{ left: `${Math.round(((gyro.state.raw - gyroBaseRef.current) / 0.5 + 1) * 50)}%` }} /><u /></div>
                      <small>{t("gyroCalib")}</small>
                    </div>
                  )}
                  {save.touchMode === "auto" && <div className="auto-badge">AUTO</div>}
                </div>
                <div className="h2-right">
                  <button className={`touch-btn nitro${hl("nitro")}`} onPointerDown={(e) => { e.preventDefault(); dismissTutPause(); game().input("nitro", true); }} onPointerUp={() => game().input("nitro", false)} onPointerLeave={() => game().input("nitro", false)} onPointerCancel={() => game().input("nitro", false)}>{t("nitro")}{tut === "nitro" && <Hand />}</button>
                  <button className="touch-btn rev" onPointerDown={(e) => { e.preventDefault(); game().input("rev", true); }} onPointerUp={() => game().input("rev", false)} onPointerLeave={() => game().input("rev", false)} onPointerCancel={() => game().input("rev", false)}>R</button>
                  <button className="touch-btn rev respawn" onPointerDown={(e) => { e.preventDefault(); game().respawn(); }}>↺</button>
                  <button className={`touch-btn brake${hl("drift")}`} onPointerDown={(e) => { e.preventDefault(); dismissTutPause(); game().input("down", true); }} onPointerUp={() => game().input("down", false)} onPointerLeave={() => game().input("down", false)} onPointerCancel={() => game().input("down", false)}>{t("brake")}{tut === "drift" && <Hand />}</button>
                </div>
              </div>
            ) : (
              <div className="h2-keys">
                <span><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></span>
                <span><kbd>ESPACE</kbd> {t("brake")}</span>
                <span><kbd>MAJ</kbd> {t("nitro")}</span>
              </div>
            )}
          </div>
        )}

        {goFlash > 0 && <div key={goFlash} className="start-flash" aria-hidden="true" />}

        {flyover && (
          <button className="flyover-skip" onClick={() => game().skipFlyover()}>{t("skip")} ▸</button>
        )}

        {countdown !== null && (
          <div className="countdown">
            <div className="start-lights">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={i < lightsOn ? "on" : ""} />)}</div>
            <strong key={countdown} className={countdown === 0 ? "go" : ""}>{countdown === 0 ? "GO" : countdown}</strong>
          </div>
        )}

        {wrongWay && phase === "race" && <div className="wrongway"><span>⚠</span> {t("wrongWay")}</div>}
        {radar && <div className="radar-flash"><b>{t("radarFlash")}</b><span>{radar.speed} KM/H · LIMITE {radar.limit}</span><em>{t("fine")} −{RADAR_FINE} ₵</em></div>}
        {toast && !radar && <div className="lap-toast" key={toast.label}><b>{toast.label}</b><span>{toast.time}</span></div>}
        {msg && <div className="vol-toast">{msg}</div>}
        {hint && <div className="vol-toast hint">{hint}</div>}

        {isTouch && (
          <div className="rotate-hint" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="56" height="56">
              <rect x="14" y="8" width="36" height="48" rx="5" fill="none" stroke="currentColor" strokeWidth="3" />
              <path d="M52 40 a20 20 0 0 1 -34 10" fill="none" stroke="#ff2b33" strokeWidth="4" strokeLinecap="round" />
              <path d="M14 46 l4 8 l8 -3" fill="none" stroke="#ff2b33" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <strong>{t("rotate")}</strong><small>{t("landscape")}</small>
          </div>
        )}

        {/* ---------- tutoriel ---------- */}
        {tut === "hello" && phase === "home" && (
          <div className="tut-layer">
            <Bubble text={t("tHello")} extra={!isTouch ? t("tKeys") : undefined} pose="talk">
              <button className="cta-s" onClick={() => setTut(isTouch ? "choose" : "career")}>{t("next")}</button>
            </Bubble>
          </div>
        )}
        {tut === "choose" && (
          <div className="tut-layer center">
            <div className="choose">
              <p>{t("tChoose")}</p>
              <div className="choose-row">
                {([["gyro", "tTilt", "tTiltD", "📱"], ["buttons", "tButton", "tButtonD", "◀▶"], ["auto", "tAuto", "tAutoD", "🤖"]] as const).map(([m, a, b, ic]) => (
                  <button key={m} onClick={() => { setMode(m); setTut("career"); }}>
                    <span>{ic}</span><strong>{t(a)}</strong><small>{t(b)}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {(tut === "career" || tut === "tile" || tut === "race") && (phase === "home" || phase === "career" || phase === "detail") && (
          <div className="tut-top"><Bubble text={t(tut === "career" ? "tCareer" : tut === "tile" ? "tTile" : "tRace")} pose={tut === "tile" ? "point" : "talk"} /></div>
        )}
        {(tut === "curve" || tut === "drift" || tut === "nitro") && (
          <div className="tut-dim" onPointerDown={dismissTutPause}>
            <Bubble text={t(tut === "curve" ? "tCurve" : tut === "drift" ? "tDrift" : "tNitro")} extra={t("tapStart")} pose="point" />
          </div>
        )}
        {tut === "other" && <div className="tut-top"><Bubble text={t("tOther")} pose="cheer" /></div>}
        {tut && tut !== "other" && tut !== "finish" && <button className="skip-btn" onClick={skipTutorial}>{t("skip")} ›</button>}

        {/* ---------- pause ---------- */}
        {phase === "paused" && (
          <div className="pause-overlay">
            <div className="pause-card">
              <h2>{t("pause")}</h2>
              <div className="menu-buttons">
                <button className="cta" onClick={() => game().resume()}>{t("resume")}</button>
                <button className="cta-s" onClick={() => launch(level)}>↻ {t("restart")}</button>
                <button className="cta-s" onClick={() => setSettingsOpen(true)}>⚙ {t("settings")}</button>
                <button className="cta-s" onClick={goHome}>⌂ {t("home")}</button>
              </div>
            </div>
          </div>
        )}

        {/* ---------- classement ---------- */}
        {phase === "finished" && results && (
          <div className="results-overlay rank">
            <div className="rank-card">
              <header className="rank-head">
                <h2>{results.wrecked ? t("wrecked") : results.position === 1 ? t("victory") : results.position === 2 ? t("podium") : results.position === 3 ? t("top3") : t("outside")}</h2>
                <div className="rank-stars"><Star on={starsEarned >= 1} /><Star on={starsEarned >= 2} /><Star on={starsEarned >= 3} /></div>
              </header>
              <div className="rank-body">
                <div className="rank-list">
                  {results.standings.map((s, i) => (
                    <div key={s.name} className={`stand-row ${s.isPlayer ? "you" : ""} ${i < 3 ? `podium p${i + 1}` : ""}`}>
                      <em>{i + 1}</em><i style={{ background: s.colorCss }} /><strong>{s.name}</strong><span>{s.finished ? fmt(s.totalMs) : s.status}</span>
                    </div>
                  ))}
                </div>
                <div className="rank-side">
                  {recordFlash && <div className="record-flash">🏆 {t("recordBeaten")} {fmt(results.totalMs)}{recordPrev > 0 ? ` · ${t("prevRecord")} ${fmt(recordPrev)}` : ""}</div>}
                  <div><small>{t("totalTime")}</small><strong>{fmt(results.totalMs)}</strong></div>
                  <div><small>{t("bestLap")}</small><strong className="amber">{fmt(results.bestMs)}</strong></div>
                  <div><small>{t("gains")}</small><strong className="green">+<CountUp value={gross} /> ₵</strong></div>
                  {fineTotal > 0 && <div><small>{t("fines")}</small><strong className="red">−{fineTotal.toLocaleString("fr-FR")} ₵</strong></div>}
                  {results.damage > 0 && <div><small>{t("damage")}</small><strong className="red">{results.damage} %</strong></div>}
                  {replayRate < 1 && !results.wrecked && <div><small>{t("replayNote")}</small></div>}
                  <p className="rank-note">{results.wrecked ? t("wreckedNote") : isBoss(level) ? (results.position === 1 ? t("bossWin") : t("bossReq")) : results.position <= 3 ? t("unlockedNext") : t("top3Req")}</p>
                </div>
              </div>
              {tut === "finish" && <Bubble text={t("tFinish")} pose="cheer" />}
              <footer className="rank-foot">
                {tut !== "finish" && <button className="cta" onClick={() => launch(level)}>↻ {t("replay")}</button>}
                {tut !== "finish" && <button className="cta-s" onClick={goHome}>⌂ {t("home")}</button>}
                <button className={`cta${tut === "finish" ? " tut-hl" : ""}`} onClick={nextAfter}>{t("next")}{tut === "finish" && <Hand />}</button>
              </footer>
            </div>
          </div>
        )}

        {settingsOpen && (
          <SettingsWindow
            save={save} isTouch={isTouch} gyro={gyro} gyroTick={gyroTick}
            onSettings={patchSettings} onMode={setMode} onRedeem={redeem} onAskSensor={askSensor} onErase={eraseAll} onReplayIntro={() => { setSettingsOpen(false); setIntroGo(false); setIntro(true); game().startIntro(); }}
            onClose={() => setSettingsOpen(false)}
          />
        )}
        {dailyOpen && <DailyWindow lang={lang} day={dailyInfo.day} claimable={dailyInfo.claimable} onClaim={claimDaily} onClose={() => setDailyOpen(false)} />}
      </div>
    </div>
  );
}

function MiniMap({ path, dots }: { path: string; dots?: MutableRefObject<(SVGCircleElement | null)[]> }) {
  const [main, startPt] = path.split("|");
  const first = main.split(" ")[0];
  const [fx, fy] = first ? first.split(",").map(Number) : [50, 60];
  const [sx, sy] = startPt ? startPt.split(",").map(Number) : [0, 0];
  return (
    <svg viewBox="0 0 100 66" className="minimap2" aria-hidden="true">
      <defs>
        <pattern id="map-start-check" width="1.6" height="1.6" patternUnits="userSpaceOnUse">
          <rect width="1.6" height="1.6" fill="#e9ecf0" />
          <rect width="0.8" height="0.8" fill="#15171c" />
          <rect x="0.8" y="0.8" width="0.8" height="0.8" fill="#15171c" />
        </pattern>
      </defs>
      <polyline points={main} className="map-line" />
      {startPt && (
        <g transform={`translate(${sx} ${sy})`}>
          <rect x={-3.2} y={-2.1} width={6.4} height={4.2} rx={0.7} className="map-start" />
        </g>
      )}
      {dots && DOT_COLORS.map((c, i) => {
        const you = i === DOT_COLORS.length - 1;
        return <circle key={c} ref={(el) => { dots.current[i] = el; }} r={you ? 3.1 : 2} cx={fx || 50} cy={fy || 60} fill={c} className={you ? "map-dot you" : "map-dot"} />;
      })}
    </svg>
  );
}
