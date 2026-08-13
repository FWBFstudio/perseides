import type { Lang } from "@/lib/i18n";

/**
 * Contenu de la page « Comment ça marche ». Localisé FR/EN selon la même règle
 * que le reste de l'interface, et gardé hors de lib/i18n.ts qui ne porte que
 * des chaînes d'interface.
 *
 * Règle de rédaction : chaque affirmation doit correspondre au moteur tel
 * qu'il tourne aujourd'hui. Les détails chiffrés restent des `aside`, jamais
 * le corps du propos, et aucune formule n'est publiée ici.
 */

export interface HowSection {
  title: string;
  paragraphs: string[];
  /** Précision pour qui veut aller plus loin, typographiée en retrait. */
  aside?: string;
}

export interface HowEntry {
  name: string;
  role: string;
  href?: string;
}

export interface HowContent {
  title: string;
  intro: string[];
  sections: HowSection[];
  limits: HowSection;
  dataTitle: string;
  data: HowEntry[];
  stackTitle: string;
  stack: HowEntry[];
  note: string;
  back: string;
}

export const HOW_IT_WORKS: Record<Lang, HowContent> = {
  fr: {
    title: "Comment ça marche ?",
    back: "Retour",
    intro: [
      "Perseides ne cherche pas le point le plus sombre autour de toi. Il essaie de répondre à une question plus utile : est-ce que ça vaut le coup de bouger, où aller, et à quel moment lever les yeux ?",
      "Pour ça, plusieurs signaux sont combinés. Voici lesquels, et comment ils sont pesés.",
    ],
    sections: [
      {
        title: "La noirceur du ciel",
        paragraphs: [
          "Les lumières des villes n'éclairent pas seulement les rues : elles éclairent aussi le ciel. Ce voile lumineux efface les étoiles faibles, et avec elles la plupart des météores.",
          "Perseides compare la noirceur du fond de ciel tout autour de toi, à partir de mesures faites par satellite. C'est ce qui explique qu'un lieu à vingt minutes de route puisse montrer plusieurs fois plus d'étoiles que ton jardin.",
        ],
        aside:
          "Cette noirceur se mesure en mag/arcsec². Plus la valeur est élevée, plus le ciel est sombre : environ 18 en centre-ville, au-delà de 21,5 loin de toute agglomération.",
      },
      {
        title: "Deux lumières à ne pas confondre",
        paragraphs: [
          "Il y a la lumière du ciel, et la lumière autour de toi. Ce ne sont pas les mêmes, et Perseides ne les connaît pas aussi bien.",
          "La première est le halo régional : la lumière des villes renvoyée vers le sol par l'atmosphère. Elle porte loin, jusqu'à des dizaines de kilomètres, ce qui explique qu'un tout petit village puisse avoir un ciel médiocre alors qu'il n'a presque pas d'éclairage public. C'est cette lumière-là que Perseides estime, et c'est elle que déplacer permet de fuir.",
          "La seconde est celle qui te frappe directement : un lampadaire, une façade, une enseigne. Elle ne change pas la couleur du ciel, mais elle empêche tes yeux de s'adapter, et l'adaptation demande vingt à trente minutes. Perseides ne la voit pas : elle se joue à quelques mètres, sous la résolution de nos données. C'est à toi de t'en éloigner sur place.",
        ],
      },
      {
        title: "La météo",
        paragraphs: [
          "Le plus beau ciel du monde ne sert à rien s'il est couvert. Perseides regarde donc la nuit qui vient heure par heure : couverture nuageuse et précipitations.",
          "Ce sont des prévisions, pas une observation en direct. Elles peuvent se tromper, en particulier sur les nuages bas et les brumes de fin de nuit.",
        ],
      },
      {
        title: "La Lune",
        paragraphs: [
          "La Lune est la principale source de lumière parasite d'un ciel de campagne. Pleine et haute, elle peut à elle seule effacer une bonne partie des météores, même très loin des villes.",
          "Perseides tient compte de sa phase, de sa part éclairée, de sa hauteur au-dessus de l'horizon, et de ses heures de lever et de coucher. Cette gêne n'est pas la même toute la nuit : une Lune qui se couche à deux heures du matin libère toute la fin de nuit.",
        ],
        aside:
          "Pour le maximum des Perséides 2026, dans la nuit du 12 au 13 août, la Lune est nouvelle : elle ne gêne pas du tout.",
      },
      {
        title: "Le bon moment",
        paragraphs: [
          "Pendant une pluie d'étoiles filantes, toutes les heures ne se valent pas.",
          "Les météores semblent tous venir d'une même zone du ciel, appelée le radiant. Plus cette zone est haute au-dessus de l'horizon, plus tu peux en voir : quand elle est basse, la plupart des trajectoires restent sous ton horizon.",
          "Perseides croise la hauteur de cette zone, l'obscurité réelle de la nuit, la Lune et la météo, heure par heure, puis retient le créneau où tout se recoupe le mieux.",
          "En revanche, Perseides ne te donne pas une direction unique à fixer, et c'est volontaire. Les météores d'une pluie traversent tout le ciel : ceux qui apparaissent près du radiant sont très courts, ceux qui s'en éloignent laissent les plus longues traînées. Les organisations d'observateurs conseillent de garder le radiant sur le côté du champ de vision, jamais au centre, et rappellent que le plus important reste un ciel sombre et bien dégagé. Mieux vaut donc regarder largement, à mi-hauteur, du côté où ton ciel est le plus propre.",
        ],
        aside:
          "Une pluie n'est pas un interrupteur : elle a une période d'activité, du 17 juillet au 24 août pour les Perséides, et un maximum à l'intérieur. C'est ce que dit l'état affiché sur la page d'accueil. La position du radiant, la date et l'heure du maximum viennent du calendrier annuel de l'International Meteor Organization. Les consignes d'observation reprennent celles de l'IMO et de l'American Meteor Society.",
      },
      {
        title: "Le trajet",
        paragraphs: [
          "C'est ici que Perseides se sépare d'une simple carte de pollution lumineuse.",
          "Un ciel un peu meilleur à une heure de route n'est pas forcément un meilleur choix qu'un très bon ciel à douze minutes. Perseides traite donc séparément deux questions : la qualité d'observation d'un lieu, et ce que vaut le déplacement pour s'y rendre.",
          "C'est pourquoi il peut répondre : reste ici, va juste à côté, ce trajet vaut vraiment le coup, ou encore voici le ciel le plus sombre si tu veux aller plus loin. Le lieu au ciel le plus sombre n'est presque jamais le meilleur choix.",
          "Il arrive donc que Perseides trouve un ciel plus sombre sans te conseiller d'y aller. Dans ce cas il te le dit quand même, mais comme un résultat de la comparaison, pas comme une option : ne rien recommander est aussi une conclusion.",
        ],
      },
      {
        title: "Trouver un lieu réel",
        paragraphs: [
          "Une bonne zone astronomique n'est pas encore un endroit où l'on peut se garer et lever les yeux.",
          "Perseides cherche donc, dans OpenStreetMap, des lieux réels autour de la zone retenue : points de vue, parkings, espaces ouverts. Quand il n'en trouve aucun de convaincant, il le dit et parle de zone estimée plutôt que d'inventer un nom.",
          "Il vérifie enfin que la destination tient debout sur le terrain. Un point peut être excellent sur le papier et tomber en pleine eau, ou hors d'atteinte de toute route : ces destinations sont écartées avant de t'être proposées.",
        ],
      },
    ],
    limits: {
      title: "Ce que Perseides ne sait pas",
      paragraphs: [
        "Perseides raisonne sur des données à l'échelle du kilomètre. Il ne voit pas ce qui se joue autour de toi.",
        "Il ne peut pas savoir s'il y a un lampadaire à dix mètres, si le chemin est praticable, si l'accès est ouvert cette nuit, si le terrain est privé, si un bois ou un relief te cache la moitié du ciel, ni ce que vaut l'endroit en matière de sécurité. Et la météo reste une prévision.",
        "Ce sont des recommandations, pas des garanties. Vérifie l'accès, respecte les propriétés privées, et fie-toi à ce que tu vois sur place.",
      ],
    },
    dataTitle: "Les données",
    data: [
      {
        name: "Open-Meteo",
        role: "Prévisions météo horaires et recherche de villes.",
        href: "https://open-meteo.com",
      },
      {
        name: "Light Pollution Atlas",
        role: "Pollution lumineuse, à partir des mesures satellite VIIRS. Atlas de David Lorenz.",
        href: "https://djlorenz.github.io/astronomy/lp/",
      },
      {
        name: "OpenStreetMap",
        role: "Lieux, routes et contexte géographique.",
        href: "https://www.openstreetmap.org/copyright",
      },
      {
        name: "Overpass",
        role: "Recherche ciblée dans OpenStreetMap.",
        href: "https://overpass-api.de",
      },
      {
        name: "Nominatim",
        role: "Noms des communes et des lieux.",
        href: "https://nominatim.openstreetmap.org",
      },
      {
        name: "OSRM",
        role: "Temps de trajet et cohérence avec le réseau routier.",
        href: "https://project-osrm.org",
      },
      {
        name: "SunCalc",
        role: "Positions du Soleil et de la Lune.",
        href: "https://github.com/mourner/suncalc",
      },
      {
        name: "International Meteor Organization",
        role: "Paramètres scientifiques des Perséides.",
        href: "https://www.imo.net",
      },
    ],
    stackTitle: "Sous le capot",
    stack: [
      { name: "Next.js", role: "Application web et rendu serveur." },
      { name: "TypeScript", role: "Code applicatif typé." },
      { name: "Tailwind CSS", role: "Styles de l'interface." },
      { name: "Supabase", role: "Base de données des vœux." },
      { name: "Canvas 2D", role: "Globe du ciel des vœux." },
      { name: "Web Audio API", role: "Paysages sonores." },
      { name: "Vercel", role: "Hébergement et déploiement." },
      { name: "GitHub", role: "Historique du code." },
    ],
    note: "Perseides a été conçu et développé avec l'aide d'agents IA, dont Claude Code, Codex et Lovable pour l'exploration de l'interface. Les recommandations, elles, ne sont pas écrites par une IA : elles sortent de données publiques et de calculs faits pour ça.",
  },
  en: {
    title: "How it works",
    back: "Back",
    intro: [
      "Perseides does not look for the darkest point around you. It tries to answer a more useful question: is it worth moving at all, where should you go, and when should you look up?",
      "Several signals are combined to get there. Here is what they are, and how they are weighed.",
    ],
    sections: [
      {
        title: "How dark the sky is",
        paragraphs: [
          "City lights do not only light up streets: they light up the sky as well. That glow erases the faint stars, and most meteors with them.",
          "Perseides compares how dark the sky background is all around you, using measurements taken from satellites. That is why a spot twenty minutes away can show several times more stars than your garden.",
        ],
        aside:
          "This darkness is measured in mag/arcsec². The higher the value, the darker the sky: around 18 in a city centre, above 21.5 far from any town.",
      },
      {
        title: "Two kinds of light, easily confused",
        paragraphs: [
          "There is the light of the sky, and there is the light around you. They are not the same, and Perseides does not know them equally well.",
          "The first is regional glow: town light scattered back down by the atmosphere. It carries a long way, tens of kilometres, which is why a tiny village can still have a mediocre sky even with almost no street lighting of its own. That glow is what Perseides estimates, and it is what driving away actually escapes.",
          "The second is the light that hits you directly: a streetlight, a lit wall, a sign. It does not change the colour of the sky, but it stops your eyes adapting, and adapting takes twenty to thirty minutes. Perseides cannot see it: it plays out over a few metres, below the resolution of our data. Getting away from it is up to you, on the spot.",
        ],
      },
      {
        title: "The weather",
        paragraphs: [
          "The finest sky in the world is useless under clouds. So Perseides looks at the coming night hour by hour: cloud cover and rainfall.",
          "These are forecasts, not live observations. They can be wrong, especially about low clouds and late-night mist.",
        ],
      },
      {
        title: "The Moon",
        paragraphs: [
          "The Moon is the main source of stray light in a rural sky. Full and high, it can wash out a good share of the meteors on its own, even far from any city.",
          "Perseides accounts for its phase, how much of it is lit, how high it sits above the horizon, and when it rises and sets. That interference is not constant through the night: a Moon setting at two in the morning frees up the whole end of the night.",
        ],
        aside:
          "For the 2026 Perseid peak, on the night of 12 to 13 August, the Moon is new: it does not get in the way at all.",
      },
      {
        title: "The right moment",
        paragraphs: [
          "During a meteor shower, not every hour is worth the same.",
          "Meteors all appear to come from one area of the sky, called the radiant. The higher that area sits above the horizon, the more you can see: when it is low, most of the tracks stay below your horizon.",
          "Perseides crosses the height of that area with the real darkness of the night, the Moon and the weather, hour by hour, then keeps the window where everything lines up best.",
          "What Perseides will not do is hand you one direction to stare at, and that is deliberate. Shower meteors cross the whole sky: the ones near the radiant are very short, the ones further out leave the longest trails. Observer organisations advise keeping the radiant to the side of your field of view rather than at its centre, and they stress that a dark, wide open sky matters more than any compass bearing. So look broadly, halfway up, toward whichever part of your sky is cleanest.",
        ],
        aside:
          "A shower is not a switch: it has an activity period, 17 July to 24 August for the Perseids, with a maximum inside it. That is what the status on the home page reports. The position of the radiant, and the date and time of the peak, come from the yearly calendar of the International Meteor Organization. The viewing advice follows the guidance of the IMO and the American Meteor Society.",
      },
      {
        title: "The drive",
        paragraphs: [
          "This is where Perseides parts ways with a plain light-pollution map.",
          "A slightly better sky an hour away is not necessarily a better call than a very good sky twelve minutes away. So Perseides treats two questions separately: how good a place is to observe from, and what the trip to get there is worth.",
          "That is how it can answer: stay here, go just nearby, this drive really is worth it, or here is the darkest sky if you want to go further. The place with the darkest sky is almost never the best call.",
          "So Perseides sometimes finds a darker sky without advising you to go there. It still tells you, but as an outcome of the comparison rather than an option: recommending nothing is a conclusion too.",
        ],
      },
      {
        title: "Finding a real place",
        paragraphs: [
          "A good astronomical area is not yet somewhere you can park and look up.",
          "So Perseides searches OpenStreetMap for real places around the area it picked: viewpoints, car parks, open ground. When it finds nothing convincing, it says so and calls it an estimated area rather than inventing a name.",
          "It also checks that the destination holds up on the ground. A point can be excellent on paper and land in open water, or out of reach of any road: those destinations are dropped before they ever reach you.",
        ],
      },
    ],
    limits: {
      title: "What Perseides cannot know",
      paragraphs: [
        "Perseides reasons on data at the scale of a kilometre. It cannot see what is going on right around you.",
        "It cannot know whether there is a streetlight ten metres away, whether the track is passable, whether access is open tonight, whether the land is private, whether woods or a hill hide half the sky, or how safe the place is. And the weather remains a forecast.",
        "These are recommendations, not guarantees. Check access, respect private property, and trust what you see once you are there.",
      ],
    },
    dataTitle: "Data sources",
    data: [
      {
        name: "Open-Meteo",
        role: "Hourly weather forecasts and city search.",
        href: "https://open-meteo.com",
      },
      {
        name: "Light Pollution Atlas",
        role: "Light pollution, from VIIRS satellite measurements. Atlas by David Lorenz.",
        href: "https://djlorenz.github.io/astronomy/lp/",
      },
      {
        name: "OpenStreetMap",
        role: "Places, roads and geographic context.",
        href: "https://www.openstreetmap.org/copyright",
      },
      {
        name: "Overpass",
        role: "Targeted search within OpenStreetMap.",
        href: "https://overpass-api.de",
      },
      {
        name: "Nominatim",
        role: "Names of towns and places.",
        href: "https://nominatim.openstreetmap.org",
      },
      {
        name: "OSRM",
        role: "Driving times and consistency with the road network.",
        href: "https://project-osrm.org",
      },
      {
        name: "SunCalc",
        role: "Positions of the Sun and the Moon.",
        href: "https://github.com/mourner/suncalc",
      },
      {
        name: "International Meteor Organization",
        role: "Scientific parameters of the Perseids.",
        href: "https://www.imo.net",
      },
    ],
    stackTitle: "Under the hood",
    stack: [
      { name: "Next.js", role: "Web app and server rendering." },
      { name: "TypeScript", role: "Typed application code." },
      { name: "Tailwind CSS", role: "Interface styling." },
      { name: "Supabase", role: "Database for the wishes." },
      { name: "Canvas 2D", role: "Globe of the wishing sky." },
      { name: "Web Audio API", role: "Ambient soundscapes." },
      { name: "Vercel", role: "Hosting and deployment." },
      { name: "GitHub", role: "History of the code." },
    ],
    note: "Perseides was designed and built with help from AI agents, including Claude Code, Codex and Lovable for interface exploration. The recommendations themselves are not written by an AI: they come out of public data and calculations written for the job.",
  },
};
