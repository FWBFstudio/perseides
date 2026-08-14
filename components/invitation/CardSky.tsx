"use client";

import { useEffect, useRef, useState } from "react";

/**
 * FRAGMENT DE CIEL. Un arc de globe, coupé par le bas de la carte.
 *
 * Le globe entier ne va pas à un format vertical : réduit pour tenir dans la
 * largeur, il devient une bille et perd la courbure qui le rend lisible. Un
 * arc coupé garde la courbure, occupe la largeur, et laisse le vide au-dessus
 * du texte. C'est la même leçon que l'affiche de partage, où un globe complet
 * s'était mis à ressembler à une trame.
 *
 * DESSINÉ UNE FOIS, jamais réanimé. L'inclinaison de la carte est portée par
 * le compositeur ; redessiner six mille points à chaque image pour un objet
 * qu'on incline de huit degrés serait payer très cher un mouvement que le GPU
 * fait gratuitement. Seul le point du rendez-vous respire, et c'est du CSS.
 */

/** Latitude et longitude du point mis en avant, pour l'orientation de l'arc. */
export interface SkyPoint {
  lat: number;
  lon: number;
}

const DOT_CSS = 1.6;

export default function CardSky({ point }: { point: SkyPoint }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let annule = false;

    (async () => {
      const plat: number[] = await fetch("/globe/land-dots.json")
        .then((r) => r.json())
        .catch(() => []);
      if (annule || !el) return;

      const parent = el.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;

      const ctx = el.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      /**
       * Cadrage. Un rayon trop grand ne montre qu'un fragment très zoomé, où
       * les points de terre sont trop espacés pour dessiner autre chose que
       * des amas : la courbure disparaît et le globe cesse d'être lisible.
       * Le rayon reste donc proche de la largeur de la carte, et le centre
       * descend sous le bord bas pour n'en garder que la calotte.
       */
      const radius = w * 0.62;
      const cx = w / 2;
      const cy = h * 0.58 + radius * 0.34;

      // La sphère tourne pour amener le point du rendez-vous face à nous : il
      // tombe alors au centre de la calotte, là où la densité est la plus forte.
      const yaw = (point.lon * Math.PI) / 180 - Math.PI / 2;
      const pitch = (point.lat * Math.PI) / 180;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      /** Projection orthographique. Voir WISHING_SKY.md pour l'échange X/Z. */
      const projeter = (latDeg: number, lonDeg: number) => {
        const la = (latDeg * Math.PI) / 180;
        const lo = (lonDeg * Math.PI) / 180;
        const x = Math.cos(la) * Math.cos(lo);
        const y = Math.sin(la);
        const z = Math.cos(la) * Math.sin(lo);
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y1 = y * cosP - z1 * sinP;
        const z2 = y * sinP + z1 * cosP;
        return { sx: cx - x1 * radius, sy: cy - y1 * radius, depth: z2 };
      };

      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i + 1 < plat.length; i += 2) {
        const { sx, sy, depth } = projeter(plat[i], plat[i + 1]);
        if (depth < 0.02) continue;
        if (sy < -DOT_CSS || sy > h + DOT_CSS) continue;
        ctx.fillStyle = `rgba(150, 196, 214, ${(0.16 + 0.5 * depth).toFixed(3)})`;
        ctx.fillRect(Math.round(sx), Math.round(sy), DOT_CSS, DOT_CSS);
      }

      const p = projeter(point.lat, point.lon);
      setSpot({ x: p.sx, y: p.sy });
    })();

    return () => {
      annule = true;
    };
  }, [point.lat, point.lon]);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[38%] overflow-hidden">
      <canvas ref={canvas} aria-hidden />
      {spot && (
        <span
          className="inv-pulse"
          style={{ left: `${spot.x}px`, top: `${spot.y}px` }}
          aria-hidden
        />
      )}
    </div>
  );
}
