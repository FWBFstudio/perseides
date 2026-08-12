import { ImageResponse } from "next/og";

/**
 * Image Open Graph : une affiche, pas une capture d'écran. Composition dédiée
 * au partage, générée par ImageResponse (aucune dépendance, aucun asset).
 * Fond pétrole, poussière d'étoiles, arc de globe en points cyan, typographie.
 */

export const alt = "Perseides. Find your place under the stars.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Points déterministes (générateur congruentiel) : rendu identique à chaque build. */
function stars(count: number, seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: next() * 1200,
    y: next() * 630,
    r: 0.6 + next() * 1.3,
    o: 0.12 + next() * 0.5,
  }));
}

/** Arc de globe : latitudes/longitudes projetées, seule la face visible. */
function globeDots() {
  const dots: { x: number; y: number; o: number }[] = [];
  const cx = 980;
  const cy = 600;
  const radius = 345;
  for (let lat = -80; lat <= 80; lat += 7) {
    const rowRadius = Math.cos((lat * Math.PI) / 180);
    const step = 7 / Math.max(0.25, rowRadius);
    for (let lon = -90; lon <= 90; lon += step) {
      const x = Math.cos((lat * Math.PI) / 180) * Math.sin((lon * Math.PI) / 180);
      const y = Math.sin((lat * Math.PI) / 180);
      const z = Math.cos((lat * Math.PI) / 180) * Math.cos((lon * Math.PI) / 180);
      if (z < 0.05) continue;
      const px = cx + x * radius;
      const py = cy - y * radius;
      if (py > 660 || px > 1240) continue;
      dots.push({ x: px, y: py, o: 0.16 + 0.62 * z });
    }
  }
  return dots;
}

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background:
            "linear-gradient(160deg, #02060b 0%, #04090f 55%, #08131d 100%)",
        }}
      >
        {stars(90, 20260812).map((star, i) => (
          <div
            key={`s${i}`}
            style={{
              position: "absolute",
              left: star.x,
              top: star.y,
              width: star.r * 2,
              height: star.r * 2,
              borderRadius: 99,
              background: `rgba(198, 224, 234, ${star.o})`,
            }}
          />
        ))}

        {globeDots().map((dot, i) => (
          <div
            key={`g${i}`}
            style={{
              position: "absolute",
              left: dot.x,
              top: dot.y,
              width: 3.4,
              height: 3.4,
              borderRadius: 99,
              background: `rgba(140, 206, 222, ${dot.o})`,
            }}
          />
        ))}

        <div
          style={{
            position: "absolute",
            left: 88,
            top: 208,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              fontSize: 92,
              fontWeight: 300,
              letterSpacing: 10,
              color: "#c8d3e2",
            }}
          >
            Perseides
          </div>
          <div
            style={{
              marginTop: 26,
              fontSize: 34,
              fontWeight: 300,
              color: "#8fd8e4",
              letterSpacing: 1,
            }}
          >
            Find your place under the stars.
          </div>
          <div
            style={{
              marginTop: 54,
              fontSize: 18,
              letterSpacing: 6,
              textTransform: "uppercase",
              color: "rgba(118, 135, 155, 0.85)",
            }}
          >
            Dark skies · Tonight · The wishing sky
          </div>
        </div>
      </div>
    ),
    size
  );
}
