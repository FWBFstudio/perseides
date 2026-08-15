/**
 * SON DU VOL. Lourd, tenu, et qui enfle avec la vitesse.
 *
 * BASE : `stillness`, l'ambiance du ciel des vœux. Sa matière est exactement
 * la bonne pour un vol : du bruit rose très filtré et une sinusoïde grave,
 * passés dans l'espace diffus du projet. Le vol en reprend les briques plutôt
 * que d'inventer un timbre concurrent, et les deux mondes restent parents.
 *
 * ⚠️ CE QUI A ÉTÉ ÉCARTÉ, et pourquoi. La première version empilait deux dents
 * de scie désaccordées dans un passe-bas : c'est la recette d'un moteur
 * thermique, et ça sonnait comme tel. Un vaisseau n'a pas d'explosions, il a
 * une masse : du souffle, un grave sans harmoniques marquées, et un battement
 * lent. Aucun oscillateur à timbre riche n'a donc survécu.
 *
 * TROIS COUCHES, toutes pilotées par la même vitesse que le fond et la carte :
 *
 *   - deux souffles de bruit rose, très filtrés et écartés en stéréo. Ils
 *     donnent la texture, jamais la masse : ouverts trop haut, ils produisent
 *     un feulement, ce qui a été mesuré puis corrigé ;
 *   - deux sinusoïdes graves désaccordées de moins d'un hertz, doublées d'une
 *     version saturée. Le désaccord fait la vibration, la saturation fait le
 *     poids : sans elle, rien ne s'entend sur un haut-parleur de téléphone ;
 *   - une sous-octave, réservée à la poussée d'envoi.
 *
 * ⚠️ RÈGLE DU PROJET : jamais de lecture automatique.
 */

import { buildSpace, pinkNoiseBuffer } from "@/lib/audio/soundscape";

export const FLIGHT_SOUND_KEY = "perseides_invitation_sound";

/** Volume maître. `stillness` tourne à 0,3 ; le vol reste sous lui. */
const VOLUME = 0.26;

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

/**
 * Courbe de saturation douce. `k` règle le mordant : au-delà de 4 le sinus
 * s'aplatit en créneau et le son redevient une machine.
 */
function courbeDeSaturation(k: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const courbe = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    courbe[i] = Math.tanh(k * x);
  }
  return courbe;
}

