"use client";

import { useEffect, useRef } from "react";

/**
 * HYPERESPACE. Le fond derrière la carte, et le grondement autour.
 *
 * Des étoiles qui fuient depuis un point de fuite central, en traînées d'autant
 * plus longues qu'elles vont vite. C'est la lecture classique du saut en
 * vitesse, et elle tient à trois choses : la perspective, l'allongement, et
 * l'accélération vers les bords.
 *
 * Le régime suit la scène. Il monte pendant que la carte arrive, se calme
 * pendant qu'on la tient, et repart quand on l'envoie : le fond raconte la
 * même chose que l'objet, un cran plus bas.
 *
 * CANVAS 2D, pas de moteur 3D. Le projet dessine déjà six mille points de
 * globe de cette façon, et une étoile filante n'a besoin que d'un segment et
 * d'une opacité. La profondeur vient de la division par z, pas d'une caméra.
 */

/** Régimes du fond, entre 0 (immobile) et 1 (plein saut). */
export type Regime = "arriving" | "held" | "leaving" | "still";

/**
 * Densité. En plein écran, deux cent soixante traînées laissent le champ
 * clairsemé et l'effet ne prend pas ; au-delà d'environ six cents, le fond
 * se referme et concurrence la carte. Le compte s'adapte à la surface pour
 * qu'un grand écran ne soit pas plus vide qu'un téléphone.
 */
const DENSITE = 0.00055;
const NB_MIN = 260;
const NB_MAX = 620;
/** Profondeur du volume traversé. Une étoile réapparaît au fond en sortant. */
const Z_MAX = 1;

interface Etoile {
  x: number;
  y: number;
  z: number;
  /** Décalage propre, pour que toutes ne battent pas ensemble. */
  phase: number;
}

const REGIMES: Record<Regime, { vitesse: number; tremble: number }> = {
  // La traversée : le fond emmène le regard vers nous.
  arriving: { vitesse: 1, tremble: 1 },
  // Tenue : presque immobile. Un souffle, pas un moteur.
  held: { vitesse: 0.075, tremble: 0.16 },
  // L'envoi : le fond repart, plus fort qu'à l'arrivée.
  leaving: { vitesse: 1.35, tremble: 1.25 },
  still: { vitesse: 0, tremble: 0 },
};

export default function Hyperspace({
  regime,
  reducedMotion,
}: {
  regime: Regime;
  reducedMotion: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const vise = useRef(REGIMES.arriving);
  const courant = useRef({ vitesse: 0, tremble: 0 });

  useEffect(() => {
    vise.current = REGIMES[reducedMotion ? "still" : regime];
  }, [regime, reducedMotion]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || reducedMotion) return;
    const ctx = el.getContext("2d", { alpha: true });
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    const dimensionner = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    dimensionner();
    window.addEventListener("resize", dimensionner);

    // Semis initial. `z` porte la profondeur : plus il est petit, plus
    // l'étoile est proche, donc rapide, longue et lumineuse.
    const nb = Math.round(
      Math.max(NB_MIN, Math.min(NB_MAX, w * h * DENSITE))
    );
    /**
     * Étalement latéral. À plus ou moins un, la division par z projette la
     * plupart des étoiles hors cadre avant qu'on les voie : mesuré, il ne
     * restait qu'une centaine de pixels peints sur plus d'un million. Resserré,
     * le semis naît dans le champ et le traverse.
     */
    const neuve = (): Etoile => ({
      x: (Math.random() - 0.5) * 1.15,
      y: (Math.random() - 0.5) * 1.15,
      z: 0.12 + Math.random() * (Z_MAX - 0.12),
      phase: Math.random() * Math.PI * 2,
    });
    const etoiles: Etoile[] = Array.from({ length: nb }, neuve);

    let frame = 0;
    let dernier = performance.now();
    let horloge = 0;

    const boucle = (maintenant: number) => {
      const dt = Math.min((maintenant - dernier) / 1000, 0.05);
      dernier = maintenant;
      horloge += dt;

      // Le régime se rejoint progressivement : un changement sec se verrait
      // comme une coupure de montage.
      const k = 1 - Math.exp(-3.2 * dt);
      courant.current.vitesse +=
        (vise.current.vitesse - courant.current.vitesse) * k;
      courant.current.tremble +=
        (vise.current.tremble - courant.current.tremble) * k;

      const v = courant.current.vitesse;
      const cx = w / 2;
      const cy = h / 2;
      const focale = Math.max(w, h) * 0.62;

      ctx.clearRect(0, 0, w, h);

      for (const e of etoiles) {
        const zAvant = e.z;
        e.z -= v * dt * 0.55;
        if (e.z <= 0.05) {
          // Repartie au fond, ailleurs : sans quoi le semis se creuse.
          Object.assign(e, neuve(), { z: Z_MAX });
          continue;
        }

        const projeter = (z: number) => ({
          sx: cx + (e.x * focale) / z,
          sy: cy + (e.y * focale) / z,
        });
        const a = projeter(zAvant);
        const b = projeter(e.z);

        // Hors cadre : inutile de peindre, et inutile de tester finement.
        if (b.sx < -60 || b.sx > w + 60 || b.sy < -60 || b.sy > h + 60) continue;

        const proximite = 1 - e.z / Z_MAX;
        // Le battement propre à chaque étoile évite une nappe uniforme.
        const scintille = 0.82 + 0.18 * Math.sin(horloge * 2.1 + e.phase);
        const alpha = Math.min(0.95, (0.14 + proximite * 0.78) * scintille);

        if (v > 0.12) {
          // En vitesse, l'étoile devient un segment : c'est l'allongement qui
          // dit le mouvement, bien plus que le déplacement lui-même.
          ctx.strokeStyle = `rgba(198, 226, 240, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.6 + proximite * 1.5;
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        } else {
          // Au repos, un simple point : un segment figé se lirait comme un
          // trait mort.
          ctx.fillStyle = `rgba(198, 226, 240, ${(alpha * 0.85).toFixed(3)})`;
          const r = 1.1 + proximite * 1.5;
          ctx.fillRect(b.sx - r / 2, b.sy - r / 2, r, r);
        }
      }

      // LE GRONDEMENT. Un tremblement de quelques pixels, jamais régulier :
      // deux sinusoïdes de périodes premières entre elles suffisent à ce que
      // l'œil n'y entende pas de boucle.
      const t = courant.current.tremble;
      if (t > 0.01) {
        const ax = Math.sin(horloge * 37) * 0.9 + Math.sin(horloge * 61) * 0.5;
        const ay = Math.cos(horloge * 43) * 0.9 + Math.cos(horloge * 71) * 0.5;
        el.style.transform = `translate3d(${(ax * t).toFixed(2)}px, ${(ay * t).toFixed(2)}px, 0)`;
      } else if (el.style.transform) {
        el.style.transform = "";
      }

      frame = requestAnimationFrame(boucle);
    };

    frame = requestAnimationFrame(boucle);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", dimensionner);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return <canvas ref={canvas} className="inv-hyperspace" aria-hidden />;
}
