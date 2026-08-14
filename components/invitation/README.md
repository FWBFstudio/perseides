# Star Invitation — prototype de mouvement (Sprint 10.1)

Feature isolée. Tout vit dans ce dossier, plus une page de prototype et une
feuille de style importée par l'overlay. Rien n'est branché sur le parcours
existant : supprimer ce dossier et la page de prévisualisation suffit à faire
disparaître la feature sans toucher au moteur, aux résultats, au cycle de vie,
au ciel des vœux ni à la mesure d'usage.

## Ce que l'audit a établi

**Données disponibles à la fin d'une analyse** (`RecommendResponse`) :

| | MOVE | STAY |
| --- | --- | --- |
| nom du lieu | `destination.name`, **nullable** | *aucun* |
| commune | `destination.town`, nullable | *aucune* |
| durée de trajet | `drivingMinutes`, **nullable** | sans objet |
| fenêtre et meilleur moment | `shower.window` + `peak`, heures locales | idem |
| fuseau | `shower.timeZone` | idem |
| coordonnées | `destination.lat/lon` | position de l'utilisateur |

Trois conséquences directes pour le verso :

- **En STAY, aucun nom de lieu n'existe.** Écrire « à 22 min de chez moi » y
  serait une invention. Le verso doit avoir une forme propre à ce cas.
- **`destination.confidence` vaut `poi` ou `area`.** En `area`, il n'y a pas de
  lieu nommé : le moteur dit « zone estimée ». La carte ne doit pas le baptiser.
- **`drivingMinutes` peut être nul** quand OSRM n'a pas répondu. La ligne durée
  disparaît alors, elle ne se remplace pas par une estimation.

**Dépendances du projet** : cinq au total, aucune bibliothèque d'animation,
aucun moteur 3D. `suncalc`, `next`, `react`, `react-dom`, `@vercel/analytics`.

**Vocabulaire de mouvement déjà présent** : `--ease-out-strong`
(`cubic-bezier(0.23, 1, 0.32, 1)`), une traînée de météore faite d'un dégradé
linéaire terminé par un point à `box-shadow`, et une prise en charge du
mouvement réduit par media query globale. Le prototype réemploie les trois.

**Stockage** : Supabase existe pour les vœux, avec une politique de lecture
publique des vœux approuvés et aucun droit de mise à jour pour le rôle anonyme.
Ces contraintes ne sont pas celles d'une invitation, qui demande un identifiant
opaque, une expiration, et aucune modération. La question est ouverte pour le
Sprint 10.2 ; rien n'a été décidé ni écrit ici.

## Pourquoi CSS 3D et non Three.js

| | CSS 3D + pointer | Three.js + R3F |
| --- | --- | --- |
| poids ajouté | **0 Ko** | ~170 Ko gzip |
| tilt, perspective, recto-verso | natif (`perspective`, `rotateY`, `preserve-3d`, `backface-visibility`) | à écrire |
| lumière réactive | `radial-gradient` piloté par variables CSS | matériau et lumière |
| composition GPU | oui, sur le compositeur | oui, via WebGL |
| Safari iOS | supporté de longue date | contexte WebGL à gérer |
| mouvement réduit | media query | à câbler à la main |

Le seul apport réel du moteur 3D serait un éclairage physique ou un shader,
c'est-à-dire exactement ce que le brief écarte : pas d'holographie, pas d'effet
identifiable comme effet. **CSS obtient l'effet recherché sans rien ajouter au
paquet.** Le choix prolonge DEC-008, qui avait déjà écarté Three.js pour le
globe au profit d'un Canvas 2D.

L'inertie reprend le procédé déjà employé par le globe : une convergence
exponentielle exprimée par seconde, `1 - exp(-k·dt)`, et non un pas fixe par
image, pour rester correcte quand la fréquence varie.
