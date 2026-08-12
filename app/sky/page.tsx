import { headers } from "next/headers";
import type { Metadata } from "next";
import WishingSky from "@/components/wishes/WishingSky";
import { pickLang } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Perseides — The Wishing Sky",
};

export default async function SkyPage() {
  const lang = pickLang((await headers()).get("accept-language"));
  return <WishingSky lang={lang} />;
}
