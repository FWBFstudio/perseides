# Perseides

**Avant toute évolution : [PRODUCT_DOCTRINE.md](PRODUCT_DOCTRINE.md)**, qui fixe le
périmètre du produit et le test auquel toute fonctionnalité doit répondre.

Application web mobile-first pour trouver le meilleur endroit autour de soi où observer les Perséides, selon les conditions d'observation et l'accessibilité.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, ESLint et npm.

## Démarrage

```bash
npm install
npm run dev
```

L'application est alors disponible sur [http://localhost:3000](http://localhost:3000).

## Build de production

```bash
npm run build
npm start
```

## Structure

- `app/` : routes, layout et styles globaux
- `components/` : composants d'interface réutilisables
- `lib/` : utilitaires et intégrations
- `types/` : types TypeScript partagés
- `public/` : ressources statiques

Le projet est déployable sur Vercel sans configuration spécifique.
