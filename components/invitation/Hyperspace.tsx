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
 * PROFIL DE L'ENVOI. La poussée n'est pas un palier, c'est une courbe : on
 * pousse, on tient, puis on retombe. Sans la retombée, l'effet se coupe net à
 * pleine vitesse et l'oeil ne referme jamais le mouvement.
 *
 * Le temps est compté depuis l'entrée dans le régime, en secondes.
 */
function vitesseDeLEnvoi(t: number): number {
  if (t < 0.42) return 9.5; // la poussée, plein régime
  if (t < 0.72) return 6.5; // on tient, la carte est encore en vol
  return 1.6; // décélération : le tunnel se referme
}

/**
 * Densité. En plein écran, deux cent soixante traînées laissent le champ
 * clairsemé et l'effet ne prend pas ; au-delà d'environ six cents, le fond
 * se referme et concurrence la carte. Le compte s'adapte à la surface pour
 * qu'un grand écran ne soit pas plus vide qu'un téléphone.
 */
const DENSITE = 0.0016;
const NB_MIN = 700;
const NB_MAX = 1500;
/** Profondeur du volume traversé. Une étoile réapparaît au fond en sortant. */
const Z_MAX = 1;

interface Etoile {
  x: number;
  y: number;
  z: number;
  /** Décalage propre, pour que toutes ne battent pas ensemble. */
  phase: number;
}

/**
 * Le vol a deux régimes, et un seul plateau.
 *
 * On entre déjà en mouvement, puis on accélère jusqu'à une vitesse de
 * croisière, et on y reste : le fond ne se calme jamais tant que la carte est
 * là. Une version précédente retombait presque à l'arrêt une fois la carte
 * posée, ce qui coupait l'immersion au moment même où on regarde l'objet.
 *
 * L'envoi ouvre le second régime : nettement plus vite, et pour toute la durée
 * du départ.
 */
const VITESSE_INITIALE = 0.9;

const REGIMES: Record<Regime, { vitesse: number; tremble: number }> = {
  // La traversée et la tenue partagent le même plateau : rien ne ralentit.
  arriving: { vitesse: 2.3, tremble: 0.72 },
  held: { vitesse: 2.3, tremble: 0.72 },
  // L'envoi : on pousse, et on tient la poussée jusqu'au bout.
  leaving: { vitesse: 7.5, tremble: 1.5 },
  still: { vitesse: 0, tremble: 0 },
};

/**
 * Vitesse partagée. La carte doit vibrer AU RYTHME du fond, pas selon un
 * minuteur parallèle qui finirait par dériver. Une référence mutable suffit :
 * elle traverse les composants sans provoquer le moindre rendu.
 */
export interface Flux {
  vitesse: number;
}

