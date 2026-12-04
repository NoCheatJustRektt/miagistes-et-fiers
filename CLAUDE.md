# Nuit de l'Info 2026 – Musée des réussites de l'Humanité (2006-2046)

## Contexte
Projet pour la **Nuit de l'Info 2026** (20e édition, du 3 déc. 16h39 au 4 déc. 08h01).
Sujet n°1 : créer le **musée des réussites de l'Humanité entre 2006 et 2046** (inventions, découvertes, innovations, aventures humaines).
Scénario : on revient de 2046 et nos souvenirs du futur s'effacent. Le musée doit être **accessible au plus grand nombre**, transmettre et inspirer.

## Contraintes du concours
- Appli **en ligne** avant la fin de la nuit (sinon non évaluée).
- **Ressources libres de droit** uniquement (Wikimedia Commons, Unsplash...).
- Production sous **licence libre** (MIT ou AGPL) : ajouter un fichier `LICENSE`.
- **Accessibilité** prioritaire.
- Ne jamais committer de secrets (`.env` dans `.gitignore`, fournir `.env.example`).

## Concept
Le musée expose des **œuvres d'art** (au sens artistique, pas des découvertes scientifiques) créées entre 2006 et 2046, de toutes disciplines : peinture, sculpture, street art, photographie, cinéma, musique, littérature, BD, jeu vidéo, art numérique, architecture, spectacle vivant. 2006-2026 : œuvres réelles ; 2027-2046 : œuvres imaginées (« souvenirs du futur », la description commence par cette mention).

Une **galaxie spirale** que l'on parcourt aux commandes d'un vaisseau.
- Chaque **discipline** (thème) = une planète, placée sur la spirale (années anciennes au cœur, futur en bordure) ; atterrir = se poser sur la planète et l'explorer à pied.
- **Pilotage** (`lib/pilotage.js`) : manette des gaz, tangage / lacet / roulis, postcombustion, frein ; clavier (ZQSD/WASD + flèches, positions physiques via `event.code`), souris ou doigt (maintenir et glisser), boutons tactiles. Approcher une planète -> « à portée » -> Entrée pour atterrir.
- **Pilote automatique** : cliquer l'étiquette d'une planète y envoie le vaisseau (trajet instantané si animations réduites).
- **Surface** (`components/Surface3D.jsx`, `components/surface/*`, `lib/surface.js`, `lib/biomes.js`) : chaque planète a un biome au style de sa discipline (sol, ciel, astre, décors, particules, présentoirs). Un explorateur marche (clavier, clic au sol) le long d'un sentier où sont exposées les œuvres ; Entrée devant une œuvre ouvre sa fiche. Rendu « petite planète » : la logique reste à plat, seul le vertex shader courbe l'horizon. Pas de portails : pour changer de planète, on redécolle.
- Les **liens** = relations thématiques ou d'influence : routes entre planètes (visibles autour de la planète visée).
- **Couleur** = année de l'œuvre, échelle bleu (2006) -> rouge (2046).
- **Interface** volontairement légère : ni menu Destinations, ni guide sur la planète, ni filtre de dates (toute la période est exposée). L'alternative accessible est la **Vue liste**.
- **Fluidité** : résolution adaptative (`components/espace/qualite.js`), décors immobiles fusionnés par matériau.

## Stack
| Couche | Techno |
|---|---|
| Framework (front + API) | Next.js (App Router), JS ou TS |
| Scène 3D | Three.js (galaxie procédurale, vaisseau, planètes `public/models/*.glb`) |
| Animation | GSAP (timeline de téléportation) |
| Effets visuels | `postprocessing` ou `EffectComposer` (bloom, aberration chromatique, flou radial) |
| Couleurs | `d3-scale` + `d3-scale-chromatic` (`interpolateRdYlBu` inversé) |
| Labels | étiquettes HTML projetées à l'écran (flèches de bord hors champ) |
| API | Route Handlers Next.js (`app/api/**/route.js`, runtime Node.js) |
| Base de données | Neo4j (AuraDB Free en prod, Docker en local) |
| Driver | `neo4j-driver` (côté serveur uniquement) |
| Hébergement | Vercel (front + API dans une seule app) ; Neo4j sur AuraDB Free |

## Architecture
```
Navigateur (composants client : Three.js + GSAP)
   --fetch /api/*--> Route Handlers Next.js (serveur) --Bolt--> Neo4j
```
Le navigateur ne parle **jamais** directement à Neo4j : le driver et les identifiants ne vivent que dans le code serveur. Front et API sont sur la même origine, donc **pas de CORS**. L'API renvoie `{ nodes, links }` ; le client en déduit la galaxie (`lib/galaxie.js`, `lib/carteGalaxie.js`).

## Structure du dépôt
```
/app
  layout.js, page.js, globals.css
  /api/graph/route.js                 # GET ?from&to
  /api/oeuvres/[id]/route.js          # fiche
  /api/oeuvres/[id]/voisins/route.js  # voisins 1-2 sauts
  /api/chemin/route.js                # shortestPath ?a&b
/components   # Espace3D, Surface3D, FicheOeuvre, VueListe... ("use client")
/lib/neo4j.js # driver singleton, import 'server-only'
/scripts/seed.js        # remplit Neo4j depuis data/oeuvres.json (MERGE)
/data/oeuvres.json
/public/graph.json      # fallback statique si l'API ou Neo4j tombe
docker-compose.yml      # Neo4j local (optionnel)
.env.example
LICENSE
```

