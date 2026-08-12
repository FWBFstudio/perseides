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
  reducedMotion: boolean;
}

const DOT_COLOR = { r: 148, g: 202, b: 216 };
const BASE_SPIN = 0.0032; // rad/s — dérive propre, très lente
const EASE = 0.045; // approche de la cible par frame (à 60 fps)

export default function WishGlobe({ target, spot, reducedMotion }: WishGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef(target);
  const spotRef = useRef(spot);

  useEffect(() => {
    targetRef.current = target;
  }, [target]);

  useEffect(() => {
    spotRef.current = spot;
  }, [spot]);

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
    let pulseClock = 0;
    let lastTime = performance.now();

    const dpr = Math.min(2, window.devicePixelRatio || 1);

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }
    resize();
    window.addEventListener("resize", resize);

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
      const radius = Math.min(w, h) * 0.42;

      emergence = Math.min(1, emergence + dt / 2.2);
      const spin = reducedMotion ? BASE_SPIN * 0.15 : BASE_SPIN;
      const ease = reducedMotion ? EASE * 0.6 : EASE;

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
      glow.addColorStop(0, `rgba(24, 42, 54, ${0.35 * emergence})`);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      const sinPitch = Math.sin(pitch);
      const cosPitch = Math.cos(pitch);
      const { r, g, b } = DOT_COLOR;
      const dotSize = Math.max(1, radius / 220);

      for (let i = 0; i < px.length; i++) {
        // Rotation yaw (axe Y) puis pitch (axe X).
        const x1 = px[i] * cosYaw + pz[i] * sinYaw;
        const z1 = -px[i] * sinYaw + pz[i] * cosYaw;
        const y2 = py[i] * cosPitch - z1 * sinPitch;
        const z2 = py[i] * sinPitch + z1 * cosPitch;

        if (z2 < -0.15) continue; // face cachée : rien (profondeur par absence)
        const sx = cx + x1 * radius;
        const sy = cy - y2 * radius;
        const depth = Math.max(0, Math.min(1, (z2 + 0.15) / 1.15));
        const alpha =
          emergence * (z2 < 0 ? 0.05 : 0.12 + 0.55 * depth * depth);
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
        ctx.fillRect(sx, sy, dotSize, dotSize);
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
          const sx = cx + x1 * radius;
          const sy = cy - y2 * radius;
          const breathe = reducedMotion
            ? 0.5
            : 0.5 + 0.5 * Math.sin((pulseClock / 2.6) * Math.PI * 2);
          const a = spotIntensity * emergence;

          // Halo doux
          const haloR = radius * (0.075 + 0.02 * breathe);
          const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
          halo.addColorStop(0, `rgba(127,214,226,${0.32 * a})`);
          halo.addColorStop(1, "rgba(127,214,226,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
          ctx.fill();

          // Anneau qui s'étend lentement puis s'efface (respiration)
          if (!reducedMotion) {
            const ringPhase = (pulseClock % 2.6) / 2.6;
            const ringR = radius * (0.03 + 0.09 * ringPhase);
            ctx.strokeStyle = `rgba(127,214,226,${0.3 * a * (1 - ringPhase)})`;
            ctx.lineWidth = Math.max(1, dpr * 0.6);
            ctx.beginPath();
            ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Cœur brillant
          ctx.fillStyle = `rgba(210,242,248,${0.95 * a})`;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.5, radius / 130), 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        pulseClock = 0;
      }

      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="h-full w-full"
      style={{ display: "block" }}
    />
  );
}
