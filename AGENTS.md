<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Doctrine produit

Avant d'ajouter ou de modifier une fonctionnalité, lire [PRODUCT_DOCTRINE.md](PRODUCT_DOCTRINE.md).

Elle fixe ce que le produit a le droit de devenir. Le test de périmètre y est explicite :
si une fonctionnalité n'aide pas Perseides à mieux déterminer **quand** le ciel mérite
l'attention de l'utilisateur, elle est hors sujet, même utile, même demandée, même facile.

La doctrine prime sur l'implémentation actuelle. Si les deux divergent, c'est le code qui
a une dette, pas la doctrine qui a tort.
