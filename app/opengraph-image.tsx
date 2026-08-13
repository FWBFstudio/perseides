import { ImageResponse } from "next/og";

/**
 * Image Open Graph : une affiche, pas une capture d'écran. Composition dédiée
 * au partage, générée par ImageResponse (aucune dépendance, aucun asset).
 * Fond pétrole, poussière d'étoiles, une traînée de météore, typographie.
 *
 * Un arc de globe en points a été essayé puis retiré : à cette échelle il se
 * lisait comme une trame régulière, pas comme une sphère, et il finissait par
 * toucher le texte. Le ciel et la traînée disent le sujet plus clairement.
 *
 * Une seule image toute l'année. Elle porte la marque, pas l'actualité : le
 * texte de partage suit le cycle de l'événement, l'image non. En générer une
 * par phase multiplierait le travail sans rien apporter à qui la voit passer.
 * Aucun mot daté ne doit donc y figurer.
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

        {/* Traînée de météore : une seule, fine, en biais. Le sujet de la
            page tient dans cette forme, sans qu'un mot ait à le dire. */}
        {Array.from({ length: 46 }, (_, i) => {
          const t = i / 45;
          return (
            <div
              key={`m${i}`}
              style={{
                position: "absolute",
                left: 250 + t * 300,
                top: 84 + t * 118,
                width: 2.6 - t * 1.4,
                height: 2.6 - t * 1.4,
                borderRadius: 99,
                background: `rgba(206, 232, 240, ${0.62 * (1 - t) ** 1.4})`,
              }}
            />
          );
        })}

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
        </div>
      </div>
    ),
    size
  );
}
