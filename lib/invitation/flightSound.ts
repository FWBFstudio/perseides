/**
 * SON DU VOL. Le grondement de la traversée.
 *
 * Web Audio, aucune dépendance, aucun fichier : le projet synthétise déjà ses
 * ambiances de la même façon. Trois couches, toutes pilotées par la MÊME
 * vitesse que le fond et la carte, pour qu'on entende ce qu'on voit.
 *
 *   - un grondement grave, deux dents de scie légèrement désaccordées passées
 *     dans un filtre passe-bas : c'est le corps du son ;
 *   - un souffle, bruit rose filtré en passe-bande, qui monte avec la vitesse
 *     et donne la sensation d'air déplacé ;
 *   - une résonance haute, très discrète, qui n'apparaît qu'à la poussée.
 *
 * Aucune mélodie, aucune note tenue reconnaissable : ce n'est pas une musique,
 * c'est un moteur.
 *
 * ⚠️ RÈGLE DU PROJET : jamais de lecture automatique. Le son ne démarre que si
 * l'utilisateur l'a demandé, et le choix est retenu pour la session comme
 * celui du ciel des vœux.
 */

export const FLIGHT_SOUND_KEY = "perseides_invitation_sound";

const VOLUME = 0.22;

/** L'utilisateur a-t-il déjà accepté le son des invitations ? */
export function flightSoundWanted(): boolean {
  if (typeof sessionStorage === "undefined") return false;
  return sessionStorage.getItem(FLIGHT_SOUND_KEY) === "on";
}

export function rememberFlightSound(on: boolean): void {
  try {
    sessionStorage.setItem(FLIGHT_SOUND_KEY, on ? "on" : "off");
  } catch {
    // Navigation privée : la préférence ne survit pas, sans conséquence.
  }
}

/** Bruit rose approché par filtrage de bruit blanc. Deux secondes bouclées. */
function souffleBuffer(ctx: AudioContext): AudioBuffer {
  const n = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const blanc = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + blanc * 0.099;
    b1 = 0.963 * b1 + blanc * 0.2965;
    b2 = 0.57 * b2 + blanc * 1.0526;
    d[i] = (b0 + b1 + b2 + blanc * 0.1848) * 0.22;
  }
  return buffer;
}

export class FlightSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private grondement: GainNode | null = null;
  private souffle: GainNode | null = null;
  private resonance: GainNode | null = null;
  private filtreGrave: BiquadFilterNode | null = null;
  private filtreSouffle: BiquadFilterNode | null = null;
  private oscillateurs: OscillatorNode[] = [];
  private source: AudioBufferSourceNode | null = null;

  /** À appeler depuis un geste utilisateur : Safari refuse autrement. */
  async start(): Promise<void> {
    if (this.ctx) return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    if (ctx.state === "suspended") await ctx.resume();

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // Le corps : deux dents de scie désaccordées, passées au passe-bas.
    this.filtreGrave = ctx.createBiquadFilter();
    this.filtreGrave.type = "lowpass";
    this.filtreGrave.frequency.value = 180;
    this.filtreGrave.Q.value = 0.7;
    this.grondement = ctx.createGain();
    this.grondement.gain.value = 0.9;
    this.filtreGrave.connect(this.grondement).connect(this.master);

    for (const detune of [-7, 6]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = 41;
      o.detune.value = detune;
      o.connect(this.filtreGrave);
      o.start();
      this.oscillateurs.push(o);
    }

    // L'air déplacé.
    this.filtreSouffle = ctx.createBiquadFilter();
    this.filtreSouffle.type = "bandpass";
    this.filtreSouffle.frequency.value = 620;
    this.filtreSouffle.Q.value = 0.8;
    this.souffle = ctx.createGain();
    this.souffle.gain.value = 0;
    this.filtreSouffle.connect(this.souffle).connect(this.master);

    this.source = ctx.createBufferSource();
    this.source.buffer = souffleBuffer(ctx);
    this.source.loop = true;
    this.source.connect(this.filtreSouffle);
    this.source.start();

    // La résonance de poussée, réservée aux vitesses hautes.
    this.resonance = ctx.createGain();
    this.resonance.gain.value = 0;
    this.resonance.connect(this.master);
    const aigu = ctx.createOscillator();
    aigu.type = "triangle";
    aigu.frequency.value = 196;
    aigu.connect(this.resonance);
    aigu.start();
    this.oscillateurs.push(aigu);

    this.master.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 0.5);
  }

  /**
   * Suit la vitesse du vol. Appelé à chaque image, donc les rampes sont très
   * courtes : elles lissent le pas sans jamais retarder la réponse.
   */
  update(vitesse: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.filtreGrave || !this.souffle || !this.resonance) return;
    const t = ctx.currentTime;
    const lisse = 0.08;
    const v = Math.max(0, Math.min(1, (vitesse - 0.8) / 8.2));

    // Le grave monte peu : c'est sa présence qui grandit, pas sa hauteur.
    this.filtreGrave.frequency.linearRampToValueAtTime(150 + v * 520, t + lisse);
    for (const o of this.oscillateurs.slice(0, 2)) {
      o.frequency.linearRampToValueAtTime(38 + v * 26, t + lisse);
    }
    this.souffle.gain.linearRampToValueAtTime(0.1 + v * 0.85, t + lisse);
    if (this.filtreSouffle) {
      this.filtreSouffle.frequency.linearRampToValueAtTime(520 + v * 1750, t + lisse);
    }
    // La résonance n'existe qu'au-delà de la croisière.
    const haut = Math.max(0, (v - 0.55) / 0.45);
    this.resonance.gain.linearRampToValueAtTime(haut * 0.05, t + lisse);
  }

  /** Fondu puis arrêt complet : rien ne doit survivre à la scène. */
  stop(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.45);
    const oscillateurs = this.oscillateurs;
    const source = this.source;
    setTimeout(() => {
      for (const o of oscillateurs) {
        try {
          o.stop();
        } catch {
          // Déjà arrêté.
        }
      }
      try {
        source?.stop();
      } catch {
        // Déjà arrêté.
      }
      void ctx.close();
    }, 600);
    this.ctx = null;
    this.oscillateurs = [];
    this.source = null;
  }
}