export class FlightSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private coupures: BiquadFilterNode[] = [];
  private niveaux: GainNode[] = [];
  private graves: OscillatorNode[] = [];
  private graveGain: GainNode | null = null;
  private quinte: GainNode | null = null;
  private mordant: WaveShaperNode | null = null;
  private corps: GainNode | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private oscillateurs: OscillatorNode[] = [];

  /** À appeler depuis un geste utilisateur : Safari refuse autrement. */
  async start(): Promise<void> {
    if (this.ctx) return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    if (ctx.state === "suspended") await ctx.resume();

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    const espace = buildSpace(ctx, this.master);

    // Deux rives de souffle, décorrélées : le corps du son.
    const buffer = pinkNoiseBuffer(ctx, 6);
    for (const cote of [-0.55, 0.6]) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = Math.random() * 3;

      const coupure = ctx.createBiquadFilter();
      coupure.type = "lowpass";
      coupure.frequency.value = 170; // la valeur de `stillness` au repos
      coupure.Q.value = 0.9;

      const niveau = ctx.createGain();
      niveau.gain.value = 0.085;

      const pan = ctx.createStereoPanner();
      pan.pan.value = cote;

      src.connect(coupure).connect(niveau).connect(pan).connect(espace);
      src.start();

      this.sources.push(src);
      this.coupures.push(coupure);
      this.niveaux.push(niveau);
    }

    /**
     * LE CORPS DE LA BASSE, et son battement.
     *
     * Deux sinusoïdes séparées d'une fraction de hertz créent une pulsation
     * d'amplitude sans qu'aucune note ne s'entende : c'est la vibration. Une sinusoïde à 55 Hz est inaudible sur le
     * haut-parleur d'un téléphone : il ne descend pas si bas. Une basse de
     * club s'entend pourtant partout, parce qu'elle est SATURÉE : ce sont ses
     * harmoniques que les petites enceintes restituent, et l'oreille
     * reconstruit la fondamentale absente.
     *
     * La saturation reste douce, une tangente hyperbolique : elle épaissit
     * sans transformer le sinus en dent de scie, ce qui nous ramènerait au
     * moteur qu'on vient de fuir. Elle est branchée en parallèle du grave pur,
     * qui garde le poids sur les vraies enceintes.
     */
    this.mordant = ctx.createWaveShaper();
    this.mordant.curve = courbeDeSaturation(2.6);
    this.mordant.oversample = "2x";
    this.corps = ctx.createGain();
    this.corps.gain.value = 0;
    this.mordant.connect(this.corps).connect(espace);

    this.graveGain = ctx.createGain();
    this.graveGain.gain.value = 0.03;
    this.graveGain.connect(espace);
    this.graveGain.connect(this.mordant);
    for (const f of [55, 55.4]) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.connect(this.graveGain);
      o.start();
      this.graves.push(o);
      this.oscillateurs.push(o);
    }

    // La quinte de poussée : muette tant qu'on n'accélère pas.
    this.quinte = ctx.createGain();
    this.quinte.gain.value = 0;
    this.quinte.connect(espace);
    const q = ctx.createOscillator();
    q.type = "sine";
    q.frequency.value = 41.2;
    q.connect(this.quinte);
    q.start();
    this.oscillateurs.push(q);

    this.master.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 0.6);
  }

  /**
   * Suit la vitesse du vol, appelé à chaque image. Les rampes sont courtes
   * mais non nulles : un saut de paramètre s'entend comme un clic.
   */
  update(vitesse: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.graveGain || !this.quinte) return;
    const t = ctx.currentTime;
    const lisse = 0.09;
    const v = Math.max(0, Math.min(1, (vitesse - 0.8) / 8.2));
    // La montée n'est pas linéaire : l'oreille juge en puissance, et une
    // rampe droite paraîtrait molle au début puis brutale à la fin.
    const courbe = v * v * (3 - 2 * v);

    /**
     * Le souffle ne s'ouvre plus qu'à 640 Hz. À 1600, un bruit filtré à ce
     * niveau produit un feulement : c'est de l'air, pas de la masse. Il reste
     * la texture, il ne doit jamais devenir le sujet.
     */
    for (const coupure of this.coupures) {
      coupure.frequency.linearRampToValueAtTime(170 + courbe * 470, t + lisse);
    }
    for (const niveau of this.niveaux) {
      niveau.gain.linearRampToValueAtTime(0.085 + courbe * 0.14, t + lisse);
    }

    // Le grave prend toute la place que le souffle abandonne, et sa version
    // saturée monte plus vite encore : c'est elle qu'on entend sur un
    // téléphone, et c'est elle qui fait la masse.
    this.graveGain.gain.linearRampToValueAtTime(0.03 + courbe * 0.62, t + lisse);
    if (this.corps) {
      this.corps.gain.linearRampToValueAtTime(courbe * courbe * 0.5, t + lisse);
    }
    // Le battement reste une pulsation, pas un trémolo : au-delà de six hertz
    // on n'entend plus une basse qui respire mais une corde qui grésille.
    if (this.graves[1]) {
      this.graves[1].frequency.linearRampToValueAtTime(55.4 + courbe * 2.1, t + lisse);
    }
    if (this.graves[0]) {
      this.graves[0].frequency.linearRampToValueAtTime(55 - courbe * 3.2, t + lisse);
    }

    // La quinte n'apparaît qu'au-delà de la croisière, et reste sous le reste.
    const haut = Math.max(0, (courbe - 0.5) / 0.5);
    this.quinte.gain.linearRampToValueAtTime(haut * 0.12, t + lisse);
  }

  /** Fondu puis arrêt complet : rien ne doit survivre à la scène. */
  stop(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.5);

    const oscillateurs = this.oscillateurs;
    const sources = this.sources;
    setTimeout(() => {
      for (const o of oscillateurs) {
        try {
          o.stop();
        } catch {
          // Déjà arrêté.
        }
      }
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          // Déjà arrêté.
        }
      }
      void ctx.close();
    }, 700);

    this.ctx = null;
    this.oscillateurs = [];
    this.sources = [];
    this.graves = [];
    this.coupures = [];
    this.niveaux = [];
  }
}
