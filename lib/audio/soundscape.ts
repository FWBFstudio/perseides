/**
 * Ambiances sonores du Wishing Sky — Web Audio API.
 *
 * Direction : cinematic ambient, spatial, textural. Pas de beat, pas de
 * mélodie narrative, pas de battements binauraux. Le champ stéréo vit par
 * ÉVÉNEMENTS apériodiques (10 à 40 s, jamais de ping-pong régulier) : une
 * texture naît à gauche, glisse lentement vers le centre, reste, disparaît ;
 * une autre apparaît loin à droite. La qualité ne repose jamais uniquement
 * sur le panning : timbres et enveloppes restent riches en mono (haut-parleur
 * de téléphone).
 *
 * ⚠️ PLACEHOLDERS TEMPORAIRES : tout est généré procéduralement (oscillateurs,
 * bruit rose, delay diffus). Pour brancher les bandes définitives : remplacer
 * les builders par des AudioBufferSourceNode, l'API du moteur ne change pas.
 *
 * Aucun son n'est jamais déclenché par un vœu : le son est l'environnement.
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

/* ------------------------------------------------------------------ */
/* Outils communs                                                      */
/* ------------------------------------------------------------------ */

/** Bruit rose (filtre de Voss simplifié) : bien plus doux que le bruit blanc. */
/**
 * Bruit rose, aussi réutilisé par le son de vol de l'invitation : c'est la
 * matière de `stillness`, et le vol devait en partir plutôt que d'inventer
 * un timbre concurrent.
 */
export function pinkNoiseBuffer(ctx: AudioContext, seconds = 5): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

/** Espace diffus : delay feedback filtré, mixé bas. Longues queues douces. */
/** Espace diffus, partagé avec le son de vol pour la même raison. */
export function buildSpace(ctx: AudioContext, out: AudioNode): AudioNode {
  const input = ctx.createGain();
  input.gain.value = 1;
  const delay = ctx.createDelay(2);
  delay.delayTime.value = 0.42;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.42;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 900;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  input.connect(out);
  input.connect(delay);
  delay.connect(damp).connect(feedback).connect(delay);
  damp.connect(wet).connect(out);
  return input;
}

interface EventScheduler {
  stop: () => void;
}

/**
 * Événements apériodiques : chaque occurrence choisit sa durée, son point
 * d'apparition stéréo et son éventuel glissement. Jamais de période fixe.
 */
function scheduleEvents(
  ctx: AudioContext,
  out: AudioNode,
  spawn: (ctx: AudioContext, out: AudioNode) => void,
  minGapS: number,
  maxGapS: number
): EventScheduler {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    if (stopped) return;
    const gap = (minGapS + Math.random() * (maxGapS - minGapS)) * 1000;
    timer = setTimeout(() => {
      if (stopped) return;
      try {
        spawn(ctx, out);
      } catch {
        // un événement raté ne doit jamais casser l'ambiance
      }
      next();
    }, gap);
  };
  next();
  return { stop: () => { stopped = true; clearTimeout(timer); } };
}

/** Nappe éphémère : oscillateur + enveloppe lente + trajectoire stéréo. */
function spawnDriftingTone(
  ctx: AudioContext,
  out: AudioNode,
  options: {
    freqs: number[];
    type: OscillatorType;
    peakGain: number;
    minDurS: number;
    maxDurS: number;
    filterHz: number;
  }
) {
  const now = ctx.currentTime;
  const dur = options.minDurS + Math.random() * (options.maxDurS - options.minDurS);
  const freq = options.freqs[Math.floor(Math.random() * options.freqs.length)];

  const osc = ctx.createOscillator();
  osc.type = options.type;
  osc.frequency.value = freq * (1 + (Math.random() - 0.5) * 0.004);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = options.filterHz;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(options.peakGain, now + dur * 0.35);
  gain.gain.setValueAtTime(options.peakGain, now + dur * 0.6);
  gain.gain.linearRampToValueAtTime(0, now + dur);

  const panner = ctx.createStereoPanner();
  // Trajectoires organiques : naît sur un côté, glisse (ou reste), asymétrique.
  const from = (Math.random() * 2 - 1) * 0.85;
  const roll = Math.random();
  const to =
    roll < 0.35 ? from // reste localisée
    : roll < 0.75 ? from * 0.15 // se rapproche du centre
    : -from * (0.4 + Math.random() * 0.5); // traverse lentement le champ
  panner.pan.setValueAtTime(from, now);
  panner.pan.linearRampToValueAtTime(to, now + dur);

  osc.connect(filter).connect(gain).connect(panner).connect(out);
  osc.start(now);
  osc.stop(now + dur + 0.1);
}

