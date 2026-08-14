import Link from "next/link";
import { LOVABLE_URL, SOCIAL_LINKS } from "@/lib/social";
import { STRINGS, type Lang } from "@/lib/i18n";

const ICONS: { key: keyof typeof SOCIAL_LINKS; label: string; path: string }[] = [
  {
    key: "x",
    label: "X",
    path: "M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.41l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.59l5.24 6.93zm-1.29 19.5h2.04L6.49 3.24H4.3z",
  },
  {
    key: "instagram",
    label: "Instagram",
    path: "M12 2.16c3.2 0 3.58.01 4.85.07 3.25.15 4.77 1.69 4.92 4.92.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.15 3.23-1.66 4.77-4.92 4.92-1.27.06-1.64.07-4.85.07s-3.58-.01-4.85-.07c-3.26-.15-4.77-1.7-4.92-4.92-.06-1.27-.07-1.64-.07-4.85s.01-3.58.07-4.85C2.38 3.92 3.9 2.38 7.15 2.23 8.42 2.17 8.8 2.16 12 2.16M12 0C8.74 0 8.33.01 7.05.07 2.7.27.27 2.69.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.2 4.36 2.62 6.78 6.98 6.98 1.28.06 1.69.07 4.95.07s3.67-.01 4.95-.07c4.35-.2 6.78-2.62 6.98-6.98.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95C23.73 2.7 21.31.27 16.95.07 15.67.01 15.26 0 12 0m0 5.84A6.16 6.16 0 1 0 18.16 12 6.16 6.16 0 0 0 12 5.84m0 10.15A4 4 0 1 1 16 12a4 4 0 0 1-4 4m6.4-11.85a1.44 1.44 0 1 0 1.44 1.44 1.44 1.44 0 0 0-1.44-1.44",
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    path: "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05a3.74 3.74 0 0 1 3.37-1.85c3.6 0 4.27 2.37 4.27 5.46zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12M7.12 20.45H3.55V9h3.57zM22.22 0H1.77A1.75 1.75 0 0 0 0 1.73v20.54A1.75 1.75 0 0 0 1.77 24h20.45A1.76 1.76 0 0 0 24 22.27V1.73A1.76 1.76 0 0 0 22.22 0",
  },
];

/**
 * Signature de bas de page : crédit, pages annexes, réseaux.
 *
 * Le footer tirait sa discrétion de son opacité, à 40 % du gris `muted`, ce qui
 * le laissait à 1,6:1 sur le fond de page : illisible plutôt que discret. Il la
 * tient de sa taille, de son interlettrage et de sa place en bas de page. La
 * couleur est pleine, à 5,4:1, et les icônes au-dessus du seuil des composants.
 *
 * TROIS RANGS EXPLICITES, et non un seul rang qui se replie. Le repli plaçait
 * les icônes au milieu du crédit et laissait « Confidentialité » seule en bas :
 * l'ordre changeait avec la largeur de l'écran. Chaque rang est désormais une
 * ligne à part, identique partout.
 */
const RANG = "flex flex-wrap items-center justify-center";

const LIEN =
  "pressable inline-flex min-h-10 items-center rounded px-2 text-[0.66rem] tracking-[0.12em] text-muted underline-offset-2 hover:text-foreground";

export default function Footer({ lang }: { lang: Lang }) {
  const t = STRINGS[lang];
  const links = ICONS.filter((icon) => SOCIAL_LINKS[icon.key]);

  return (
    <footer className="relative z-10 flex flex-col items-center pt-0.5 pb-0">
      <div className={RANG}>
        {/* Même hauteur de boîte que le lien qui suit : un texte plus court
            désalignerait le rang. */}
        <span className="inline-flex min-h-10 items-center pl-1 text-[0.66rem] tracking-[0.12em] text-muted">
          {t.madeBy} {t.withLovable}
        </span>
        {/* Padding resserré : le crédit doit se lire comme une phrase, pas
            comme deux blocs séparés par le cumul des marges. */}
        <a
          href={LOVABLE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${LIEN} px-1.5`}
        >
          Lovable
        </a>
      </div>

      <div className={RANG}>
        <Link href="/how-it-works" className={LIEN}>
          {t.howItWorksShort}
        </Link>
        <Link href="/privacy" className={LIEN}>
          {t.privacyLink}
        </Link>
      </div>

      {/* Les réseaux forment leur propre rang, en bas, comme une signature.
          La cible fait 36 × 40 : trois cibles carrées de 44 px ne peuvent pas
          se toucher sans laisser 26 px entre les glyphes, c'est de la
          géométrie. La largeur cède donc, jamais la hauteur, et l'aire reste à
          2,5 fois le minimum exigé. Le glyphe grandit en compensation. */}
      <div className={`${RANG} gap-x-0`}>
        {links.map((icon) => (
          <a
            key={icon.key}
            href={SOCIAL_LINKS[icon.key]!}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={icon.label}
            className="pressable inline-flex h-10 w-9 items-center justify-center rounded text-muted/75 hover:text-foreground"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-[17px] w-[17px]" aria-hidden>
              <path d={icon.path} />
            </svg>
          </a>
        ))}
      </div>
    </footer>
  );
}
