# Doctrine produit

Document de décision. Il ne décrit pas ce que le produit fait aujourd'hui, il fixe ce
qu'il a le droit de devenir. En cas de conflit entre une idée de fonctionnalité et ce
texte, c'est la fonctionnalité qui cède.

Figé le 24 août 2026.

## Mission

**Perseides révèle les moments où le ciel mérite qu'on sorte le regarder.**

Le produit ne sert pas à savoir ce qu'il y a dans le ciel. Il sert à savoir **quand** le
ciel mérite votre attention.

## Promesse utilisateur

La question à laquelle le produit répond est humaine, pas astronomique :

> Est-ce qu'il se passe quelque chose dans le ciel qui mérite que je sorte ?

Et seulement lorsque la réponse est oui, dans cet ordre : où regarder, quand regarder,
est-ce visible depuis chez moi, les conditions seront-elles bonnes, est-ce que me déplacer
améliore réellement l'expérience.

L'utilisateur de référence **ne connaît rien à l'astronomie** et n'a pas l'intention d'en
apprendre. Il accepte de sortir quelques minutes si on lui promet quelque chose.

## Éligibilité d'un phénomène

Un phénomène entre dans le produit s'il remplit **les sept critères**, sans exception :

1. observable à l'oeil nu ;
2. visuellement perceptible par un non initié ;
3. assez remarquable pour justifier de sortir quelques minutes ;
4. limité dans le temps ;
5. d'un intérêt qui peut dépendre de la localisation ;
6. explicable en quelques secondes ;
7. susceptible de créer un souvenir, une émotion ou une surprise.

**Le test de validation, qui prime sur tout le reste :**

> Une personne non initiée pourrait-elle regarder ce phénomène et penser spontanément
> « c'est beau » ?

Ce critère l'emporte délibérément sur l'intérêt scientifique. Un événement
astronomiquement important n'est **pas** automatiquement éligible.

## Exclusion

Sont écartés par principe, sauf démonstration contraire au cas par cas :

- opposition planétaire sans effet visuel évident ;
- éclipse pénombrale imperceptible ;
- équinoxe, solstice, et tout marqueur calendaire sans manifestation visible ;
- tout phénomène nécessitant un instrument ;
- tout événement dont l'utilisateur ne percevra aucune différence à l'oeil nu.

La règle générale : **si l'utilisateur sort et ne voit rien de particulier, nous lui avons
menti.** Une seule promesse non tenue coûte plus que dix silences.

## Deux familles de phénomènes

L'architecture doit distinguer conceptuellement deux familles. Elles partagent la même
grille d'éligibilité et les mêmes étages de décision, mais pas leur origine.

**1. Événements catalogués.** Existence astronomique définie et prévisible, issue d'une
source externe faisant autorité. Éclipses solaires, éclipses lunaires suffisamment
perceptibles, grandes pluies de météores, comètes réellement visibles à l'oeil nu,
occultations spectaculaires, conjonctions très visibles, configurations exceptionnelles
entre astres brillants.

**2. Moments célestes calculés.** Configurations que le produit **détecte lui-même** et
qu'aucun catalogue ne recense comme un événement. Pleine Lune se levant très bas juste
après le coucher du Soleil, pleine Lune proche du périgée dans une configuration
esthétique, lever de Lune susceptible d'être orangé, croissant accompagné de Vénus,
rapprochement esthétique entre la Lune et une planète brillante, configuration remarquable
au lever ou au coucher du Soleil.

**Cette seconde famille est le différenciant principal du produit.** Elle est la raison
pour laquelle Perseides ne peut pas être remplacé par un flux d'actualités astronomiques.

## Rôle de la localisation

La localisation n'est pas un filtre appliqué après coup, c'est le **point de départ** du
raisonnement. Un même événement peut être exceptionnel depuis un endroit, médiocre depuis
un autre, invisible ailleurs.

L'enchaînement cible, dans cet ordre :

```
localisation
  → événements potentiels
  → visibilité réelle
  → conditions météo
  → qualité astronomique
  → impact visuel
  → remarquabilité
  → recommandation ou silence
```

Les deux avant-derniers étages, **impact visuel** et **remarquabilité**, décident si l'on
parle ou non. Ils sont distincts de la qualité astronomique : un ciel parfait sur un
phénomène quelconque ne produit rien.

La règle de confidentialité du projet reste entière : utiliser la position, ne pas la
conserver.

## Principe de silence

**Le produit a le droit de ne rien recommander, et doit l'exercer.**

Une soirée ordinaire produit « rien d'exceptionnel ce soir ». C'est une réponse complète,
pas un échec, pas un état d'erreur, pas un état vide à remplir.

Il est interdit de garnir l'interface d'événements médiocres pour avoir du contenu
quotidien. **Le silence fait partie de la qualité éditoriale.** Un produit qui parle tous
les jours n'est plus crédible le jour où il a quelque chose à dire.

## Frontière avec les applications généralistes

Perseides n'est pas et ne deviendra pas : un planétarium numérique, une carte du ciel
exhaustive, une encyclopédie astronomique, un identificateur d'astres, un outil pour
astronomes, un équivalent de Sky Guide, Stellarium ou Night Sky.

Ces produits répondent à « qu'est-ce que je regarde ». Perseides répond à « est-ce que ça
vaut la peine de sortir ». Toute dérive vers la première question est hors sujet, y compris
lorsqu'elle est techniquement facile.

## Le système de vœux

Le vœu appartient **spécifiquement** aux Perséides. Ce n'est pas un mécanisme
d'engagement générique à décliner sur les autres phénomènes.

Hors de la période d'activité :

- aucun nouveau vœu ne peut être soumis ;
- les vœux existants restent consultables ;
- ils deviennent une archive annuelle ;
- la fonctionnalité revient à la saison suivante.

Un autre événement pourra un jour recevoir son propre geste, mais seulement s'il existe une
justification culturelle, émotionnelle ou narrative forte. Par défaut, la réponse est non.

**La fermeture est une règle serveur, pas un affichage.** Cacher le formulaire ne ferme
rien : un appel direct à l'API le contournerait. La décision se prend à partir des dates de
l'événement, jamais d'une valeur envoyée par le client.

## Nom du produit

Le produit et l'un de ses événements portent le même nom. C'est assumé pour l'instant.

**Le naming sera réévalué uniquement si l'élargissement du produit provoque une confusion
utilisateur observée.** Pas avant, et pas sur une intuition.

## Principes de décision

Ce que le produit optimise, par ordre de priorité : **pertinence, émerveillement,
simplicité, contextualisation, fiabilité.**

Ce qu'il n'optimise pas, et qui ne constitue jamais un argument : exhaustivité, nombre
d'événements, sophistication astronomique, nombre de fonctionnalités.

Trois arbitrages qui en découlent :

- **Moins d'événements bien choisis vaut mieux que plus.** Retirer un phénomène de la
  sélection est une amélioration, pas une régression.
- **Une explication de quelques secondes vaut mieux qu'une explication juste.** Si le
  phénomène demande un paragraphe, il n'est pas éligible.
- **Le doute conduit au silence**, jamais à la publication prudente.

## Test de périmètre

Toute fonctionnalité proposée doit passer cette question :

> Est-ce que cela aide Perseides à mieux déterminer **quand** le ciel mérite l'attention de
> l'utilisateur ?

Si la réponse est non, la fonctionnalité est hors périmètre. Cela inclut les
fonctionnalités utiles, demandées, ou faciles à écrire.
