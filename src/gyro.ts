/* Capteur d'inclinaison multi-sources : devicemotion, deviceorientation, Generic Sensor API.
   Fournit une valeur brute -1..1 (inclinaison du volant) indépendante de l'orientation de l'écran. */

export interface GyroState {
  source: "none" | "motion" | "orientation" | "sensor";
  seen: boolean;
  raw: number; // -1..1, avant calibration
}

const INV_KEY = "apex-gyro-inv";

const screenAngle = (): number => {
  const a = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0;
  const n = ((a % 360) + 360) % 360;
  // l'interface est forcée en paysage (rotation CSS) quand le système reste en portrait : on lit alors le téléphone tourné d'un quart de tour
  try { if (window.matchMedia("(orientation: portrait)").matches) return n === 180 ? 270 : 90; } catch { /* ignore */ }
  return n;
};

export class Gyro {
  state: GyroState = { source: "none", seen: false, raw: 0 };
  invert = (() => { try { return localStorage.getItem(INV_KEY) === "1"; } catch { return false; } })();
  private listeners: (() => void)[] = [];
  private onChange: (() => void) | null = null;
  private running = false;
  private sensor: { stop(): void } | null = null;

  setInvert(v: boolean): void {
    this.invert = v;
    try { localStorage.setItem(INV_KEY, v ? "1" : "0"); } catch { /* stockage indisponible */ }
  }

  /** à appeler depuis un geste utilisateur (iOS exige une permission explicite) */
  async requestPermission(): Promise<boolean> {
    let ok = true;
    const w = window as unknown as {
      DeviceMotionEvent?: { requestPermission?: () => Promise<string> };
      DeviceOrientationEvent?: { requestPermission?: () => Promise<string> };
    };
    try {
      if (w.DeviceMotionEvent?.requestPermission) ok = (await w.DeviceMotionEvent.requestPermission()) === "granted";
      if (ok && w.DeviceOrientationEvent?.requestPermission) ok = (await w.DeviceOrientationEvent.requestPermission()) === "granted";
    } catch { ok = false; }
    return ok;
  }

  private push(src: GyroState["source"], tilt: number): void {
    const t = Math.max(-1, Math.min(1, tilt)) * (this.invert ? -1 : 1);
    this.state.raw = t;
    if (!this.state.seen || this.state.source === "none" || src === "motion") {
      this.state.source = src;
    }
    this.state.seen = true;
    this.onChange?.();
  }

  start(onChange?: () => void): void {
    if (this.running) return;
    this.running = true;
    this.onChange = onChange ?? null;
    this.state = { source: "none", seen: false, raw: 0 };

    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity;
      if (!g || g.x == null || g.y == null) return;
      const ang = screenAngle();
      const up = ang === 90 ? g.x : ang === 270 ? -g.x : ang === 180 ? -g.y : g.y;
      const flip = up >= 0 ? 1 : -1;
      const comp = ang === 90 ? g.y : ang === 270 ? -g.y : ang === 180 ? g.x : -g.x;
      this.push("motion", (flip * comp) / 9.81);
    };
    const onOrient = (e: DeviceOrientationEvent) => {
      if (this.state.source === "motion" || this.state.source === "sensor") return;
      if (e.beta == null && e.gamma == null) return;
      const ang = screenAngle();
      const beta = ((e.beta ?? 0) * Math.PI) / 180;
      const gamma = ((e.gamma ?? 0) * Math.PI) / 180;
      let t: number;
      if (ang === 90) t = Math.sin(beta);
      else if (ang === 270) t = -Math.sin(beta);
      else if (ang === 180) t = -Math.sin(gamma);
      else t = Math.sin(gamma);
      this.push("orientation", t);
    };
    window.addEventListener("devicemotion", onMotion);
    window.addEventListener("deviceorientation", onOrient);
    window.addEventListener("deviceorientationabsolute", onOrient as EventListener);
    this.listeners = [
      () => window.removeEventListener("devicemotion", onMotion),
      () => window.removeEventListener("deviceorientation", onOrient),
      () => window.removeEventListener("deviceorientationabsolute", onOrient as EventListener),
    ];

    /* Generic Sensor API (Chrome Android) : secours quand les événements classiques ne partent pas */
    try {
      const Acc = (window as unknown as { Accelerometer?: new (o: { frequency: number; includeGravity?: boolean }) => {
        x: number; y: number; start(): void; stop(): void; addEventListener(t: string, f: () => void): void;
      } }).Accelerometer;
      if (Acc) {
        const s = new Acc({ frequency: 30 });
        s.addEventListener("reading", () => {
          if (this.state.source === "motion") return;
          const ang = screenAngle();
          const gx = s.x, gy = s.y;
          const up = ang === 90 ? gx : ang === 270 ? -gx : ang === 180 ? -gy : gy;
          const flip = up >= 0 ? 1 : -1;
          const comp = ang === 90 ? gy : ang === 270 ? -gy : ang === 180 ? gx : -gx;
          this.push("sensor", (flip * comp) / 9.81);
        });
        s.addEventListener("error", () => undefined);
        s.start();
        this.sensor = s;
      }
    } catch { /* capteur bloqué par la politique de permissions */ }
  }

  stop(): void {
    this.listeners.forEach((f) => f());
    this.listeners = [];
    try { this.sensor?.stop(); } catch { /* déjà arrêté */ }
    this.sensor = null;
    this.running = false;
    this.onChange = null;
  }
}
