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
 *   - deux souffles de bruit rose, très filtrés et écartés en stéréo. Ce sont
 *     eux qui portent la vitesse : leur coupure s'ouvre et leur niveau monte ;
 *   - deux sinusoïdes graves volontairement désaccordées de moins d'un hertz.
 *     Leur battement est ce qu'on entend comme une vibration, et son écart
 *     s'élargit avec la vitesse : plus on va vite, plus le grave palpite ;
 *   - une quinte très discrète, réservée à la poussée d'envoi.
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

export class FlightSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private coupures: BiquadFilterNode[] = [];
  private niveaux: GainNode[] = [];
  private graves: OscillatorNode[] = [];
  private graveGain: GainNode | null = null;
  private quinte: GainNode | null = null;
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
     * LE BATTEMENT. Deux sinusoïdes séparées d'une fraction de hertz créent
     * une pulsation lente d'amplitude, sans qu'aucune note ne soit audible
     * comme telle. C'est ce que l'oreille reçoit comme une vibration, et le
     * moyen le plus sobre de rendre un grave vivant.
     */
    this.graveGain = ctx.createGain();
    this.graveGain.gain.value = 0.03;
    this.graveGain.connect(espace);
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
    q.frequency.value = 82.4;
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

    for (const coupure of this.coupures) {
      // De la coupure de `stillness` à un souffle largement ouvert.
      coupure.frequency.linearRampToValueAtTime(170 + courbe * 1430, t + lisse);
    }
    for (const niveau of this.niveaux) {
      niveau.gain.linearRampToValueAtTime(0.085 + courbe * 0.4, t + lisse);
    }

    // Le grave enfle, et son battement s'accélère : de moins d'un hertz au
    // repos à plusieurs à pleine vitesse, ce qui fait passer une pulsation
    // lente à une vibration franche.
    this.graveGain.gain.linearRampToValueAtTime(0.03 + courbe * 0.34, t + lisse);
    if (this.graves[1]) {
      this.graves[1].frequency.linearRampToValueAtTime(55.4 + courbe * 4.2, t + lisse);
    }
    if (this.graves[0]) {
      this.graves[0].frequency.linearRampToValueAtTime(55 - courbe * 6, t + lisse);
    }

    // La quinte n'apparaît qu'au-delà de la croisière, et reste sous le reste.
    const haut = Math.max(0, (courbe - 0.5) / 0.5);
    this.quinte.gain.linearRampToValueAtTime(haut * 0.055, t + lisse);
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
