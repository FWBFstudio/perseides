"use client";

import { useEffect, useRef } from "react";

/**
 * Globe de points — Canvas 2D custom, zéro dépendance.
 *
 * ~5 900 points de continents (précalculés depuis Natural Earth / GeoJSON,
 * chargés en JSON), projetés en orthographique avec rotation propre. Choix
 * délibéré face à Three.js : bundle nul, contrôle esthétique total, 60 fps
 * trivial pour quelques milliers de points, dégradation naturelle.
 *
 * Non interactif (décision produit) : le globe vit seul. La seule entrée est
 * `target` (lat/lon), vers lequel il s'oriente lentement — jamais de snap :
 * easing exponentiel (~4 %/frame), chemin le plus court en longitude.
 */

interface WishGlobeProps {
  /** Orientation cible (centroïde pays), null = dérive libre. */
  target: { lat: number; lon: number } | null;
  /**
   * Origine du vœu courant : petit cœur brillant + halo cyan + pulsation
   * lente (~2.6 s) — une étoile qui respire, pas un marqueur. null = éteint
   * (extinction douce, jamais de coupure sèche).
   */
  spot: { lat: number; lon: number } | null;
  /**
   * Connecteur spot → card : chapelet de points cyan légèrement courbe,
   * qui s'estompe en approchant de la card (même univers que le globe).
   */
  connector: boolean;
  reducedMotion: boolean;
}

const DOT_COLOR = { r: 176, g: 222, b: 234 };

/**
 * Réglages visuels par famille d'écran.
 *
 * Le globe disparaissait sur mobile réel pour une raison de rendu, pas de
 * couleur : la taille des points était dérivée du rayon en pixels CANVAS
 * (radius / 220). Sur un iPhone (petit rayon CSS, dpr 2 ou 3), cela donnait
 * des points de 0,7 à 0,9 px CSS, donc sous-pixel : le navigateur étalait
 * leur alpha par antialiasing et la luminosité perçue chutait de moitié.
 * La taille est désormais exprimée en pixels CSS puis convertie via le dpr,
 * et les coordonnées sont arrondies pour éviter tout étalement.
 */
const GLOBE_VISUALS = {
  mobile: {
    radiusWidthRatio: 0.53,
    radiusHeightRatio: 0.54,
    dotSizeCss: 1.75,
    frontBase: 0.34,
    frontDepth: 0.62,
    backBrightness: 0.1,
    haloIntensity: 0.58,
    spotHalo: 0.6,
    connectorAlpha: 0.95,
  },
  desktop: {
    radiusWidthRatio: 0.46,
    radiusHeightRatio: 0.52,
    dotSizeCss: 1.65,
    frontBase: 0.26,
    frontDepth: 0.64,
    backBrightness: 0.08,
    haloIntensity: 0.5,
    spotHalo: 0.5,
    connectorAlpha: 0.85,
  },
} as const;

/** Un écran étroit est traité comme mobile, quel que soit son dpr. */
const MOBILE_MAX_CSS_WIDTH = 768;
const BASE_SPIN = 0.0032; // rad/s — dérive propre, très lente
/**
 * Convergence vers la cible exprimée par SECONDE, pas par frame : quand
 * l'onglet passe en arrière-plan, requestAnimationFrame est suspendu alors
 * que les timers de la chorégraphie continuent. Un easing par frame laissait
 * alors le globe orienté sur le vœu précédent pendant que la card affichait
 * déjà le suivant. L'easing temporel rattrape le retard.
 */
const EASE_RATE = 2.7; // ≈ 4,5 %/frame à 60 fps