/* ------------------------------------------------------------------ */
/* DRIFT — flotter dans un espace immense                              */
/* ------------------------------------------------------------------ */
const buildDrift: Builder = (ctx, destination) => {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);
  const space = buildSpace(ctx, out);

  // Lit harmonique : deux couches à peine détunées, filtre qui respire.
  const bedFilter = ctx.createBiquadFilter();
  bedFilter.type = "lowpass";
  bedFilter.frequency.value = 300;
  bedFilter.connect(space);
  const bed = [55, 55.3, 110.4].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i < 2 ? "triangle" : "sine";
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = i < 2 ? 0.11 : 0.04;
    const pan = ctx.createStereoPanner();
    pan.pan.value = i === 0 ? -0.25 : i === 1 ? 0.25 : 0;
    osc.connect(g).connect(pan).connect(bedFilter);
    osc.start();
    return osc;
  });
  const bedLfo = ctx.createOscillator();
  bedLfo.frequency.value = 0.013;
  const bedLfoGain = ctx.createGain();
  bedLfoGain.gain.value = 140;
  bedLfo.connect(bedLfoGain).connect(bedFilter.frequency);
  bedLfo.start();

  // Air : bruit rose large, deux sources décorrélées à gauche et à droite.
  const noises = [-0.6, 0.6].map((panValue) => {
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuffer(ctx);
    src.loop = true;
    src.loopStart = Math.random() * 2;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 480;
    const g = ctx.createGain();
    g.gain.value = 0.055;
    const pan = ctx.createStereoPanner();
    pan.pan.value = panValue;
    src.connect(filter).connect(g).connect(pan).connect(space);
    src.start();
    return src;
  });

  // Événements harmoniques rares qui dérivent dans le champ.
  const events = scheduleEvents(
    ctx,
    space,
    (c, o) =>
      spawnDriftingTone(c, o, {
        freqs: [164.8, 220, 246.9, 329.6],
        type: "sine",
        peakGain: 0.045,
        minDurS: 14,
        maxDurS: 32,
        filterHz: 700,
      }),
    10,
    28
  );

  return {
    output: out,
    dispose: () => {
      events.stop();
      [...bed, bedLfo].forEach((o) => o.stop());
      noises.forEach((n) => n.stop());
    },
  };
};

/* ------------------------------------------------------------------ */
/* ORBIT — organique, grave, harmoniques évolutives                     */
/* ------------------------------------------------------------------ */
const buildOrbit: Builder = (ctx, destination) => {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);
  const space = buildSpace(ctx, out);

  // Drone grave, légèrement plus vivant que DRIFT.
  const drone = [49, 98.2].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = i === 0 ? 0.13 : 0.05;
    const pan = ctx.createStereoPanner();
    pan.pan.value = i === 0 ? -0.15 : 0.2;
    osc.connect(g).connect(pan).connect(space);
    osc.start();
    return osc;
  });

  // Harmoniques évolutives : detune modulé extrêmement lentement, déphasé.
  const harmonics = [147, 196.5, 245.8].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = 0.028;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.021 + i * 0.009;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain).connect(g.gain);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (i - 1) * 0.45;
    osc.connect(g).connect(pan).connect(space);
    osc.start();
    lfo.start();
    return [osc, lfo];
  });

  // Pulses irréguliers : respirations graves localisées, jamais de tempo.
  const events = scheduleEvents(
    ctx,
    space,
    (c, o) =>
      spawnDriftingTone(c, o, {
        freqs: [73.4, 98, 123.5],
        type: "triangle",
        peakGain: 0.06,
        minDurS: 4,
        maxDurS: 10,
        filterHz: 350,
      }),
    7,
    22
  );

  return {
    output: out,
    dispose: () => {
      events.stop();
      drone.forEach((o) => o.stop());
      harmonics.flat().forEach((o) => o.stop());
    },
  };
};

/* ------------------------------------------------------------------ */
/* STILLNESS — presque rien, mais ce rien est magnifique                */
/* ------------------------------------------------------------------ */
const buildStillness: Builder = (ctx, destination) => {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);
  const space = buildSpace(ctx, out);

  // Souffle très large : deux rives décorrélées, très filtrées.
  const breaths = [-0.5, 0.55].map((panValue) => {
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuffer(ctx, 6);
    src.loop = true;
    src.loopStart = Math.random() * 3;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 170;
    const g = ctx.createGain();
    g.gain.value = 0.085;
    const pan = ctx.createStereoPanner();
    pan.pan.value = panValue;
    src.connect(filter).connect(g).connect(pan).connect(space);
    src.start();
    return src;
  });

  // Texture grave très lointaine.
  const deep = ctx.createOscillator();
  deep.type = "sine";
  deep.frequency.value = 55;
  const deepGain = ctx.createGain();
  deepGain.gain.value = 0.03;
  deep.connect(deepGain).connect(space);
  deep.start();

  // Événements extrêmement rares : un ton doux quelque part dans le champ.
  const events = scheduleEvents(
    ctx,
    space,
    (c, o) =>
      spawnDriftingTone(c, o, {
        freqs: [261.6, 329.6, 392],
        type: "sine",
        peakGain: 0.035,
        minDurS: 7,
        maxDurS: 14,
        filterHz: 900,
      }),
    18,
    45
  );

  return {
    output: out,
    dispose: () => {
      events.stop();
      breaths.forEach((b) => b.stop());
      deep.stop();
    },
  };
};

const BUILDERS: Record<Exclude<SoundscapeName, "off">, Builder> = {
  drift: buildDrift,
  orbit: buildOrbit,
  stillness: buildStillness,
};

/* ------------------------------------------------------------------ */
/* Moteur                                                              */
/* ------------------------------------------------------------------ */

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
