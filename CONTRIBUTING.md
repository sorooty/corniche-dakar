# Contribuer à Corniche Dakar

Une idée, un bug, un lieu mal placé, une réplique en wolof à corriger : tout est bon à prendre, que tu saches coder ou non.

| Tu veux… | Va à |
|---|---|
| Signaler un problème ou proposer une idée | [Sans toucher au code](#sans-toucher-au-code) |
| Modifier le jeu avec l'aide d'une IA | [Guide pour ceux qui codent avec une IA](#guide-pour-ceux-qui-codent-avec-une-ia) |
| Modifier le code toi-même | [Guide pour développeurs](#guide-pour-développeurs) |
| Envoyer ta modification | [Proposer une pull request](#proposer-une-pull-request) |

Pour un gros changement (un nouveau lieu, un nouveau mode), ouvre d'abord une [issue](https://github.com/Sorooty/corniche-dakar/issues). On se met d'accord avant que tu y passes ta soirée.

## Comment ça fonctionne

Le jeu est une page web. Le navigateur charge des fichiers JavaScript et dessine tout lui-même : aucun serveur ne calcule quoi que ce soit.

| Élément | Rôle |
|---|---|
| JavaScript natif (modules ES) | Tout le jeu. Pas de framework, pas de npm, pas de build |
| [Three.js](https://threejs.org) r188 | La 3D : caméra, lumières, matières. Il est copié dans `public/vendor` |
| OpenStreetMap | Le tracé de la route, les rues, les bâtiments, le rivage |
| AWS Terrain Tiles | Le relief : la colline des Mamelles, les falaises |
| Python | Transforme ces données en fichiers pour le jeu |
| Vercel | Héberge le site et le met à jour à chaque changement de `main` |

**AWS ne fait pas tourner le jeu.** Amazon héberge gratuitement des relevés d'altitude du monde entier. Ils ont été téléchargés une fois, convertis, puis rangés dans `public/data/relief.json`. Tu n'as besoin d'aucun compte AWS.

```
OpenStreetMap + relief AWS  ->  outils/build.py  ->  public/data/*.json  ->  le jeu
```

### L'idée à retenir : s, d, h

Rien n'est placé avec des x, y, z. Chaque objet a une position par rapport à la route :

- `s` : la distance depuis le Plateau, en mètres
- `d` : l'écart avec l'axe de la route. Positif côté ville, négatif côté océan
- `h` : la hauteur au-dessus de la chaussée

Un palmier à `s = 2430, d = -20` est à 2,4 km du départ, 20 m côté mer.

## Lancer le jeu chez toi

Il faut [Git](https://git-scm.com) et [Python 3](https://www.python.org). Clique sur **Fork** en haut de la page GitHub, puis :

```
git clone https://github.com/TON-PSEUDO/corniche-dakar.git
cd corniche-dakar/public
python -m http.server 8000
```

Ouvre http://localhost:8000. Après une modification, recharge la page. Si l'ancienne version reste affichée : Ctrl + Maj + R.

## Sans toucher au code

Ouvre une [issue](https://github.com/Sorooty/corniche-dakar/issues/new) et raconte :

- ce que tu as vu, et ce que tu attendais ;
- l'endroit (« juste après le tunnel de Soumbédioune ») ;
- ton appareil et ton navigateur ;
- une capture si possible.

Les retours les plus utiles sont ceux des gens qui connaissent la Corniche. Si un bâtiment n'est pas à sa place, dis-le.

## Guide pour ceux qui codent avec une IA

Pas besoin de savoir programmer. Il te faut un assistant capable de lire et modifier un dossier, comme Claude Code, Cursor ou Copilot, et le jeu lancé chez toi (voir plus haut).

Avance par petits pas : **comprendre, modifier, tester, regarder**. Une seule chose à la fois.

### 1. Faire lire le projet

> Lis README.md et CONTRIBUTING.md, puis l'en-tête de public/js/route.js et public/js/main.js. Explique-moi en dix lignes comment le jeu est organisé. Ne modifie rien.

### 2. Demander une modification

Dis **quoi**, **où**, et **ce qui ne doit pas changer**.

> Je veux plus de palmiers côté océan entre la Porte du Millénaire et le tunnel de Soumbédioune. Trouve d'abord le fichier qui les place et dis-moi ce que tu comptes changer. Attends mon accord. Rien ne doit se retrouver sur la route.

> Dans le menu, le texte du bouton plein écran est trop petit sur téléphone. Corrige seulement ce bouton, sans toucher au reste de l'interface.

> La nuit, les lampadaires éclairent trop peu à mon goût. Montre-moi où se règle leur intensité et propose trois valeurs à essayer.

Un prompt comme « améliore les graphismes » donne presque toujours un résultat impossible à relire.

### 3. Corriger un bug

> En roulant vers le Plateau, ma voiture touche un objet invisible vers le rond-point. Cherche la cause avant de corriger, et explique-la-moi en deux phrases. Ne cache pas le problème : corrige ce qui le provoque.

### 4. Faire tester

> Vérifie la syntaxe des fichiers que tu as modifiés avec node --check, puis lance node outils/parcours.mjs 50 70. Il doit y avoir 0 contact. Donne-moi le résultat exact, même s'il est mauvais.

> Donne-moi la commande à taper dans la console du navigateur pour arriver directement à l'endroit modifié.

Ensuite, **regarde toi-même**. Une IA peut annoncer que tout marche sans avoir vu l'image. Roule à l'endroit modifié, de jour et de nuit.

### 5. Relire avant d'envoyer

> Montre-moi la liste des fichiers modifiés et résume chaque changement en une phrase. Annule tout ce qui n'a pas de rapport avec ma demande.

> Crée une branche, fais un commit avec un message d'une ligne qui dit ce qui change pour le joueur, puis explique-moi comment ouvrir la pull request.

## Guide pour développeurs

### Où se trouve quoi

| Sujet | Fichiers dans `public/js` |
|---|---|
| Démarrage, boucle, réglages | `main.js`, `core.js` |
| Tracé et coordonnées | `route.js` |
| Conduite | `physics.js`, `player.js`, `input.js` |
| Voitures jouables | `cars.js`, `vehicles-hero*.js` |
| Trafic, police | `traffic*.js`, `police*.js` |
| Route, ponts, tunnel | `road*.js` |
| Monuments | `landmarks-dakar.js`, `lmd-*.js` |
| Ville, nature, piétons | `city*.js`, `nature*.js` |
| Ciel, météo, image | `sky.js`, `weather.js`, `post.js` |
| Son et radio | `audio*.js` |
| Interface | `ui*.js`, et `public/css/ui.css` |

Chaque module exporte `create(ctx)` et rend `{ update(dt) }`. `ctx` donne accès à la scène, à la route, aux réglages et aux évènements (`ctx.bus`). Si un module plante, il est mis de côté et le reste continue : pense à regarder la console.

### Outils pratiques

- `http://localhost:8000/?only=sky,road,post` ne charge que ces modules.
- Dans la console, `__game.goto(5000)` place la voiture à 5 km du départ.
- `__game.perf` donne les images par seconde, les appels de dessin et les triangles.

### Tester

```
node --check --input-type=module < public/js/route.js
node outils/parcours.mjs 50 70
```

La première ligne vérifie la syntaxe d'un fichier (dans Git Bash, macOS ou Linux). La seconde conduit toute la route en simulation, dans les deux sens. Attendu : 0 contact.

`outils/test.py` prend des captures automatiques. Il demande Playwright ; son mode d'emploi est en tête du fichier.

### Règles du projet

- Pas de nouvelle dépendance sans en parler avant.
- Moins de 260 appels de dessin et 900 000 triangles en image « Rapide ». Le jeu doit tourner sur un téléphone.
- Pas d'objet créé à chaque image : réutilise les mêmes.
- Textes visibles en français, avec les accents.
- Pas de marque réelle ni de logo, et aucun fichier dont tu n'as pas les droits.
- Le Monument de la Renaissance reste une sculpture abstraite : l'original est une œuvre protégée.

### Refaire les données de la carte

Rarement utile. Les fichiers de `public/data` ne se modifient pas à la main : on change `outils/build.py`, puis on le relance.

1. `pip install osmium numpy shapely`
2. Crée `outils/raw/` et mets-y l'[extrait Sénégal et Gambie de Geofabrik](https://download.geofabrik.de/africa/senegal-and-gambia.html) (environ 100 Mo) et le [relief de Dakar](https://elevation-tiles-prod.s3.amazonaws.com/skadi/N14/N14W018.hgt.gz), décompressé en `N14W018.hgt`.
3. Depuis le dossier `outils` :

```
python extract.py raw/senegal-and-gambia-latest.osm.pbf
python build.py ../public/data
```

La carte a pu changer depuis la dernière conversion : vérifie tout le trajet après.

## Proposer une pull request

Une pull request (PR), c'est ta modification envoyée pour relecture. Rien ne change dans le jeu tant qu'elle n'est pas acceptée.

1. Depuis ton fork, crée une branche :

   ```
   git switch -c palmiers-soumbedioune
   ```

2. Modifie, teste, puis enregistre :

   ```
   git add public/js/nature.js
   git commit -m "Ajoute des palmiers avant le tunnel de Soumbédioune"
   git push -u origin palmiers-soumbedioune
   ```

3. Sur GitHub, clique sur **Compare & pull request**, vers la branche `main` de `Sorooty/corniche-dakar`.
4. Dans la description, mets ce qui change pour le joueur, l'endroit, comment tu as testé, et une capture avant et après si ça se voit.

Une PR = un sujet. Si une IA t'a aidé, aucun souci, dis-le simplement et assure-toi d'avoir testé toi-même.

Je relis, je joue, et je peux demander des retouches ou refuser si ça s'éloigne du projet.

## Droits

Le projet n'est pas libre de droits : voir [LICENSE](LICENSE). Tu peux le copier et le modifier pour proposer une contribution, pas pour publier ta propre version.

En envoyant une PR, tu confirmes que son contenu est à toi ou que tu as le droit de le partager, et tu acceptes qu'il soit utilisé et modifié dans Corniche Dakar. Ton nom reste dans l'historique du projet.
