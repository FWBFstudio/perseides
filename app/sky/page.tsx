import { headers } from "next/headers";
import type { Metadata } from "next";
import WishingSky from "@/components/wishes/WishingSky";
import { pickLang } from "@/lib/i18n";
import { debugSurfacesEnabled } from "@/lib/debug";

const TITLE = "The Wishing Sky · Perseides";
const DESCRIPTIONS = {
  fr: "Les vœux de gens qui regardent le même ciel que toi.",
  en: "Wishes from people looking at the same sky.",
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const lang = pickLang((await headers()).get("accept-language"));
  const description = DESCRIPTIONS[lang];
  return {
    title: TITLE,
    description,
    alternates: { canonical: "/sky" },
    openGraph: { title: TITLE, description, url: "/sky" },
    twitter: { card: "summary_large_image", title: TITLE, description },
  };
}

export default async function SkyPage() {
  const lang = pickLang((await headers()).get("accept-language"));
  return <WishingSky lang={lang} debugSurfaces={debugSurfacesEnabled()} />;
}
