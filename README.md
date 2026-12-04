# miagistes-et-fiers

Musée des réussites de l'Humanité (2006-2046) — Nuit de l'Info 2026.
Un musée futuriste des œuvres d'art créées entre 2006 et 2046 (peinture, musique, cinéma, jeu vidéo, architecture…) : chaque discipline est une planète d'une galaxie que l'on parcourt aux commandes d'un vaisseau, on s'y pose pour explorer à pied un monde au style de la discipline, où les œuvres sont exposées le long d'un sentier. Next.js + Three.js, données dans Neo4j.

## Démarrer en local

```bash
npm install
cp .env.example .env.local     # identifiants Neo4j (jamais committé)
docker compose up -d           # Neo4j local : http://localhost:7474
npm run seed                   # remplit Neo4j depuis data/oeuvres.json
npm run dev                    # http://localhost:3000
```

Sans Neo4j, le site fonctionne quand même : il bascule sur `public/graph.json`.

## Piloter le vaisseau

| Commande | Clavier | Souris / tactile |
|---|---|---|
| Gaz + / − | Z / S (W / S en QWERTY) | boutons « Gaz + / − » |
| Tourner | Q / D ou ← → | maintenir et glisser |
| Monter / descendre | ↑ ↓ ou R / F | maintenir et glisser |
| Roulis | A / E | — |
| Postcombustion / frein | Maj / Espace | boutons « Boost / Frein » |
| Atterrir (planète à portée) | Entrée ou L | bouton « Atterrir » |

Cliquer le nom d'une planète lance le pilote automatique ; avec « Réduire les animations », le trajet est instantané.

## Explorer une planète

| Action | Clavier | Souris / tactile |
|---|---|---|
| Marcher | Z / S (W / S en QWERTY) ou ↑ ↓, pas de côté Q / D | cliquer ou toucher le sol |
| Tourner | ← → ou A / E | glisser |
| Courir | Maj | — |
| Voir l'œuvre devant soi | Entrée | cliquer l'œuvre ou son étiquette |
| Décoller | Entrée devant le vaisseau | bouton « Décoller » |

Pour changer de planète, il faut redécoller. La **Vue liste** présente toutes les œuvres sans 3D.

## Ajouter du contenu

Tout le contenu est dans `data/oeuvres.json` (id, titre, année 2006-2046, auteur, description, image libre + `alt`, disciplines (`themes`, une planète par discipline), liens vers d'autres œuvres avec leur raison). Ensuite :

```bash
npm run graph:json   # valide le JSON et régénère le fallback public/graph.json
npm run seed         # met à jour Neo4j
```

## API

| Route | Rôle |
|---|---|
| `GET /api/graph?from=2006&to=2046` | `{ nodes, links }` pour le graphe |
| `GET /api/oeuvres/:id` | fiche + liens directs |
| `GET /api/oeuvres/:id/voisins` | œuvres à 1-2 sauts |
| `GET /api/chemin?a=ID&b=ID` | plus court chemin (visite guidée) |

## Licence

MIT, voir [LICENSE](LICENSE).
