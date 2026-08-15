"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import {
  avance,
  etatInitial,
  grondement,
  type Flux,
  type Regime,
} from "@/lib/invitation/flight";

/**
 * HYPERESPACE, moteur Three.js.
 *
 * Même physique que le moteur 2D, à la décimale près : les deux lisent
 * `lib/invitation/flight`. Ce qui change est le rendu, et ce que le GPU rend
 * possible.
 *
 * TROIS CHOSES QUE LE CANEVAS 2D NE POUVAIT PAS FAIRE :
 *
 *   1. LE NOMBRE. La simulation entière tient dans le vertex shader : les
 *      positions ne quittent jamais la carte graphique, et rien n'est calculé
 *      par image côté processeur. Six mille traînées coûtent donc ce que sept
 *      cents coûtaient, et le champ cesse d'être clairsemé.
 *
 *   2. LE BLOOM. En 2D, une traînée lumineuse reste un trait : sa lumière ne
 *      déborde pas. Ici elle irradie réellement sur ses voisines, et c'est ce
 *      débordement, plus que la vitesse, qui donne la sensation d'énergie.
 *
 *   3. LE DÉGRADÉ PAR PIXEL. Le moteur 2D allouait un objet dégradé par trait
 *      et par image, ce qui obligeait à en priver les traînées lointaines. Le
 *      fragment shader le calcule pour tous, gratuitement, avec en prime des
 *      bords adoucis que `lineWidth` ne sait pas produire.
 *
 * CE QUI RESTE HORS DE LA SCÈNE 3D : le texte de la carte. Le convertir en
 * texture le retirerait du document, donc des lecteurs d'écran et de la
 * sélection. Il reste du HTML transformé en CSS 3D. Three.js peint le vide, pas
 * le message.
 */

/**
 * Densité. Plus haute qu'en 2D, où le coût était linéaire en nombre de traits,
 * mais PAS autant que le GPU le permettrait.
 *
 * ⚠️ Mesuré puis corrigé : à six mille traînées sur un téléphone, le champ
 * cesse d'être un ciel et devient une paille de fer. Le noir entre les traits
 * fait autant que les traits, et la carte doit rester au centre d'un vide, pas
 * dans une cage. Le nombre n'est pas le sujet ; la hiérarchie l'est.
 */
const DENSITE = 0.0028;
const NB_MIN = 2000;
const NB_MAX = 6500;

const Z_MIN = 0.05;
const Z_MAX = 1;

/**
 * Le semis, envoyé une seule fois. Chaque traînée occupe quatre sommets, deux
 * triangles : WebGL ne sait pas épaissir une ligne au-delà d'un pixel, la
 * largeur se construit donc en géométrie.
 */