export default function Hyperspace({
  regime,
  reducedMotion,
  flux,
}: {
  regime: Regime;
  reducedMotion: boolean;
  flux?: { current: Flux };
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const vise = useRef(REGIMES.arriving);
  // On entre en mouvement, pas à l'arrêt : le tunnel existe dès la première
  // image, et l'accélération se voit ensuite.
  const courant = useRef({ vitesse: VITESSE_INITIALE, tremble: 0.5 });

  const depuis = useRef(0);
  const regimeVu = useRef<Regime>("arriving");

  useEffect(() => {
    regimeVu.current = reducedMotion ? "still" : regime;
    vise.current = REGIMES[reducedMotion ? "still" : regime];
    depuis.current = 0;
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

      /**
       * Deux rythmes de montée. Vers la croisière, l'accélération doit se
       * VOIR : trop vive, on ne perçoit plus qu'une vitesse constante et le
       * décollage disparaît. Vers la poussée d'envoi, au contraire, elle doit
       * se prendre d'un coup. Le retour au calme, lui, se laisse venir.
       */
      depuis.current += dt;
      // L'envoi suit sa propre courbe ; les autres régimes visent un palier.
      const cible =
        regimeVu.current === "leaving"
          ? vitesseDeLEnvoi(depuis.current)
          : vise.current.vitesse;

      const monte = cible > courant.current.vitesse;
      const rapide = cible >= 6;
      const k = 1 - Math.exp(-(monte ? (rapide ? 9 : 1.5) : 2.6) * dt);
      courant.current.vitesse += (cible - courant.current.vitesse) * k;
      courant.current.tremble +=
        (vise.current.tremble - courant.current.tremble) * k;

      const v = courant.current.vitesse;
      if (flux) flux.current.vitesse = v;
      const cx = w / 2;
      const cy = h / 2;
      const focale = Math.max(w, h) * 0.62;

      ctx.clearRect(0, 0, w, h);

      /**
       * LE FOND MONTE EN BLEU AVEC LA VITESSE.
       *
       * C'est ce qui manquait le plus. Sur les références, le noir ne reste
       * noir qu'au ralenti : à pleine vitesse, la lumière des traînées sature
       * l'espace entre elles et le champ vire au bleu franc. Un fond
       * constamment noir donne des rayons sur du vide, jamais un tunnel
       * traversé.
       *
       * L'intensité ne démarre qu'au-delà de la croisière : en tenue, la carte
       * doit garder son contraste.
       */
      const chauffe = Math.max(0, Math.min(1, (v - 1.2) / 6.5));
      if (chauffe > 0.002) {
        const nappe = ctx.createRadialGradient(
          cx, cy, 0,
          cx, cy, Math.max(w, h) * 0.78
        );
        nappe.addColorStop(0, `rgba(58, 116, 186, ${(chauffe * 0.34).toFixed(3)})`);
        nappe.addColorStop(0.55, `rgba(74, 138, 206, ${(chauffe * 0.5).toFixed(3)})`);
        nappe.addColorStop(1, `rgba(96, 158, 220, ${(chauffe * 0.62).toFixed(3)})`);
        ctx.fillStyle = nappe;
        ctx.fillRect(0, 0, w, h);
      }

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

        /**
         * LONGUEUR DE TRAÎNÉE. Le segment entre deux images consécutives ne
         * fait que quelques pixels : on obtenait des points, pas des traits.
         * La traînée se dessine donc depuis une profondeur en arrière du point
         * courant, proportionnelle à la vitesse. C'est ce qui donne les longues
         * lignes qui partent du point de fuite.
         */
        // Les références montrent des traits qui traversent la moitié du
        // cadre : le coefficient précédent les gardait trop courts.
        const etirement = 1 + v * 0.78;
        const a = projeter(Math.min(Z_MAX, e.z * etirement));
        const b = projeter(e.z);
        void zAvant;

        // Hors cadre : inutile de peindre, et inutile de tester finement.
        if (b.sx < -60 || b.sx > w + 60 || b.sy < -60 || b.sy > h + 60) continue;

        const proximite = 1 - e.z / Z_MAX;
        // Le battement propre à chaque étoile évite une nappe uniforme.
        const scintille = 0.82 + 0.18 * Math.sin(horloge * 2.1 + e.phase);
        const alpha = Math.min(1, (0.2 + proximite * 0.95) * scintille);

        if (v > 0.12) {
          /**
           * Un dégradé par trait et par image, c'est jusqu'à quinze cents
           * objets créés soixante fois par seconde. Seules les traînées
           * proches, celles qu'on regarde vraiment, le méritent : les
           * lointaines sont fines et sombres, une couleur unie y est
           * indiscernable et coûte une allocation de moins.
           */
          if (proximite < 0.4) {
            ctx.strokeStyle = `rgba(150, 205, 240, ${(alpha * 0.6).toFixed(3)})`;
            ctx.lineWidth = 0.8 + proximite * 3;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
            continue;
          }

          // Un dégradé le long du trait : éteint côté point de fuite, vif à la
          // tête. Une ligne d'opacité constante se lit comme un rayon dessiné,
          // pas comme quelque chose qui file.
          const trait = ctx.createLinearGradient(a.sx, a.sy, b.sx, b.sy);
          // Bleu profond côté point de fuite, cyan au corps, presque blanc à
          // la tête : c'est cette montée en température qui fait la vitesse.
          trait.addColorStop(0, "rgba(84, 150, 214, 0)");
          trait.addColorStop(0.42, `rgba(116, 186, 232, ${(alpha * 0.42).toFixed(3)})`);
          trait.addColorStop(0.86, `rgba(178, 226, 248, ${(alpha * 0.92).toFixed(3)})`);
          trait.addColorStop(1, `rgba(236, 250, 255, ${alpha.toFixed(3)})`);
          ctx.strokeStyle = trait;
          ctx.lineWidth = 0.8 + proximite * 3;
          ctx.lineCap = "round";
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

      /**
       * LE COEUR EST SOMBRE, et non lumineux.
       *
       * Erreur de lecture de ma part au départ : j'avais posé une lueur claire
       * au point de fuite. Sur les références, c'est l'inverse. Le centre est
       * un disque noir, le vide vers lequel on fonce, et c'est son contraste
       * avec les traînées qui creuse la profondeur. Peint APRÈS les traits,
       * pour les couper net à l'approche du centre.
       */
      if (v > 0.4) {
        const rayon = Math.min(w, h) * (0.05 + Math.min(0.1, v * 0.016));
        const coeur = ctx.createRadialGradient(cx, cy, 0, cx, cy, rayon);
        coeur.addColorStop(0, "rgba(4, 9, 18, 0.97)");
        coeur.addColorStop(0.55, "rgba(5, 12, 24, 0.82)");
        coeur.addColorStop(1, "rgba(6, 14, 28, 0)");
        ctx.fillStyle = coeur;
        ctx.beginPath();
        ctx.arc(cx, cy, rayon, 0, Math.PI * 2);
        ctx.fill();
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
  }, [reducedMotion, flux]);

  if (reducedMotion) return null;

  return <canvas ref={canvas} className="inv-hyperspace" aria-hidden />;
}