export default function WishGlobe({
  target,
  spot,
  connector,
  reducedMotion,
}: WishGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef(target);
  const spotRef = useRef(spot);
  const connectorRef = useRef(connector);

  useEffect(() => {
    targetRef.current = target;
  }, [target]);

  useEffect(() => {
    spotRef.current = spot;
  }, [spot]);

  useEffect(() => {
    connectorRef.current = connector;
  }, [connector]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let disposed = false;
    // Vecteurs unitaires des points de terre.
    let px: Float32Array = new Float32Array(0);
    let py: Float32Array = new Float32Array(0);
    let pz: Float32Array = new Float32Array(0);

    // Rotation courante (radians) : yaw = longitude, pitch = latitude.
    let yaw = 0.6;
    let pitch = 0.45;
    let emergence = 0; // 0 → 1 à l'initialisation
    let spotIntensity = 0; // 0 → 1 quand un vœu est présent
    let connectorIntensity = 0; // 0 → 1 quand la card est reliée
    let pulseClock = 0;
    let lastTime = performance.now();

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let visuals: (typeof GLOBE_VISUALS)[keyof typeof GLOBE_VISUALS] =
      GLOBE_VISUALS.desktop;
    let dotPx = 2;

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      visuals =
        rect.width <= MOBILE_MAX_CSS_WIDTH
          ? GLOBE_VISUALS.mobile
          : GLOBE_VISUALS.desktop;
      // Taille définie en pixels CSS, convertie en pixels canvas : jamais
      // sous-pixel, quelle que soit la densité de l'écran. On n'arrondit
      // qu'au-delà de dpr 1, où l'alignement sur la grille physique rend les
      // points plus nets ; en dpr 1 l'arrondi les épaissirait inutilement.
      const raw = visuals.dotSizeCss * dpr;
      dotPx = dpr >= 2 ? Math.max(1, Math.round(raw)) : Math.max(1, raw);
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    // Au retour d'arrière-plan, la chorégraphie a continué sans le rendu :
    // on aligne le globe sur sa cible sans animation de rattrapage.
    function snapToTarget() {
      if (document.hidden) return;
      const t = targetRef.current;
      if (!t) return;
      yaw = (t.lon * Math.PI) / 180 - Math.PI / 2;
      pitch = (t.lat * Math.PI) / 180;
      lastTime = performance.now();
    }
    document.addEventListener("visibilitychange", snapToTarget);

    fetch("/globe/land-dots.json")
      .then((r) => r.json())
      .then((flat: number[]) => {
        const n = flat.length / 2;
        px = new Float32Array(n);
        py = new Float32Array(n);
        pz = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const lat = (flat[i * 2] * Math.PI) / 180;
          const lon = (flat[i * 2 + 1] * Math.PI) / 180;
          px[i] = Math.cos(lat) * Math.cos(lon);
          py[i] = Math.sin(lat);
          pz[i] = Math.cos(lat) * Math.sin(lon);
        }
      })
      .catch(() => {});

    function frame(now: number) {
      if (disposed || !canvas || !ctx) return;
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(
        w * visuals.radiusWidthRatio,
        h * visuals.radiusHeightRatio
      );

      emergence = Math.min(1, emergence + dt / 2.2);
      const spin = reducedMotion ? BASE_SPIN * 0.15 : BASE_SPIN;
      const rate = reducedMotion ? EASE_RATE * 0.6 : EASE_RATE;
      const ease = 1 - Math.exp(-rate * dt);

      const t = targetRef.current;
      if (t) {
        // Orientation : le point (lat, lon) doit arriver au centre de la face
        // visible — sin(lon − yaw) = 1 ⇒ yaw = lon − 90°.
        const targetYaw = (t.lon * Math.PI) / 180 - Math.PI / 2;
        const targetPitch = (t.lat * Math.PI) / 180;
        let dYaw = targetYaw - yaw;
        dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw)); // chemin le plus court
        yaw += dYaw * ease;
        pitch += (targetPitch - pitch) * ease;
      } else {
        yaw -= spin * dt * 60 * 0.016;
      }

      ctx.clearRect(0, 0, w, h);

      // Halo d'émergence — le globe sort de l'obscurité.
      const glow = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.35);
      glow.addColorStop(
        0,
        `rgba(28, 50, 64, ${visuals.haloIntensity * emergence})`
      );
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      const sinPitch = Math.sin(pitch);
      const cosPitch = Math.cos(pitch);
      const { r, g, b } = DOT_COLOR;


      for (let i = 0; i < px.length; i++) {
        // Rotation yaw (axe Y) puis pitch (axe X).
        const x1 = px[i] * cosYaw + pz[i] * sinYaw;
        const z1 = -px[i] * sinYaw + pz[i] * cosYaw;
        const y2 = py[i] * cosPitch - z1 * sinPitch;
        const z2 = py[i] * sinPitch + z1 * cosPitch;

        if (z2 < -0.15) continue; // face cachée : rien (profondeur par absence)
        // -x1 : la construction des vecteurs place l'est sur les x négatifs.
        // Sans ce signe, le globe est rendu en miroir (est et ouest inversés).
        const sx = cx - x1 * radius;
        const sy = cy - y2 * radius;
        const depth = Math.max(0, Math.min(1, (z2 + 0.15) / 1.15));
        const alpha =
          emergence *
          (z2 < 0
            ? visuals.backBrightness
            : visuals.frontBase + visuals.frontDepth * depth * depth);
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
        // Coordonnées entières : un point posé sur une demi-position verrait
        // son alpha réparti sur plusieurs pixels et perdrait sa densité.
        ctx.fillRect(Math.round(sx), Math.round(sy), dotPx, dotPx);
      }

      // Spot du vœu : émergence/extinction douces + respiration lente.
      const s = spotRef.current;
      spotIntensity = Math.max(
        0,
        Math.min(1, spotIntensity + (s ? dt / 1.1 : -dt / 0.9))
      );
      if (spotIntensity > 0.01 && s) {
        pulseClock += dt;
        const lat = (s.lat * Math.PI) / 180;
        const lon = (s.lon * Math.PI) / 180;
        const vx = Math.cos(lat) * Math.cos(lon);
        const vy = Math.sin(lat);
        const vz = Math.cos(lat) * Math.sin(lon);
        const x1 = vx * cosYaw + vz * sinYaw;
        const z1 = -vx * sinYaw + vz * cosYaw;
        const y2 = vy * cosPitch - z1 * sinPitch;
        const z2 = vy * sinPitch + z1 * cosPitch;
        if (z2 > 0.05) {
          const sx = cx - x1 * radius; // même convention que les continents
          const sy = cy - y2 * radius;
          const breathe = reducedMotion
            ? 0.5
            : 0.5 + 0.5 * Math.sin((pulseClock / 2.6) * Math.PI * 2);
          const a = spotIntensity * emergence;

          // Halo doux
          const haloR = radius * (0.09 + 0.025 * breathe);
          const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
          halo.addColorStop(0, `rgba(127,214,226,${visuals.spotHalo * a})`);
          halo.addColorStop(1, "rgba(127,214,226,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
          ctx.fill();

          // Anneau qui s'étend lentement puis s'efface (respiration)
          if (!reducedMotion) {
            const ringPhase = (pulseClock % 2.6) / 2.6;
            const ringR = radius * (0.035 + 0.1 * ringPhase);
            ctx.strokeStyle = `rgba(127,214,226,${0.38 * a * (1 - ringPhase)})`;
            ctx.lineWidth = Math.max(1, dpr * 0.7);
            ctx.beginPath();
            ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Cœur brillant
          ctx.fillStyle = `rgba(216,245,250,${0.98 * a})`;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.8, radius / 115), 0, Math.PI * 2);
          ctx.fill();

          // Connecteur : chapelet de points cyan, légèrement courbe, qui
          // s'estompe en montant vers la card (au-dessus du canvas).
          connectorIntensity = Math.max(
            0,
            Math.min(
              1,
              connectorIntensity + (connectorRef.current ? dt / 0.9 : -dt / 0.5)
            )
          );
          if (connectorIntensity > 0.02) {
            const ax = cx;
            const ay = -6 * dpr; // ancre : juste au-dessus du canvas (la card)
            const mx = (sx + ax) / 2 + (sx < cx ? 1 : -1) * radius * 0.09;
            const my = (sy + ay) / 2;
            const steps = 22;
            // reduced-motion : apparition sans dessin progressif
            const progress = reducedMotion ? 1 : connectorIntensity;
            const shown = Math.floor(steps * progress);
            for (let k = 1; k <= shown; k++) {
              const p = k / steps;
              const q = 1 - p;
              const dxp = q * q * sx + 2 * q * p * mx + p * p * ax;
              const dyp = q * q * sy + 2 * q * p * my + p * p * ay;
              const fade = 1 - p * 0.5; // s'efface en approchant de la card
              ctx.fillStyle = `rgba(160,228,238,${visuals.connectorAlpha * a * connectorIntensity * fade})`;
              ctx.beginPath();
              ctx.arc(dxp, dyp, Math.max(1.2, dpr * 1.15), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      } else {
        pulseClock = 0;
        connectorIntensity = 0;
      }

      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", snapToTarget);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="absolute inset-0 h-full w-full"
      style={{ display: "block" }}
    />
  );
}
