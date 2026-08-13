import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { Geist } from "next/font/google";
import { analyticsEnabled } from "@/lib/debug";
import { pickLang } from "@/lib/i18n";
import {
  openGraphFor,
  SITE_NAME,
  SITE_URL,
  twitterFor,
} from "@/lib/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const DESCRIPTIONS = {
  fr: "Trouve le meilleur endroit pour observer le ciel ce soir, et découvre les vœux confiés au ciel ailleurs dans le monde.",
  en: "Find the best place to watch the sky tonight, and see the wishes people elsewhere have sent into the night.",
} as const;

/**
 * Metadata localisée FR/EN selon la même règle que l'interface. L'image Open
 * Graph reste universelle (anglais) : une preview fiable prime sur une
 * localisation fragile côté crawler.
 */
export async function generateMetadata(): Promise<Metadata> {
  const lang = pickLang((await headers()).get("accept-language"));
  const description = DESCRIPTIONS[lang];

  return {
    metadataBase: new URL(SITE_URL),
    title: { default: SITE_NAME, template: `%s` },
    description,
    applicationName: SITE_NAME,
    alternates: { canonical: "/" },
    openGraph: openGraphFor({
      title: SITE_NAME,
      description,
      url: "/",
      lang,
    }),
    twitter: twitterFor({ title: SITE_NAME, description }),
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#04090f",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = pickLang((await headers()).get("accept-language"));
  const mesure = analyticsEnabled();
  return (
    <html
      lang={lang}
      className={`${geistSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        {/* Continuité de session : premier enfant du body, donc exécuté avant
            que le reste du document ne soit parsé et peint. Si une analyse
            restaurable existe, l'écran initial est masqué d'emblée. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var r=sessionStorage.getItem('perseides-last-analysis');if(r&&Date.now()-JSON.parse(r).at<43200000){document.documentElement.dataset.restoring='1'}}catch(e){}",
          }}
        />
        {children}

        {/* MESURE. Montée ici et nulle part ailleurs : le layout racine est le
            seul point traversé par toutes les pages, donc le seul qui garantit
            un chargement unique.

            Vercel Analytics compte les pages et le trafic. Umami porte les
            événements produit. Les deux ne sont rendus qu'en production : ni le
            développement, ni les déploiements de prévisualisation ne doivent
            peser sur les chiffres. `data-domains` est un second garde-fou, au
            cas où le script serait servi depuis un autre hôte. */}
        {mesure && (
          <>
            <Analytics />
            <Script
              src="https://cloud.umami.is/script.js"
              data-website-id="ffaa12e8-dcb8-4ffd-b73d-c705a2d1d648"
              data-domains="perseides-snowy.vercel.app"
              strategy="afterInteractive"
            />
          </>
        )}
      </body>
    </html>
  );
}