## Modèle de données (Neo4j)
```cypher
(:Oeuvre {id, titre, annee, description, image, alt, auteur})
(:Theme {nom})                              // discipline : Peinture, Musique, Cinéma, Jeu vidéo...
(:Oeuvre)-[:APPARTIENT_A]->(:Theme)
(:Oeuvre)-[:LIE_A {raison}]->(:Oeuvre)      // lien d'influence / cause à effet
CREATE CONSTRAINT FOR (o:Oeuvre) REQUIRE o.id IS UNIQUE
```

## API (REST)
- `GET /api/graph?from=2006&to=2046` -> `{ nodes: [...], links: [{source, target}] }`
- `GET /api/oeuvres/:id` -> fiche détaillée
- `GET /api/oeuvres/:id/voisins` -> voisins à 1-2 sauts (`LIE_A*1..2`)
- `GET /api/chemin?a=ID&b=ID` -> `shortestPath` pour la visite guidée (enchaîne les téléportations)

Requête type du graphe filtré :
```cypher
MATCH (a:Oeuvre) WHERE a.annee >= $from AND a.annee <= $to
OPTIONAL MATCH (a)-[r:LIE_A]->(b:Oeuvre) WHERE b.annee >= $from AND b.annee <= $to
RETURN a, r, b
```

## Animation de téléportation (~1,5 s)
1. **Charge (0,3 s)** : FOV 75° -> 120°, léger recul de la caméra.
2. **Warp (0,6 s)** : tunnel de traits blancs/bleus, flou radial et aberration chromatique max.
3. **Flash (0,1 s)** : flash blanc + overlay HTML/CSS « LINK START », bloom au max.
4. **Arrivée (0,5 s)** : caméra devant le nœud cible, FOV revient à 75°, fiche de l'œuvre affichée.

Squelette :
```js
const couleur = scaleSequential(t => interpolateRdYlBu(1 - t)).domain([2006, 2046]);
const Graph = ForceGraph3D()(el).graphData(data)
  .nodeColor(n => couleur(n.annee))
  .onNodeClick(n => teleporter(n));
// teleporter : gsap.timeline() sur cam.fov + Graph.cameraPosition(cible, n, 900)
```

## Accessibilité (obligatoire)
- **Vue liste** alternative (mêmes données), navigable au clavier, avec lecteur d'écran.
- Respecter `prefers-reduced-motion` : désactiver warp/flash, déplacement simple.
- Bouton « réduire les animations ».
- `alt` sur toutes les images, `aria-label` sur les contrôles.
- L'année est **toujours affichée en texte** (la couleur seule ne suffit pas, daltonisme).
- Contrastes suffisants, focus visibles.

## Points techniques
- Les entiers Neo4j arrivent en `Integer` : utiliser `disableLosslessIntegers: true` à la création du driver (ou `.toNumber()`).
- Limiter à ~150-200 œuvres ; alléger les effets sur mobile (moins de particules, pas d'antialias).
- **SSR** : Three.js a besoin de `window`. Les charger dans un composant `"use client"` via `next/dynamic(..., { ssr: false })`, et pas en import au niveau module d'une page serveur.
- **Driver Neo4j** : un seul driver, mis en cache sur `globalThis` pour survivre au hot reload de `next dev`. Ajouter `import 'server-only'` dans `lib/neo4j.js` pour qu'il ne finisse jamais dans le bundle client.
- **Route Handlers** : `export const runtime = 'nodejs'` (le driver Bolt ne tourne pas sur l'Edge runtime) et `export const dynamic = 'force-dynamic'` pour les routes qui lisent la base.
- **Fallback** : si `/api/graph` échoue, le client charge `/graph.json` (servi depuis `public/`).
- Variables d'environnement (serveur uniquement, **jamais** préfixées `NEXT_PUBLIC_`) : `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`. En local dans `.env.local`, en prod dans les variables du projet Vercel.
- Vercel ne peut pas joindre un Neo4j local : en prod, utiliser AuraDB (`neo4j+s://...`).
- Docker local : `docker run -p 7474:7474 -p 7687:7687 -e NEO4J_AUTH=neo4j/motdepasse neo4j`.

## Contenu
Prévoir 60 à 80 œuvres d'art (2006-2046) avec : titre, année, description courte, image libre, `alt`, auteur, discipline(s) dans `themes`, liens vers d'autres œuvres. Les œuvres contemporaines réelles sont protégées par le droit d'auteur : n'utiliser que des images sous licence libre (ou laisser `image` vide). Le contenu est souvent le goulot d'étranglement : le produire tôt, en parallèle du code.

## Priorités (ordre de réalisation)
1. Neo4j + `scripts/seed.js` + route `/api/graph`.
2. Graphe 3D avec couleurs par année + clic sur nœud.
3. Fiche d'œuvre.
4. Animation de téléportation (version simple d'abord, effets ensuite).
5. Vue liste accessible + `prefers-reduced-motion`.
6. Déploiement sur Vercel + AuraDB + fallback `graph.json`.
7. Bonus : parcours guidé (`shortestPath`), nœuds non visités qui deviennent flous (souvenirs qui s'effacent).

## Conventions
- Code et commentaires en français ou anglais, mais cohérents dans tout le dépôt.
- Commits petits et fréquents ; branche `main` toujours déployable.
- Ne jamais committer `.env`, `.env.local` ni les identifiants Neo4j.
