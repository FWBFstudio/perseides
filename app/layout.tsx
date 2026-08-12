import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Geist } from "next/font/google";
import { pickLang } from "@/lib/i18n";
import { SITE_NAME, SITE_URL } from "@/lib/site";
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
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: SITE_NAME,
      description,
      url: "/",
      locale: lang === "fr" ? "fr_FR" : "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_NAME,
      description,
    },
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
      </body>
    </html>
  );
}