function semer(nb: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const graines = new Float32Array(nb * 4 * 4);
  const coins = new Float32Array(nb * 4 * 2);
  const index = new Uint32Array(nb * 6);

  for (let i = 0; i < nb; i++) {
    /**
     * Étalement latéral. À plus ou moins un, la division par z projette la
     * plupart des étoiles hors cadre avant qu'on les voie ; resserré, le semis
     * naît dans le champ et le traverse. La leçon vient du moteur 2D.
     */
    const x = (Math.random() - 0.5) * 1.15;
    const y = (Math.random() - 0.5) * 1.15;
    const z = Z_MIN + Math.random() * (Z_MAX - Z_MIN);
    const graine = Math.random() * 1000;

    for (let c = 0; c < 4; c++) {
      const s = (i * 4 + c) * 4;
      graines[s] = x;
      graines[s + 1] = y;
      graines[s + 2] = z;
      graines[s + 3] = graine;
      // x : 0 pour la queue, 1 pour la tête. y : le côté du ruban.
      coins[(i * 4 + c) * 2] = c < 2 ? 0 : 1;
      coins[(i * 4 + c) * 2 + 1] = c % 2 === 0 ? -1 : 1;
    }

    const b = i * 4;
    const j = i * 6;
    index[j] = b;
    index[j + 1] = b + 1;
    index[j + 2] = b + 2;
    index[j + 3] = b + 1;
    index[j + 4] = b + 3;
    index[j + 5] = b + 2;
  }

  geo.setAttribute("aGraine", new THREE.BufferAttribute(graines, 4));
  geo.setAttribute("aCoin", new THREE.BufferAttribute(coins, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  // La géométrie ne bouge jamais dans l'espace du shader : sans cette borne,
  // Three.js la croirait hors champ et sauterait le dessin.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return geo;
}

/**
 * Le vertex shader fait TOUT le travail : recyclage en profondeur, projection
 * perspective, étirement de la traînée, épaisseur du ruban. Le processeur ne
 * lui transmet qu'une distance parcourue et une vitesse.
 */
const VERTEX = /* glsl */ `
  attribute vec4 aGraine;   // x, y, z de naissance, graine propre
  attribute vec2 aCoin;     // (queue|tete, cote du ruban)

  uniform vec2 uRes;
  uniform float uParcours;  // distance cumulee depuis le debut du vol
  uniform float uVitesse;
  uniform float uTemps;
  uniform float uFocale;

  varying float vT;
  varying float vCote;
  varying float vAlpha;
  varying float vTeinte;

  const float Z_MIN = ${Z_MIN.toFixed(3)};
  const float Z_MAX = ${Z_MAX.toFixed(3)};

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  vec2 projeter(vec2 p, float z) {
    return uRes * 0.5 + p * uFocale / z;
  }

  void main() {
    float span = Z_MAX - Z_MIN;

    /**
     * RECYCLAGE. Une etoile sortie par l'avant repart au fond. Le numero de
     * cycle sert a la redistribuer ailleurs : sans cela elle refait exactement
     * le meme trajet, et au bout de quelques secondes l'oeil voit la boucle.
     */
    float brut = aGraine.z - uParcours;
    float cycle = floor((brut - Z_MIN) / span);
    float z = brut - cycle * span;

    vec2 p = vec2(aGraine.x, aGraine.y);
    if (cycle < -0.5) {
      p = (hash22(vec2(aGraine.w, cycle)) - 0.5) * 1.15;
    }

    /**
     * LONGUEUR DE TRAINEE. Le deplacement entre deux images ne fait que
     * quelques pixels : on obtiendrait des points. La queue se dessine donc
     * depuis une profondeur en arriere, proportionnelle a la vitesse.
     */
    float etirement = 1.0 + uVitesse * 0.78;
    vec2 tete = projeter(p, z);
    vec2 queue = projeter(p, min(Z_MAX, z * etirement));

    vec2 axe = tete - queue;
    float longueur = length(axe);
    // Au point de fuite exact, les deux bouts se confondent : normaliser
    // donnerait une division par zero et un triangle degenere.
    vec2 dir = longueur > 0.001 ? axe / longueur : vec2(1.0, 0.0);
    vec2 normale = vec2(-dir.y, dir.x);

    float proximite = 1.0 - z / Z_MAX;
    float demi = (0.9 + proximite * 3.6) * 0.5;

    vec2 pos = mix(queue, tete, aCoin.x) + normale * aCoin.y * demi;

    vT = aCoin.x;
    vCote = aCoin.y;
    // Le battement propre a chaque etoile evite une nappe uniforme.
    float scintille = 0.82 + 0.18 * sin(uTemps * 2.1 + aGraine.w);
    /**
     * La profondeur suit une PUISSANCE, pas une droite. En lineaire, les
     * traines lointaines restent trop visibles : le champ s'aplatit en une
     * nappe uniforme ou plus rien ne se detache. L'exposant creuse l'ecart
     * entre le peu qui brille et la masse qui reste dans le noir.
     */
    vAlpha = min(1.0, (0.04 + pow(proximite, 1.7) * 1.05) * scintille);
    // Une teinte propre par etoile : quelques unes tirent vers le violet, le
    // champ cesse d'etre d'un seul bleu.
    vTeinte = hash22(vec2(aGraine.w, 7.0)).x;

    gl_Position = vec4(
      pos.x / uRes.x * 2.0 - 1.0,
      1.0 - pos.y / uRes.y * 2.0,
      0.0,
      1.0
    );
  }
`;

/**
 * Le fragment shader tient le dégradé le long du trait : éteint côté point de
 * fuite, cyan au corps, presque blanc à la tête. Une ligne d'opacité constante
 * se lit comme un rayon dessiné, pas comme quelque chose qui file.
 */
const FRAGMENT = /* glsl */ `
  precision highp float;

  varying float vT;
  varying float vCote;
  varying float vAlpha;
  varying float vTeinte;

  void main() {
    // Bleu profond cote point de fuite, cyan au corps, presque blanc a la
    // tete : c'est cette montee en temperature qui fait la vitesse. Mesure
    // puis assombri : trop clair a la base, le champ entier virait au blanc et
    // l'effet perdait sa couleur.
    vec3 fond  = vec3(0.13, 0.29, 0.55);
    vec3 corps = vec3(0.35, 0.63, 0.87);
    vec3 tete  = vec3(0.92, 0.98, 1.00);

    vec3 col = mix(fond, corps, smoothstep(0.0, 0.62, vT));
    col = mix(col, tete, smoothstep(0.58, 1.0, vT));
    // Une minorite d'etoiles vire au violet : le champ gagne en profondeur
    // sans qu'aucune ne sorte de la palette du projet.
    col = mix(col, col * vec3(0.86, 0.82, 1.08), step(0.86, vTeinte) * 0.65);

    // Bords adoucis : c'est ce que lineWidth ne sait pas faire, et c'est ce qui
    // separe un trait dessine d'une lumiere en mouvement.
    float bord = 1.0 - vCote * vCote;
    float a = vAlpha * smoothstep(0.0, 0.30, vT) * bord;

    gl_FragColor = vec4(col * a, a);
  }
`;

/** Un quadrilatère plein cadre, pour les deux nappes de fond. */
const NAPPE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * LE FOND MONTE EN BLEU AVEC LA VITESSE. Sur les références, le noir ne reste
 * noir qu'au ralenti : à pleine vitesse, la lumière des traînées sature
 * l'espace entre elles et le champ vire au bleu franc.
 */
const CHAUFFE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uChauffe;
  uniform float uRatio;

  void main() {
    vec2 d = (vUv - 0.5) * vec2(uRatio, 1.0);
    float r = clamp(length(d) / 0.62, 0.0, 1.0);
    vec3 col = mix(vec3(0.227, 0.455, 0.729), vec3(0.376, 0.620, 0.863), r);
    float a = uChauffe * mix(0.34, 0.62, r);
    gl_FragColor = vec4(col * a, a);
  }
`;

/**
 * LE COEUR EST SOMBRE, et non lumineux. Le centre est le vide vers lequel on
 * fonce, et c'est son contraste avec les traînées qui creuse la profondeur.
 * Peint APRÈS elles, pour les couper net à l'approche du centre.
 */
const COEUR_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uRayon;
  uniform float uRatio;

  void main() {
    vec2 d = (vUv - 0.5) * vec2(uRatio, 1.0);
    float r = length(d) / max(uRayon, 0.0001);
    if (r > 1.0) discard;
    float a = mix(0.97, 0.0, smoothstep(0.0, 1.0, r));
    gl_FragColor = vec4(vec3(0.016, 0.035, 0.07) * a, a);
  }
`;

function nappe(
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>,
  ordre: number,
  blending: THREE.Blending
): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    vertexShader: NAPPE_VERTEX,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = ordre;
  return mesh;
}

export default function HyperspaceThree({
  regime,
  reducedMotion,
  flux,
}: {
  regime: Regime;
  reducedMotion: boolean;
  flux?: { current: Flux };
}) {
  const hote = useRef<HTMLDivElement>(null);
  const regimeVu = useRef<Regime>("arriving");
  const depuis = useRef(0);

  useEffect(() => {
    regimeVu.current = reducedMotion ? "still" : regime;
    depuis.current = 0;
  }, [regime, reducedMotion]);

  useEffect(() => {
    const parent = hote.current;
    if (!parent || reducedMotion) return;

    /**
     * ⚠️ LE CANEVAS APPARTIENT À L'EFFET, PAS AU RENDU REACT.
     *
     * Rendre le canevas en JSX et le réutiliser paraissait plus simple, et
     * c'était faux : le démontage rend le contexte WebGL au navigateur, et un
     * canevas dont le contexte a été rendu n'en obtiendra plus jamais. Or React
     * monte, démonte et remonte le composant en développement. Le second
     * montage tombait donc sur un canevas mort, et la scène s'affichait blanche
     * avec l'icône de contexte perdu.
     *
     * Créé ici, chaque montage a un canevas neuf, et rendre le contexte reste
     * la bonne chose à faire : le navigateur n'en accorde qu'une poignée.
     */
    const el = document.createElement("canvas");
    el.className = "inv-hyperspace";
    el.setAttribute("aria-hidden", "true");
    parent.appendChild(el);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: el,
        alpha: true,
        antialias: false,
        powerPreference: "high-performance",
      });
    } catch {
      // Pas de WebGL : le composant ne peint rien, la scène reste lisible.
      el.remove();
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    // Tout est projeté en coordonnées d'écran par les shaders : la caméra
    // n'a rien à cadrer, elle sert seulement à déclencher le rendu.
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uChauffe = { value: 0 };
    const uRayon = { value: 0 };
    const uRatio = { value: 1 };
    const uRes = { value: new THREE.Vector2(1, 1) };
    const uParcours = { value: 0 };
    const uVitesse = { value: 0 };
    const uTemps = { value: 0 };
    const uFocale = { value: 1 };

    const fond = nappe(
      CHAUFFE_FRAGMENT,
      { uChauffe, uRatio },
      0,
      THREE.NormalBlending
    );
    const coeur = nappe(
      COEUR_FRAGMENT,
      { uRayon, uRatio },
      2,
      THREE.NormalBlending
    );
    scene.add(fond, coeur);

    let w = window.innerWidth;
    let h = window.innerHeight;
    const nb = Math.round(
      Math.max(NB_MIN, Math.min(NB_MAX, w * h * DENSITE))
    );
    const geo = semer(nb);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uRes, uParcours, uVitesse, uTemps, uFocale },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      // Les traînées s'additionnent : deux qui se croisent brûlent plus fort,
      // ce qui est exactement le comportement d'une lumière.
      blending: THREE.AdditiveBlending,
    });
    const trainees = new THREE.Mesh(geo, mat);
    trainees.frustumCulled = false;
    trainees.renderOrder = 1;
    scene.add(trainees);

    /**
     * LE BLOOM. La seule passe de post-traitement, et la raison principale de
     * ce moteur : elle fait déborder la lumière des têtes de traînées sur leurs
     * voisines. Son seuil est haut, pour que seules les têtes brillent et non
     * le champ entier ; son rayon est calculé à demi-résolution, parce qu'un
     * flou n'a besoin d'aucune finesse et que c'est la passe la plus chère du
     * budget sur téléphone.
     */
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      0.78, // force
      0.62, // rayon
      0.22 // seuil
    );
    composer.addPass(bloom);

    const dimensionner = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      renderer.setSize(w, h, false);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      composer.setSize(w, h);
      bloom.setSize(Math.round(w / 2), Math.round(h / 2));
      const dpr = renderer.getPixelRatio();
      uRes.value.set(w * dpr, h * dpr);
      uFocale.value = Math.max(w, h) * 0.62 * dpr;
      uRatio.value = w / h;
    };
    dimensionner();
    window.addEventListener("resize", dimensionner);

    const etat = etatInitial();
    let horloge = 0;
    let dernier = performance.now();
    let frame = 0;

    const boucle = (maintenant: number) => {
      const dt = Math.min((maintenant - dernier) / 1000, 0.05);
      dernier = maintenant;
      horloge += dt;
      depuis.current += dt;

      avance(etat, regimeVu.current, depuis.current, dt);
      const v = etat.vitesse;
      if (flux) flux.current.vitesse = v;

      // Le même 0,55 que le moteur 2D : c'est ce facteur qui relie la vitesse
      // du vol à la traversée réelle du volume.
      uParcours.value += v * dt * 0.55;
      uVitesse.value = v;
      uTemps.value = horloge;

      uChauffe.value = Math.max(0, Math.min(1, (v - 1.2) / 6.5));
      uRayon.value = v > 0.4 ? 0.05 + Math.min(0.1, v * 0.016) : 0;
      // Le bloom suit la vitesse : au repos il ne doit rien ajouter, sinon la
      // scène tenue paraît déjà en surcharge.
      bloom.strength = 0.42 + Math.min(1, v / 9.5) * 0.75;

      composer.render();

      el.style.transform = grondement(horloge, etat.tremble);
      frame = requestAnimationFrame(boucle);
    };

    frame = requestAnimationFrame(boucle);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", dimensionner);
      // Un contexte WebGL abandonné n'est pas repris par le ramasse-miettes,
      // et le navigateur en autorise une poignée : tout est rendu à la main.
      geo.dispose();
      mat.dispose();
      fond.geometry.dispose();
      (fond.material as THREE.Material).dispose();
      coeur.geometry.dispose();
      (coeur.material as THREE.Material).dispose();
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    };
  }, [reducedMotion, flux]);

  if (reducedMotion) return null;

  return <div ref={hote} aria-hidden />;
}
