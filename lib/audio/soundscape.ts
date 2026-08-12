/**
 * Ambiances sonores du Wishing Sky — Web Audio API.
 *
 * Choix moteur : Web Audio (vs HTMLAudioElement) pour un crossfade précis au
 * GainNode, une seule AudioContext, et un comportement fiable sur Safari iOS
 * (le contexte est créé APRÈS un geste utilisateur — jamais d'autoplay).
 *
 * ⚠️ PLACEHOLDERS TEMPORAIRES : en attendant les trois bandes définitives,
 * chaque ambiance est générée procéduralement (oscillateurs + bruit filtré).
 * Zéro téléchargement, boucle infinie, CPU négligeable. Pour brancher les
 * vrais soundscapes : remplacer les builders par des AudioBufferSourceNode
 * (fetch + decodeAudioData) — l'API du moteur ne change pas.
 *
 * - Pas de son par vœu : le son appartient au ciel, jamais aux événements.
 * - Crossfade ~2 s, volume initial 30 %.
 * - Page cachée → fondu + suspend ; retour → reprise douce si actif.
 */

export type SoundscapeName = "off" | "drift" | "orbit" | "stillness";

export const SOUNDSCAPES: SoundscapeName[] = ["off", "drift", "orbit", "stillness"];
export const SESSION_KEY = "perseides_sound";

const MASTER_VOLUME = 0.3;
const CROSSFADE_S = 2.0;

interface ActiveScape {
  output: GainNode;
  dispose: () => void;
}

type Builder = (ctx: AudioContext, destination: AudioNode) => ActiveScape;

/** DRIFT — très aérien : nappes lentes, deux couches détunées, filtre qui respire. */
const buildDrift: Builder = (ctx, destination) => {
  const out = ctx.createGain();
  out.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 260;
  filter.connect(out);
  out.connect(destination);

  const oscs = [55, 55.4, 110.2, 164.9].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i < 2 ? "triangle" : "sine";
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = i < 2 ? 0.16 : 0.05;
    osc.connect(g).connect(filter);
    osc.start();
    return osc;
  });

  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.02;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 120;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();

  return {
    output: out,
    dispose: () => [...oscs, lfo].forEach((o) => o.stop()),
  };
};

/** ORBIT — organique : accord bas, pulsation extrêmement lente et déphasée. */
const buildOrbit: Builder = (ctx, destination) => {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);

  const parts = [98, 146.8, 196].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = 0.07;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045 + i * 0.012;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain).connect(g.gain);
    osc.connect(g).connect(out);
    osc.start();
    lfo.start();
    return [osc, lfo];
  });

  return {
    output: out,
    dispose: () => parts.flat().forEach((o) => o.stop()),
  };
};

/** STILLNESS — à la frontière du silence : souffle filtré, tons très rares. */
const buildStillness: Builder = (ctx, destination) => {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);

  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "lowpass";
  noiseFilter.frequency.value = 140;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.12;
  noise.connect(noiseFilter).connect(noiseGain).connect(out);
  noise.start();

  // Ton rare : une note douce toutes les ~24 s, enveloppe de 6 s.
  const tone = ctx.createOscillator();
  tone.type = "sine";
  tone.frequency.value = 329.6;
  const toneGain = ctx.createGain();
  toneGain.gain.value = 0;
  tone.connect(toneGain).connect(out);
  tone.start();
  const timer = setInterval(() => {
    const now = ctx.currentTime;
    toneGain.gain.cancelScheduledValues(now);
    toneGain.gain.setValueAtTime(0, now);
    toneGain.gain.linearRampToValueAtTime(0.04, now + 2.5);
    toneGain.gain.linearRampToValueAtTime(0, now + 6);
  }, 24000);

  return {
    output: out,
    dispose: () => {
      clearInterval(timer);
      noise.stop();
      tone.stop();
    },
  };
};

const BUILDERS: Record<Exclude<SoundscapeName, "off">, Builder> = {
  drift: buildDrift,
  orbit: buildOrbit,
  stillness: buildStillness,
};

export class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private active: ActiveScape | null = null;
  private activeName: SoundscapeName = "off";
  private wasPlayingBeforeHide = false;

  /** À appeler depuis un geste utilisateur (contrainte autoplay Safari iOS). */
  async play(name: SoundscapeName): Promise<void> {
    if (name === this.activeName) return;
    if (name === "off") {
      this.fadeOutActive();
      this.activeName = "off";
      return;
    }
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = MASTER_VOLUME;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();

    this.fadeOutActive();
    const scape = BUILDERS[name](this.ctx, this.master!);
    const now = this.ctx.currentTime;
    scape.output.gain.setValueAtTime(0, now);
    scape.output.gain.linearRampToValueAtTime(1, now + CROSSFADE_S);
    this.active = scape;
    this.activeName = name;
  }

  private fadeOutActive() {
    if (!this.ctx || !this.active) return;
    const dying = this.active;
    const now = this.ctx.currentTime;
    dying.output.gain.cancelScheduledValues(now);
    dying.output.gain.setValueAtTime(dying.output.gain.value, now);
    dying.output.gain.linearRampToValueAtTime(0, now + CROSSFADE_S);
    setTimeout(() => dying.dispose(), (CROSSFADE_S + 0.3) * 1000);
    this.active = null;
  }

  /** Page cachée : fondu et suspension ; retour : reprise douce si actif. */
  async handleVisibility(hidden: boolean): Promise<void> {
    if (!this.ctx || !this.master) return;
    if (hidden) {
      this.wasPlayingBeforeHide = this.activeName !== "off";
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(0, now + 0.4);
      setTimeout(() => this.ctx?.suspend(), 500);
    } else if (this.wasPlayingBeforeHide) {
      await this.ctx.resume();
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(0, now);
      this.master.gain.linearRampToValueAtTime(MASTER_VOLUME, now + 1.5);
    }
  }

  dispose() {
    this.fadeOutActive();
    setTimeout(() => this.ctx?.close(), (CROSSFADE_S + 0.5) * 1000);
  }
}
