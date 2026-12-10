import type { Lang } from "@/lib/i18n";

/**
 * Contenu de la page Confidentialité & sécurité. Localisé FR/EN suivant la
 * même règle que le reste de l'interface. Structuré ici plutôt que dans
 * lib/i18n.ts pour ne pas alourdir les chaînes d'interface.
 */

export interface PrivacySection {
  title: string;
  paragraphs: string[];
}

export interface PrivacyContent {
  title: string;
  intro: string;
  sections: PrivacySection[];
  back: string;
}

export const PRIVACY_CONTENT: Record<Lang, PrivacyContent> = {
  fr: {
    title: "Confidentialité & sécurité",
    intro:
      "Perseides est conçu pour utiliser le minimum de données, et pour être honnête sur ce qu'il sait et ce qu'il ne sait pas.",
    back: "Retour",
    sections: [
      {
        title: "Ce que Perseides utilise pour recommander un spot",
        paragraphs: [
          "Les recommandations combinent des prévisions météo (Open-Meteo), la pollution lumineuse (Light Pollution Atlas 2025, données satellite VIIRS), les éphémérides lunaires, des lieux publics OpenStreetMap et des temps de trajet estimés (OSRM).",
          "Ta position sert au calcul demandé, qui transmet les coordonnées nécessaires à ses fournisseurs de météo et d'itinéraires. Perseides garde le dernier résultat et sa position dans le stockage de session de ton navigateur pour les retrouver après un rafraîchissement. L'application n'enregistre pas d'historique de localisation côté serveur.",
        ],
      },
      {
        title: "Ce qui est public quand tu fais un vœu",
        paragraphs: [
          "Ton prénom et ton vœu sont visibles publiquement dans le ciel des vœux. Rien d'autre n'est demandé : pas de compte, pas d'email, pas d'identité vérifiée.",
          "La ville éventuellement affichée est approximative. Elle vient soit d'une ville que tu as saisie toi-même, soit d'une position volontairement dégradée (environ 50 km de précision). Aucune position GPS précise n'est publiée ni conservée avec un vœu.",
          "Lorsque la traduction est configurée, le texte du vœu est envoyé à DeepL pour détecter sa langue et fournir les traductions utiles en français ou en anglais. Cette traduction est calculée une seule fois, à l'envoi, et conservée avec le vœu. Le texte original n'est jamais remplacé.",
        ],
      },
      {
        title: "Ce que Perseides mesure de son usage",
        paragraphs: [
          "Perseides compte comment le produit est utilisé, jamais qui l'utilise. Deux outils s'en chargent : Vercel Analytics pour les pages vues, la provenance, le pays et le type d'appareil, et Umami pour quelques gestes précis, par exemple le lancement d'une analyse, la décision obtenue, l'ouverture d'un itinéraire ou l'envoi d'un vœu.",
          "Ces événements ne portent aucun contenu. Ni coordonnées, ni ville, ni adresse, ni nom du lieu recommandé, ni texte de vœu, ni traduction, ni identifiant. Un déplacement recommandé est décrit par « proche » ou « lointain », jamais par une durée exacte : la donnée sert à comprendre le produit, pas à retrouver quelqu'un.",
          "Perseides ne dépose aucun cookie pour ces mesures et ne crée aucun identifiant de son côté. Vercel décrit une identification par empreinte calculée depuis la requête, sans cookie tiers, effacée au bout de vingt-quatre heures ; Umami indique ne pas utiliser de cookie et ne pas collecter de donnée personnelle. Les détails font foi dans leurs politiques respectives, liées ci-dessous.",
          "La mesure ne tourne qu'en production. Le développement et les déploiements de test n'envoient rien.",
        ],
      },
      {
        title: "Ce que Perseides ne garantit pas",
        paragraphs: [
          "Les recommandations sont des estimations issues de modèles. L'accès réel, l'éclairage local, le terrain, les horaires et la sécurité d'un lieu ne sont pas vérifiés.",
          "Une « zone estimée » signifie que les conditions astronomiques y semblent bonnes, pas qu'un lieu d'observation sûr y a été vérifié. Vérifie l'accès sur place, respecte les propriétés privées et les règles locales.",
        ],
      },
      {
        title: "Sources principales",
        paragraphs: [
          "Open-Meteo (météo), Light Pollution Atlas 2025 de David Lorenz sur données VIIRS/EOG (pollution lumineuse), suncalc (éphémérides lunaires), OpenStreetMap via Overpass et Nominatim (lieux), OSRM (temps de trajet), Supabase (stockage des vœux), DeepL (traduction des vœux), Vercel Analytics et Umami (mesure d'usage).",
          "Politiques : vercel.com/docs/analytics/privacy-policy et umami.is/docs/faq.",
        ],
      },
    ],
  },
  en: {
    title: "Privacy & safety",
    intro:
      "Perseides is built to use as little data as possible, and to be honest about what it knows and what it doesn't.",
    back: "Back",
    sections: [
      {
        title: "What Perseides uses to recommend a spot",
        paragraphs: [
          "Recommendations combine weather forecasts (Open-Meteo), light pollution (Light Pollution Atlas 2025, VIIRS satellite data), lunar ephemerides, public places from OpenStreetMap and estimated driving times (OSRM).",
          "Your position is used for the calculation you request, which sends the necessary coordinates to the weather and routing providers. Perseides keeps the latest result and its starting position in your browser’s session storage so it can restore them after a refresh. The app does not keep a server-side location history.",
        ],
      },
      {
        title: "What is public when you make a wish",
        paragraphs: [
          "Your first name and your wish are publicly visible in the wishing sky. Nothing else is asked: no account, no email, no verified identity.",
          "Any city shown is approximate. It comes either from a city you typed yourself, or from a deliberately coarsened position (about 50 km precision). No precise GPS position is ever published or stored with a wish.",
          "When translation is configured, the wish text is sent to DeepL to detect its language and provide useful French or English translations. That translation is computed once, when the wish is sent, and stored alongside it. The original text is never replaced.",
        ],
      },
      {
        title: "What Perseides measures about its own use",
        paragraphs: [
          "Perseides counts how the product is used, never who uses it. Two tools do this: Vercel Analytics for page views, referrers, country and device type, and Umami for a few specific gestures, such as starting an analysis, the decision it returned, opening directions, or sending a wish.",
          "These events carry no content. No coordinates, no city, no address, no name of the recommended place, no wish text, no translation, no identifier. A recommended trip is described as « near » or « far », never as an exact duration: the data is there to understand the product, not to find anyone.",
          "Perseides sets no cookie for these measurements and creates no identifier of its own. Vercel describes identification by a hash computed from the request, without third-party cookies, discarded after twenty-four hours; Umami states that it uses no cookies and collects no personal data. Their own policies, linked below, are what count.",
          "Measurement runs in production only. Development and test deployments send nothing.",
        ],
      },
      {
        title: "What Perseides does not guarantee",
        paragraphs: [
          "Recommendations are model-based estimates. Actual access, local lighting, terrain, opening hours and safety of a location are not verified.",
          "An \"estimated area\" means astronomical conditions look good there, not that a safe observing location has been verified. Check access on site, respect private property and local rules.",
        ],
      },
      {
        title: "Main sources",
        paragraphs: [
          "Open-Meteo (weather), David Lorenz's Light Pollution Atlas 2025 based on VIIRS/EOG data (light pollution), suncalc (lunar ephemerides), OpenStreetMap via Overpass and Nominatim (places), OSRM (driving times), Supabase (wish storage), DeepL (wish translation), Vercel Analytics and Umami (usage measurement).",
          "Policies: vercel.com/docs/analytics/privacy-policy and umami.is/docs/faq.",
        ],
      },
    ],
  },
};
