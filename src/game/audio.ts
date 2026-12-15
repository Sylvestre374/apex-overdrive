/* APEX OVERDRIVE — synthèse audio WebAudio (aucun asset externe) */

export class RaceAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private oscC: OscillatorNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private skidGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private rumbleGain: GainNode | null = null;
  private rivalOsc: OscillatorNode | null = null;
  private rivalGain: GainNode | null = null;
  private lastGear = "N";
  private gearDip = 0;
  enabled = true;
  private suspended = false;

  /** À appeler depuis un geste utilisateur (clic départ). */
  ensure(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.enabled ? 0.9 : 0;
      this.master.connect(ctx.destination);

      // --- bloc moteur : scie + carrée (octave basse) +triangle harmonique ---
      this.engFilter = ctx.createBiquadFilter();
      this.engFilter.type = "lowpass";
      this.engFilter.frequency.value = 620;
      this.engFilter.Q.value = 1.1;
      this.engGain = ctx.createGain();
      this.engGain.gain.value = 0;
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.master);

      this.oscA = ctx.createOscillator();
      this.oscA.type = "sawtooth";
      this.oscA.frequency.value = 58;
      this.oscB = ctx.createOscillator();
      this.oscB.type = "square";
      this.oscB.frequency.value = 29;
      const bGain = ctx.createGain();
      bGain.gain.value = 0.55;
      this.oscC = ctx.createOscillator();
      this.oscC.type = "triangle";
      this.oscC.frequency.value = 116;
      const cGain = ctx.createGain();
      cGain.gain.value = 0.3;
      this.oscA.connect(this.engFilter);
      this.oscB.connect(bGain);
      bGain.connect(this.engFilter);
      this.oscC.connect(cGain);
      cGain.connect(this.engFilter);
      this.oscA.start();
      this.oscB.start();
      this.oscC.start();

      // --- buffer de bruit partagé ---
      const len = ctx.sampleRate;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      // crissement (pneus / frein à main)
      const skid = ctx.createBufferSource();
      skid.buffer = this.noiseBuf;
      skid.loop = true;
      const skidBp = ctx.createBiquadFilter();
      skidBp.type = "bandpass";
      skidBp.frequency.value = 950;
      skidBp.Q.value = 0.9;
      this.skidGain = ctx.createGain();
      this.skidGain.gain.value = 0;
      skid.connect(skidBp);
      skidBp.connect(this.skidGain);
      this.skidGain.connect(this.master);
      skid.start();

      // vent (vitesse)
      const wind = ctx.createBufferSource();
      wind.buffer = this.noiseBuf;
      wind.loop = true;
      const windHp = ctx.createBiquadFilter();
      windHp.type = "highpass";
      windHp.frequency.value = 1400;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      wind.connect(windHp);
      windHp.connect(this.windGain);
      this.windGain.connect(this.master);
      wind.start();

      // grondement (herbe / vibreurs)
      const rum = ctx.createBufferSource();
      rum.buffer = this.noiseBuf;
      rum.loop = true;
      const rumLp = ctx.createBiquadFilter();
      rumLp.type = "lowpass";
      rumLp.frequency.value = 110;
      this.rumbleGain = ctx.createGain();
      this.rumbleGain.gain.value = 0;
      rum.connect(rumLp);
      rumLp.connect(this.rumbleGain);
      this.rumbleGain.connect(this.master);
      rum.start();

      // moteur d'un rival proche (grave, suit la distance)
      const rivalLp = ctx.createBiquadFilter();
      rivalLp.type = "lowpass";
      rivalLp.frequency.value = 480;
      this.rivalGain = ctx.createGain();
      this.rivalGain.gain.value = 0;
      this.rivalOsc = ctx.createOscillator();
      this.rivalOsc.type = "sawtooth";
      this.rivalOsc.frequency.value = 110;
      this.rivalOsc.connect(rivalLp);
      rivalLp.connect(this.rivalGain);
      this.rivalGain.connect(this.master);
      this.rivalOsc.start();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.suspended = false;
    if (this.musicOn) this.startMusic();
  }

  /** rpm 0..1, throttle 0..1, vitesse 0..1 */
  setEngine(rpm: number, throttle: number, speed01: number, gear: string): void {
    if (!this.ctx || !this.oscA || !this.oscB || !this.oscC || !this.engFilter || !this.engGain) return;
    const t = this.ctx.currentTime;
    if (gear !== this.lastGear) {
      this.gearDip = 1;
      this.lastGear = gear;
    }
    this.gearDip = Math.max(0, this.gearDip - 0.06);
    const f = 52 + Math.pow(rpm, 1.35) * 170 + speed01 * 8;
    this.oscA.frequency.setTargetAtTime(f, t, 0.03);
    this.oscB.frequency.setTargetAtTime(f * 0.5, t, 0.03);
    this.oscC.frequency.setTargetAtTime(f * 2.01, t, 0.03);
    this.engFilter.frequency.setTargetAtTime(420 + rpm * 2600 + throttle * 700, t, 0.05);
    const vol = (0.045 + rpm * 0.085 + throttle * 0.055) * (1 - this.gearDip * 0.45);
    this.engGain.gain.setTargetAtTime(vol, t, 0.05);
  }

  silenceRace(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engGain?.gain.setTargetAtTime(0, t, 0.02);
    this.skidGain?.gain.setTargetAtTime(0, t, 0.02);
    this.windGain?.gain.setTargetAtTime(0, t, 0.02);
    this.rumbleGain?.gain.setTargetAtTime(0, t, 0.02);
    this.rivalGain?.gain.setTargetAtTime(0, t, 0.02);
  }

  setSkid(v: number): void {
    if (!this.ctx || !this.skidGain) return;
    this.skidGain.gain.setTargetAtTime(Math.min(0.28, v * 0.28), this.ctx.currentTime, 0.06);
  }

  setWind(v: number): void {
    if (!this.ctx || !this.windGain) return;
    this.windGain.gain.setTargetAtTime(Math.min(0.12, v * v * 0.14), this.ctx.currentTime, 0.15);
  }

  setRumble(v: number): void {
    if (!this.ctx || !this.rumbleGain) return;
    this.rumbleGain.gain.setTargetAtTime(Math.min(0.3, v * 0.3), this.ctx.currentTime, 0.07);
  }

  /** prox 0..1 : moteur de l'adversaire le plus proche, plus grave et plus fort quand il colle. */
  setRival(prox: number): void {
    if (!this.ctx || !this.rivalOsc || !this.rivalGain) return;
    const t = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, prox));
    this.rivalOsc.frequency.setTargetAtTime(90 + p * 70, t, 0.08);
    this.rivalGain.gain.setTargetAtTime(p * 0.13, t, 0.1);
  }

  beep(freq: number, dur = 0.16, gain = 0.22): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = "square";
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  thud(strength = 1): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(320, t);
    lp.frequency.exponentialRampToValueAtTime(60, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.32);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(on ? 0.9 * this.vol : 0, this.ctx.currentTime, 0.05);
    }
  }

  setMasterVolume(v: number): void {
    this.vol = v;
    if (this.ctx && this.master && this.enabled) {
      this.master.gain.setTargetAtTime(0.9 * v, this.ctx.currentTime, 0.05);
    }
  }

  /** fin de course : moteur coupé, la musique prend le relais */
  raceEnd(): void {
    if (!this.ctx || !this.engGain) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0, t, 0.25);
    this.setSkid(0);
    this.setWind(0);
    this.setRumble(0);
    this.startMusic();
  }

  setNitro(on: boolean): void {
    if (!this.ctx || !this.master) return;
    if (on && !this.nitroGain && this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 2400;
      bp.Q.value = 1.4;
      this.nitroGain = this.ctx.createGain();
      this.nitroGain.gain.value = 0;
      src.connect(bp);
      bp.connect(this.nitroGain);
      this.nitroGain.connect(this.master);
      src.start();
    }
    if (this.nitroGain) {
      this.nitroGain.gain.setTargetAtTime(on ? 0.16 : 0, this.ctx.currentTime, 0.08);
    }
  }

  /* ---------------- musique moderne (3 grooves) ---------------- */

  private musicGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private nextStepT = 0;
  musicOn = true;
  private vol = 1;
  private pattern = 0;
  private static STEP = 60 / 112 / 4; // 112 BPM
  // 3 ambiances : synthwave / house / techno
  private static BASS: number[][] = [
    [55, 0, 55, 0, 65.4, 0, 55, 0, 49, 0, 49, 0, 41.2, 0, 49, 0],
    [0, 0, 55, 0, 0, 0, 55, 0, 0, 0, 65.4, 0, 0, 0, 49, 0],
    [55, 55, 0, 55, 55, 0, 55, 55, 49, 49, 0, 49, 49, 0, 41.2, 41.2],
  ];
  private static LEAD: number[][] = [
    [220, 0, 0, 261.6, 0, 0, 329.6, 0, 0, 392, 0, 329.6, 0, 261.6, 0, 0],
    [0, 0, 0, 0, 440, 0, 0, 0, 0, 0, 0, 0, 523.3, 0, 0, 0],
    [329.6, 0, 329.6, 0, 0, 311, 0, 329.6, 0, 0, 392, 0, 0, 370, 0, 0],
  ];

  setPattern(i: number): void {
    this.pattern = ((i % 3) + 3) % 3;
  }

  private musicLevel = 0.8;
  setMusicLevel(v: number): void {
    this.musicLevel = v;
    if (this.ctx && this.musicGain) this.musicGain.gain.setTargetAtTime(0.72 * v, this.ctx.currentTime, 0.05);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (on && this.ctx) this.startMusic();
    else this.stopMusic();
  }

  /* ---- playlist de vraies musiques (fichiers locaux, disponibles hors ligne) ---- */
  private static TRACKS = [
    "audio/track1.mp3", "audio/track2.mp3", "audio/track3.mp3", "audio/track4.mp3",
    "audio/track5.mp3", "audio/track6.mp3", "audio/track7.mp3", "audio/track8.mp3",
  ];
  private plEl: HTMLAudioElement | null = null;
  private plIdx = Math.floor(Math.random() * RaceAudio.TRACKS.length);
  private plFailed = false;
  private plActive = false;

  private loadTrack(): void {
    if (!this.plEl) return;
    this.plEl.src = RaceAudio.TRACKS[this.plIdx % RaceAudio.TRACKS.length];
    this.plEl.play().catch(() => undefined);
  }

  private startPlaylist(): boolean {
    if (!this.ctx || !this.musicGain || this.plFailed) return false;
    if (!this.plEl) {
      const el = new Audio();
      el.preload = "auto";
      el.addEventListener("ended", () => { this.plIdx = (this.plIdx + 1) % RaceAudio.TRACKS.length; this.loadTrack(); });
      el.addEventListener("error", () => {
        // fichier introuvable (hors ligne sans données) : retour à la musique générée
        this.plFailed = true;
        this.plActive = false;
        if (this.musicOn) this.startProcedural();
      });
      try {
        this.ctx.createMediaElementSource(el).connect(this.musicGain);
      } catch { return false; }
      this.plEl = el;
      this.loadTrack();
    } else {
      this.plEl.play().catch(() => undefined);
    }
    this.plActive = true;
    return true;
  }

  /** piste suivante (utile pour une future touche / un bouton) */
  nextTrack(): void {
    if (!this.plActive || !this.plEl) return;
    this.plIdx = (this.plIdx + 1) % RaceAudio.TRACKS.length;
    this.loadTrack();
  }

  startMusic(): void {
    if (!this.ctx || !this.musicOn || this.musicTimer !== null || this.plActive) return;
    if (!this.musicGain) {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.72 * this.musicLevel;
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.startPlaylist()) return;
    this.startProcedural();
  }

  private startProcedural(): void {
    if (!this.ctx || !this.musicGain || this.musicTimer !== null) return;
    this.musicStep = 0;
    this.nextStepT = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 40);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.plEl) this.plEl.pause();
    this.plActive = false;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    while (this.nextStepT < ctx.currentTime + 0.14) {
      this.playStep(this.musicStep, this.nextStepT);
      this.musicStep = (this.musicStep + 1) % 64;
      this.nextStepT += RaceAudio.STEP;
    }
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, gain: number, glideTo?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.musicGain!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private playStep(step: number, t: number): void {
    const s16 = step % 16;
    const bass = RaceAudio.BASS[this.pattern];
    const lead = RaceAudio.LEAD[this.pattern];
    // basse + sub
    const b = bass[s16];
    if (b) {
      this.tone(b, t, this.pattern === 2 ? 0.14 : 0.22, this.pattern === 1 ? "triangle" : "square", 0.2);
      this.tone(b / 2, t, 0.24, "sine", 0.28);
    }
    // kick : 1 & 3 (synthwave) ou 4/4 (house/techno)
    if (this.pattern === 0 ? s16 % 8 === 0 : s16 % 4 === 0) this.tone(130, t, 0.18, "sine", 0.6, 40);
    // clap temps 2 & 4 (house/techno)
    if (this.pattern !== 0 && s16 % 8 === 4 && this.ctx && this.noiseBuf && this.musicGain) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800;
      bp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.musicGain);
      src.start(t);
      src.stop(t + 0.14);
    }
    // stab d'accord au début de chaque mesure (house/techno)
    if (this.pattern !== 0 && s16 === 0) {
      const root = this.pattern === 1 ? 220 : 196;
      for (const f of [root, root * 1.26, root * 1.5]) this.tone(f, t, 0.3, "sawtooth", 0.05);
    }
    // hats
    if (s16 % 2 === 0 && this.ctx && this.noiseBuf && this.musicGain) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 7000;
      const g = ctx.createGain();
      const acc = s16 % 4 === 2 ? 0.09 : 0.045;
      g.gain.setValueAtTime(acc, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.musicGain);
      src.start(t);
      src.stop(t + 0.07);
    }
    // arpège lead (un cran sur deux)
    if (step >= 32 || this.pattern === 2) {
      const l = lead[s16];
      if (l) this.tone(l * (this.pattern === 1 ? 1 : 2), t, 0.16, "sawtooth", 0.045);
    }
  }

  suspend(): void {
    if (this.ctx && !this.suspended) {
      void this.ctx.suspend();
      this.suspended = true;
    }
  }

  resume(): void {
    if (this.ctx && this.suspended) {
      void this.ctx.resume();
      this.suspended = false;
    }
  }

  dispose(): void {
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}
