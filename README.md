# APEX OVERDRIVE

Jeu de course 3D (Three.js + React + Vite) : 100 niveaux en 10 séries, 14 voitures.
Fonctionne en site web, en **application installable (PWA)**, en **application Windows (.exe)** et en **application Android (.apk)**. Tout est embarqué (polices comprises) : aucun accès réseau n'est nécessaire pour jouer.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # produit dist/ (un seul fichier index.html + icônes + manifest)
npm run typecheck
```

## Commandes

| Action | Clavier | Mobile |
|---|---|---|
| Accélérer / freiner / marche arrière | W (Z) / S | automatique / bouton FREIN |
| Direction | A (Q) / D | boutons, stick ou gyroscope |
| Frein à main | Espace | bouton |
| Nitro | Maj ou N | bouton N₂O |
| **Remise sur la piste** | **R** | — |
| Pause | Échap | — |
| Volume / musique | + − / M | — |
| Plein écran (version Windows) | F11 ou Alt+Entrée | — |

## Installer l'application

### 1. Le plus simple : PWA (Windows, Android, ChromeOS, iPhone)
Mettez le contenu de `dist/` sur n'importe quel hébergement **HTTPS** (Netlify Drop, GitHub Pages, Vercel, Cloudflare Pages…).
- **Windows / Chrome / Edge** : bouton « INSTALLER L'APPLICATION » sur l'écran d'accueil du jeu, ou icône d'installation dans la barre d'adresse.
- **Android / Chrome** : même bouton, ou menu ⋮ → *Installer l'application*.
- **iPhone / iPad (Safari)** : Partager → *Sur l'écran d'accueil*.

**Déploiement Vercel** (`vercel.json` fourni, rien à configurer) :
- *Par GitHub* : poussez le projet, puis vercel.com → *Add New… → Project* → importez le dépôt → *Deploy*.
- *Par la ligne de commande* : `npm i -g vercel && vercel --prod` à la racine du projet (Vercel lance lui-même `npm install` et `npm run build`).

### 2. Application Windows (.exe)
Sur un PC Windows avec [Node.js 20+](https://nodejs.org) : double-cliquez sur **`build-windows.bat`**.
Résultat dans `desktop\release\` : un installateur (`APEX-Track-Day-…-x64.exe`) et une version portable.
Pour tester sans installer : `npm run build` puis `cd desktop && npm install && npm start`.

### 3. Application Android (.apk)
**Sans rien installer** : poussez le projet sur GitHub. L'onglet *Actions* (workflow *Build APEX OVERDRIVE*) compile l'installateur Windows **et** l'APK, téléchargeables dans *Artifacts* (ou dans *Releases* si vous poussez un tag `v1.1.0`).

**En local** (Android Studio ou JDK 21 + SDK Android) :
```bash
npm install
npm run build
npx cap add android
# Jeu en paysage : ajouter android:screenOrientation="sensorLandscape" sur <activity> dans
# android/app/src/main/AndroidManifest.xml
npx capacitor-assets generate --android --iconBackgroundColor '#0a0e14' --splashBackgroundColor '#0a0e14'
npx cap sync android
cd android && ./gradlew assembleDebug      # APK : android/app/build/outputs/apk/debug/app-debug.apk
```
L'APK « debug » s'installe directement (autoriser les sources inconnues). Pour le Play Store, générez un bundle signé depuis Android Studio.

### iOS (App Store)
Nécessite un Mac, Xcode et un compte développeur Apple : `npx cap add ios && npx cap sync ios && npx cap open ios`. Sans cela, utilisez la PWA (voir 1).

## Réglages de gameplay

- **Difficulté de l'IA** : `AI_TUNING` dans `src/game/data.ts` (vitesse relative au joueur, adhérence en virage, aide dynamique, rival principal). Voir les commentaires.
- **Économie** : `payoutFor` et le prix des voitures (`CARS`) dans `src/game/data.ts`.
- **Largeur de piste, glissières** : constantes `HALF_W`, `BARRIER_AT`, `MIN_RADIUS` en tête de `src/game/engine.ts`.

## Journal des changements (1.1.0)

**Circuits** : rayon de courbure minimal garanti (22 m) — les bords, vibreurs et glissières ne se replient plus dans les épingles (L'ÉPINGLE, LE SERPENT, L'ARÈNE, DELTA, PLATEAU) ; glissières continues (plus de trous), poteaux, motif des vibreurs sans raccord, anti-scintillement (z-fighting) des lignes et bordures.
**Classement** : progression calculée depuis la vraie ligne de départ (la position affichée était fausse selon le circuit) ; chrono d'arrivée depuis le feu vert, comparable entre pilotes.
**Collisions** : voitures en capsules (plus de chevauchement de carrosseries), échange d'impulsion avec rebond, rebond sur glissière avec cap redressé, petits sauts de suspension, dégâts par seconde (indépendants du framerate).
**Effets** : poussière hors piste et sur vibreurs, fumée de pneus, fumée moteur sur voiture endommagée, étincelles — pour toutes les voitures.
**IA** : calée sur la voiture du joueur (vitesse de pointe, accélération) et de plus en plus proche de ses performances jusqu'au niveau 40 ; distance de sécurité (plus de tamponnage) ; visée adaptée au rayon des virages (plus d'impacts dans les glissières) ; rival principal qui se bat avec le joueur.
**Correctifs** : voiture/réparation prises en compte au lancement, dégâts remis à zéro à chaque départ, toasts de tours selon le nombre de tours du niveau, économie rééquilibrée, touche R (remise sur piste).
**Application** : PWA hors ligne, polices embarquées, version Windows (Electron), version Android (Capacitor), CI GitHub.


## v1.2

- Radar : correction de la position verticale des points (les voitures sortaient du circuit) et maintien des points dans le cadre.
- Intro cinématique avec barre de progression lente (≈ 10,5 s) au premier lancement.
- Deux nouvelles voitures de style drift japonais : TAKUMI T86 (coupé boxy bicolore) et SAKURA RX (coupé sport rouge), aussi utilisées par certains rivaux.

## v1.3

- **Gyroscope** : lecture de la gravité dans le repère de l'écran (4 orientations, Android et iOS), zone morte, lissage, calibration automatique au départ et par toucher sur l'indicateur. Mode par défaut sur mobile ; repli automatique sur les boutons si aucun capteur.
- **HUD mobile épuré** : cartes translucides et compactes, vitesse centrée, radar réduit, boutons plus petits et transparents pour garder l'écran dégagé.
- **Mode hors ligne complet** : au premier lancement, l'application télécharge toutes les données (liste `public/assets.json`, générée au build) avec une vraie progression, puis tourne sans réseau. Le service worker ne met plus jamais en cache une page d'erreur.
- **Musiques** : 4 pistes locales (`public/audio`) lues en boucle, avec repli sur la musique générée si les fichiers sont absents. Ne diffusez publiquement que des morceaux dont vous détenez les droits.

## v1.22.0 — tutoriel : coach féminine animée à postures, scénario anti-blocage, scène de course au chargement

- **Nouvelle coach** : l'ancien mentor masculin est remplacé par une **ingénieure de course** (queue de cheval, casque-micro, blouson d'écurie) qui **change de posture selon l'étape** — elle parle (bouche animée) à l'accueil, montre du doigt les écrans et les boutons, et acclame avec un drapeau à damier à la fin. Corps qui se balance, queue de cheval, clignement des yeux : tout est animé.
- **Scénario du tutoriel anti-blocage** : les trois pauses pédagogiques en course (virage, drift, nitro) avaient des déclencheurs géométriques sans secours — si le virage « attendu » n'arrivait jamais, le scénario restait bloqué. Chaque étape a désormais un **déclencheur de secours dans le temps** (12–14 s), les pauses sont **coupées dès le franchissement de la ligne d'arrivée** (le moteur signale maintenant la fin au frame), et les états de tutoriel sont nettoyés au lancement d'une course.
- **Écran de chargement : vraie scène de course** : les 8 voitures identiques qui défilaient une seule fois sont remplacées par **4 voitures distinctes** (monoplace, GT, rallye, prototype) qui **roulent en continu à des vitesses différentes** dans des voies séparées — elles se dépassent naturellement au fil du chargement.

## v1.21.0 — portique : bannière ARRIVÉE réservée au dernier tour ; fin des voitures à portières relevées ; modèles uniques en course (lot 2 points)

- **Bannière « ARRIVÉE » au dernier tour uniquement** : l'affiche rouge posée sur le portique de la ligne de départ/arrivée n'est plus visible pendant toute la course — elle se dresse au moment où vous engagez le dernier tour (invisible au tour 1 d'une course à 2 tours, dressée au tour 2 ; fonctionne pour n'importe quel nombre de tours, 1 tour compris).
- **Fin de la voiture à portières relevées** : la « Futuristic Concept Car » (portes papillon ouvertes en permanence) est retirée du jeu et remplacée par la **« Futuristic Track Car »** (Kenney Car Kit, CC0) — un prototype de circuit fermé, portes normales, roues bien posées (~2 000 triangles, très léger).
- **Modèles uniques en course** : il ne peut plus y avoir deux voitures de la même carrosserie dans une course — les 7 rivaux sont tirés d'un pool qui exclut toujours le modèle du joueur, et le boss change de carrosserie si vous roulez avec la sienne.

## v1.20.0 — voitures : fin des reflets lumineux, peinture qui prend tout le corps ; arrivée en direct ; décor photo (lot 3 points)

- **Luminescence des voitures corrigée à la racine** : l'environnement de studio (PMREM) réfléchi par la carrosserie était 2× trop fort et la finition métallique trop élevée — les voitures semblaient s'illuminer et la couleur disparaissait. Reflets d'environnement réduits (0,8 → 0,35 le jour, 0,12 la nuit), métal et vernis ramenés à des valeurs de vraie peinture automobile, feux diurnes presque éteints (0,55 → 0,12) : les couleurs des carrosseries réapparaissent.
- **Peinture achetée = toute la carrosserie** : la teinte achetée repeint désormais toutes les zones colorées du modèle (plus uniquement la famille de teinte dominante) — fini les liveries bicolores qui restaient visibles. Vitres (masque géométrique), pneus et feux rouges restent protégés.
- **Arrivée en direct** : le panneau de résultats se met à jour en temps réel — chaque voiture affiche son temps de course au moment exact où elle franchit la ligne (le moteur expose maintenant un classement vivant, les IA continuent de courir après votre arrivée).
- **Record battu honnête** : le bandeau « RECORD BATTU ! » ne s'allume que si un record existait déjà ET a été amélioré, et il affiche désormais les deux valeurs (nouveau temps · avant X). Le record du circuit reste mesuré sur le temps total.
- **Décor photo réel (CC0)** : les sols de chaque ambiance utilisent de vraies textures photographiques — sable désertique aérien, sable de côte, feuilles de forêt, pavé de béton (ville), roche de montagne, neige — et les immeubles de la ville portent une vraie texture de façade (fenêtres émissives conservées la nuit). ~5 Mo de textures CC0 Poly Haven ajoutés au pack hors ligne (`public/textures/LICENCE.md`). Tous ces décors restent posés hors de la piste (système de dégagement existant).

## v1.19.0 — circuits : raccourcis secrets à deux visages, bitumes par ambiance, flotte complétée (lot 4 points)

- **Raccourcis réécrits de fond en comble** : fini le créneau visible qui criait « coupe ici ». Désormais chaque circuit éligible peut posséder **deux embranchements latéraux** qui longent le côté de la piste : l'un fait **gagner ~4 s**, l'autre est un **piège qui fait perdre du temps** (son tracé est volontairement plus long que la piste qu'il évite). Les deux ont **exactement le même rendu** — même bitume usé, même camouflage, aucun panneau, aucune signalisation — et l'IA ne sait pas non plus lequel est lequel : personne ne peut deviner avant de l'avoir essayé.
- **Plus aucun indice** : le créneau artificiel dans le polygone des pistes a été supprimé, et l'étiquette « · RACCOURCI » a disparu des titres de circuits.
- **Bitume par ambiance** : chaque environnement a désormais sa teinte d'asphalte réaliste (gris bleuté froid en ville, délavé chaud sur la côte, acier en montagne, ocre au désert, vert sombre en forêt), assombri de nuit — les pistes ne se ressemblent plus toutes.
- **Doublon de modèle éliminé** : la Cyberpunk (néon magenta) n'apparaît plus dans deux catégories — la V10 roule sur la Silver Sports Car et l'OR-65 sur la Futuristic Concept Car (2 nouveaux modèles CC0 mint.gg).
- **Décapotables et portières papillon remplacées** : la Gullwing devient la 1990s Supercar, la Scissor Doors devient l'Orange Sports Car (modèles CC0 mint.gg, mêmes slots, mêmes performances).
- **Luminescence supprimée** : correction du bug v1.18.6 qui rendait toute la carrosserie émissive la nuit ; seuls les feux (masque géométrique) émettent désormais.

## v1.18.7 — polices : signature typographique Orbitron, chiffres tabulaires, nettoyage (analyse comparative n°4)

Quatrième volet de l'audit comparatif (polices & différenciation), volet typographique :

- **Police signature** : Orbitron (techno racing, style compteur de bord) embarquée en sous-ensemble latin — désormais tous les « APEX » du jeu (titre d'accueil animé, cinématique, écran de charge, bannière de course) et les grands chiffres (vitesse, compte à rebours) portent la même identité, distincte du style F1-broadcast générique.
- **Chiffres tabulaires** : vitesse et compte à rebours en `tabular-nums` — les chiffres ne « dansent » plus quand la valeur change.
- **Vitesse lisible** : le compteur km/h passe en Orbitron 800 avec chiffres à chasse fixe.
- **Poids mort supprimé** : Playfair Display était importée (3 graisses italiques) mais jamais utilisée — dépendance retirée.
- **Hiérarchie conservée** : Barlow Condensed italique pour les titres de course, DM Mono pour les données, Manrope pour le texte.

## v1.18.6 — voitures : matière clearcoat, feux intégrés au modèle, finitions par classe (analyse comparative n°3)

Troisième volet de l'audit comparatif (design des voitures), volet moteur/rendu :

- **Peinture clearcoat** : les carrosseries passent en `MeshPhysicalMaterial` avec vernis (clearcoat) et environnement PMREM (RoomEnvironment) — reflets profonds type showroom au lieu du plastique mat.
- **Feux intégrés au modèle 3D** : fini les rectangles plaqués par-dessus. Les feux sont désormais détectés dans la texture de chaque voiture (masque géométrique : zone arrière/avant + teinte rouge/blanche) et s'allument par `emissiveMap` directement sur la carrosserie. Détectés à l'arrière sur 6 voitures (black, blue, gt-race, purple, supercar, yellow) et à l'avant sur la jaune.
- **Repli honnête** : les voitures dont la livrée est déjà rouge/orange (red, orange, rallye) ou sans teinte de feu détectable (gray, white, cartoon) n'ont pas de masque fiable — elles gardent leur éclairage d'ambiance nocturne, sans feux artificiels plaqués.
- **Freinage** : les feux arrière des voitures à masque s'intensifient au freinage (réutilisent la chaîne `brakeMats`).
- **Finitions par classe** : présélections matière par modèle (métal/roughness/clearcoat) — la blanche laquée brillante, la grise métallisée, la GTR Race plus mate.
- **Anti-fausses lueurs** : masques filtrés par composantes connexes (îlots < 24 px supprimés) et garde-fou de couverture (< 1 % de la texture) — pas de points lumineux aléatoires sur la carrosserie.

## v1.18.5 — interface : transitions, feedback et accessibilité (analyse comparative nº1)

Audit comparatif avec Asphalt 9 / Real Racing 3 / CSR 2, 8 points corrigés :

- **Transitions d'écran** : fenêtres, menus et cartes arrivent en glissement/zoom animé (fini les coupures sèches).
- **Hiérarchie du menu** : sur l'écran d'accueil en mode menu, la fiche voiture est réduite à une bande compacte (nom + score) — la voiture 3D devient l'objet central ; les stats complètes restent dans le garage.
- **Feedback** : vibration légère sur chaque bouton (mobiles compatibles) et « bump » animé des compteurs crédits/étoiles/gemmes quand ils changent.
- **HUD compact** : nouveau réglage « HUD COMPACT » qui masque les écarts adversaires ; masquage automatique sur les petits écrans (hauteur < 540 px).
- **Progression visible** : jauge « COURSES TERMINÉES n/40 » dans l'en-tête de la carrière.
- **Fin de course** : gains crédités avec compteur animé, bouton REJOUER promo au rang de bouton principal.
- **Hiérarchie typographique** : titres de fenêtres plus larges, libellés de réglages en romain (plus lisible), vitesse en chiffres tabulaires.
- **Accessibilité** : réglages « GAUCHER » (commandes tactiles inversées) et « DALTONIEN » (verts → bleus) en 4 langues.
- **Icône de l'app refondue** (analyse comparative nº2) : l'ancien « A » rouge, trop proche du logo d'Apex Legends, est remplacé par une vraie voiture du jeu (rendu 3D officiel mint.gg de la voiture noire) sur dégradé bleu clair, zéro texte, ombre de contact, contraste voiture/fond mesuré 2,03:1 à 48 px, maskable régénéré dans la zone sûre Android. Deux variantes alternatives (bleu électrique + voiture or, fond carbone + halo cyan) sont proposées dans `public/icons/alternatives/` pour un futur A/B test Play Store.

## v1.18.4 — correction majeure : les vitres étaient repeintes à cause d'un signe inversé

Le test complet des nouvelles voitures (rendu logiciel des 4 vues + simulation de repeinture sur les vraies textures) a révélé que le masque de vitres géométrique v1.18.2 était **vide à l'exécution** : la rastérisation utilisait une formule d'arête aux facteurs transposés (signe opposé), donc aucun pixel n'était jamais classé « vitre » — c'est ce qui expliquait les vitres teintées par la peinture malgré les corrections précédentes.

- **Correctif** : formule d'arête standard `(bx-ax)*(fy-ay) - (by-ay)*(fx-ax)` dans `rasterGlassTri` — le masque est désormais peuplé et la repeinture saute systématiquement les vitres.
- **Validé sur les 12 voitures** : simulation sur les textures 2048² réelles → **0 pixel de vitre modifié** par la repeinture sur chaque modèle, corps repeint de 34 à 83 % selon la voiture (bas de caisse, pneus et feux préservés).
- **Arrières vérifiés** : netteté mesurée (variance du Laplacien) arrière/avant entre 0,64 et 1,64 — l'arrière n'est pas plus flou que l'avant ; rendus officiels des 4 vues (face, profil, arrière, dessus) conformes pour les 12 modèles.
- **Version affichée corrigée** : le menu affichait une version codée en dur (« 1.10.0 ») depuis des mois ; elle est désormais lue automatiquement depuis `package.json` (affichera 1.18.4).
- **Fini les vieux modèles restés en cache** : le chargement des voitures fouillait TOUS les caches du navigateur (y compris les caches des anciennes versions, supprimés seulement après activation du nouveau service worker) et pouvait resservir les anciens GLB sous les mêmes URLs. Désormais : cache courant uniquement + URL versionnée (`?v=apex-v1.8.x`) — chaque mise à jour recharge forcément les nouveaux fichiers.
- **Vérifié en ligne** : les GLB servis par le déploiement Vercel sont identiques octet par octet aux nouveaux modèles (hachage SHA-256).

## v1.18.3 — 12 nouvelles voitures de sport CC0, mieux structurées

Le parc complet est remplacé par 12 modèles réalistes de mint.gg (CC0 1.0), même format que les précédents (1 mesh, 1 matériau, textures diffuse/orm/normal intégrées, ~19 000 triangles, axe long Z) — aucun changement de code, mêmes noms de fichiers :

- **black** : Cyberpunk Sports Car (noir mat, profil coin du couteau)
- **blue** : Blue Sports Car (bleu brillant, large et basse)
- **cartoon** : 1980s Wedge Sports Car (blanc, coin rétro)
- **gray** : Modern Muscle Car (gris gunmetal métallisé)
- **gtrace** : Track-Only Hypercar (hypercar circuit, aéro agressive)
- **rally** : Grand Tourer Coupe (GT bordeaux, 5 îles détaillées)
- **orange** : Supercar With Scissor Doors (orange, portes ciseaux)
- **purple** : JDM Tuner Sports Car (violet, carbone)
- **red** : Red Sports Car (rouge brillant)
- **supercar** : Electric Hypercar (blanc, profil électrique bas)
- **white** : Gullwing Door Supercar (blanc perle, portes papillon)
- **yellow** : Gold Sports Car (or pâle)

Le masque de vitres géométrique v1.18.2 et l'aperçu avant achat se calculent automatiquement au chargement de chaque nouveau modèle.

## v1.18.2 — repeinture reconstruite : masque de vitres par la géométrie, couleur fidèle au coloris

La peinture sélective a été entièrement repensée et validée sur les vraies textures des 12 voitures :

- **Masque de vitres géométrique** : au chargement de chaque modèle, les triangles situés dans la moitié haute, inclinés (pas le toit, pas le capot) et texels sombres sont identifiés comme vitres et rasterisés dans un masque UV. Pare-brise, vitres latérales et lunette arrière ne sont plus jamais teintés — plus aucune heuristique de couleur hasardeuse.
- **Plus de zones bicolores** : l'ancien masque figeait 60 à 80 % des pixels (toutes les ombres de carrosserie restaient à l'ancienne couleur). Désormais les ombres sont peintes elles aussi : une voiture grise repeinte en « Jaune soleil » devient un vrai jaune uniforme, ombres jaunes foncées conservées.
- **Couleur fidèle au coloris acheté** : la luminance peinte est relative à la luminance médiane du corps (et non conservée brute) — un coloris sombre repeint ressort à la bonne vivacité.
- **Voitures bleues/colo réparées** : le garde-fou « vitre bleutée » avalait la carrosserie bleue (5,7 % de pixels peints) ; il ne s'applique plus aux teintes de la famille du corps (78 % peints après correctif).
- **Validé par simulation** : le rendu a été testé hors-ligne sur les textures réelles (gris, jaune, blanc, bleu) avant intégration — vitres, pneus et feux restent d'origine, carrosserie couverte.
- L'aperçu gratuit avant achat (v1.18.1) reste inchangé : cliquer une couleur la montre sur la voiture, ACHETER confirme, ANNULER annule.

## v1.18.1 — repeinture : vitres et feux préservés, textures nettes, aperçu AVANT achat

Les trois problèmes récurrents sont traités à la racine :

- **Vitres qui changeaient de couleur au repeint** : le masque de peinture est durci — toute zone sombre et peu saturée (vitres teintées, joints, calandres, bas de caisse) est désormais préservée quelle que soit sa teinte, et les feux arrière rouges cuits dans la texture ne sont plus teintés (sauf si la peinture choisie est elle-même rouge). La clause « même famille de teinte » exige maintenant des zones franchement colorées avec un seuil de luminance — fini les vitres gris-bleu rattrapées par la couleur de carrosserie.
- **Arrière des voitures flou** : les textures GLB étaient filtrées sans anisotropie (valeur 1 du GLTFLoader). Le filtrage anisotrope maximal du GPU (jusqu'à ×16) est désormais appliqué à toutes les textures des modèles de voitures, y compris les textures repeintes — les contours arrière, feux et vitres restent nets vus de biais et de loin.
- **Aperçu AVANT achat** : cliquer une peinture non possédée l'affiche gratuitement sur la voiture du showroom (anneau bleu sur le nuancier, rien n'est débité). Un bouton **ACHETER 💎1** confirme l'achat, un bouton **ANNULER** revient à la peinture actuelle. Fermer le hublot ou changer de voiture annule l'aperçu — plus aucun 💎 gaspillé.

## v1.18.0 — audit sécurité « anti-pirate » : sauvegarde signée, données fantôme blindées

Passé du jeu au peigne fin du point de vue d'un attaquant, chaque faille trouvée est corrigée puis re-testée :

- **Sauvegarde signée (anti-triche)** : les champs d'économie (crédits, gemmes, étoiles, records, voitures, peintures, améliorations) sont désormais signés (empreinte cyrb53 + sel) à chaque sauvegarde. Une sauvegarde éditée à la main dans le localStorage (argent/gemmes infinis, étoiles, déblocages) est détectée au chargement et remise à zéro — réglages, langue et commandes conservés. Les anciennes sauvegardes légitimes (sans empreinte) sont acceptées une fois puis signées.
- **Signature insensible à l'ordre des clés** : les objets sont canonicalisés (clés triées) avant empreinte — une reconstruction légitime de la sauvegarde ne peut jamais être prise à tort pour une triche (vérifié par test aller-retour).
- **Données fantôme validées** : le fichier `apex-ghost-<circuit>` du localStorage est strictement validé au chargement (types finis, durée 0,5-600 s, ≤ 2 700 points, multiples de 3, amplitudes bornées) et à l'écriture — impossible d'y injecter du NaN, un tableau géant ou un temps bidon.
- **Vérifié non-exploitable** : pas d'`eval`/`innerHTML`/`Function` (aucune injection possible), codes cadeaux déjà hachés + limite de 5 essais/minute, double achat de peinture déjà bloqué, quai quotidien protégé contre l'horloge reculée, aucun code distant (build mono-fichier, service worker same-origin uniquement).
- **Limite assumée** : un jeu 100 % local ne peut pas empêcher un pirate déterminé de recompiler l'empreinte (le sel est dans le client) — mais toute édition naïve du localStorage coûte maintenant la progression, ce qui arrête les triches occasionnelles.
- Cache hors ligne passé à `apex-v1.8.0`.

## v1.17.2 — analyse profonde du code : 5 bugs corrigés

- **Faux records de tour** : repasser en marche arrière sur la ligne puis la refranchir comptait un « tour » de quelques secondes — record du tour et fantôme étaient alors écrasés par une boucle bidon près de la ligne. Le tour n'est plus chronométré s'il a été invalidé par un demi-tour sur la ligne.
- **Fantôme figé en fin de parcours** : quand votre tour était plus long que le fantôme enregistré, la voiture translucide restait plantée sur la ligne d'arrivée ; elle disparaît maintenant à la fin de son enregistrement.
- **Fuite mémoire des matériaux GLB** : les matériaux clonés des voitures s'accumulaient à chaque course et chaque repeinture (jamais retirés après destruction) — nettoyage systématique dans `disposeCars` et à chaque repeinture du showroom.
- **Fuite du maillage fantôme** : le mesh du fantôme était remplacé sans libérer sa géométrie ni son matériau à chaque record battu.
- **Toasts radar empilés** : deux flashs radar rapprochés s'effaçaient trop tôt (le premier minuteur effaçait le second message) ; le minuteur est maintenant réarmé proprement.
- Cache hors ligne passé à `apex-v1.7.2`.

## v1.17.1 — correctifs confort (fantôme fondu, auto-qualité entre les courses)

- **Fantôme fondu par distance** : la voiture-fantôme devient invisible quand elle est sur votre trajectoire (moins de 3,5 m) et apparaît progressivement quand elle s'en écarte — plus de teinte bleue parasite sur votre voiture au passage de la ligne.
- **Auto-qualité sans à-coups** : la détection de fps lents ne change plus les graphismes en pleine course ; la bascule en qualité moyenne est appliquée entre deux courses, au chargement du niveau suivant.
- **Pluie limitée à la course** : les gouttes n'apparaissent plus dans les menus ni la salle d'exposition.
- Cache hors ligne passé à `apex-v1.7.1`.

## v1.17.0 — gameplay et sensations (écarts, drift→nitro, fantôme, pluie, auto-qualité)

- **Écarts en direct** : le HUD affiche en permanence l'écart en secondes avec la voiture juste devant (▲) et celle juste derrière (▼), calculés sur la progression réelle de chaque pilote.
- **Drift → nitro** : glisser (frein à main ou grande dérive) recharge la jauge de nitro du joueur (14 %/s) — la glisse devient une technique, pas qu'un style.
- **Fantôme du meilleur tour** : votre meilleur tour de chaque circuit est enregistré (mémoire locale) et rejoué en voiture translucide bleue ; il se met à jour dès que vous battez votre record.
- **Pluie jouable** : sur les tracés « variante 1 », la piste est mouillée — freinage et adhérence réduits, asphalte assombri et brillant, 460 gouttes animées qui suivent la caméra.
- **Auto-qualité** : si les premières secondes de course tombent sous 34 fps, le moteur passe seul en qualité moyenne (plus de pixel ratio, ombres réduites, bloom coupé) et l'annonce ; réglable ensuite dans les paramètres.
- **Moteur rival audible** : un bourdonnement grave monte quand un adversaire colle (synergie avec le slipstream déjà en place).
- **Retours haptiques** : vibration légère aux contacts et aux murs, double pulse au flash radar, vibration franche au feu vert (mobiles compatibles).
- **Résultats enrichis** : bannière « RECORD BATTU ! » (traduite en 4 langues) quand le chrono total améliore le meilleur temps ; le compteur 💎 de l'accueil ouvre directement le garage.
- Cache hors ligne passé à `apex-v1.7.0`.

## v1.16.7 — arrières 100 % modèles, raccourcis camouflés, bannière ARRIVÉE

- **Arrières entièrement nettoyés** : la barre de feux plaquée, les échappements ajoutés et les projecteurs qui projetaient un cône de lumière au sol sont supprimés — plus rien n'est collé sur les modèles : l'arrière est celui du modèle 3D, feux cuits dans sa texture (incandescents la nuit).
- **Raccourcis camouflés** : plus de lignes blanches ni de bitume identique sur la branche — bitume assombri et usé, aucune balise : le raccourci se fond dans le décor au lieu d'attirer l'œil.
- **Bannière ARRIVÉE** : grande affiche rouge à damiers posée au-dessus du portique de la ligne, lisible des deux sens de course et visible de loin.
- **Grille de départ retirée** : les cases peintes sur le bitume derrière la ligne sont supprimées.
- Cache hors ligne passé à `apex-v1.6.7`.

## v1.16.6 — HUD télémétrie, menus pro, monde de circuit enrichi

- **HUD course refait « télémétrie »** : cartes à coupes obliques avec liserés rouge/ambre, vitesse en chiffres géants dégradés et penchés avec soulignement racing, boutons tactiles en carrés anguleux (au lieu de cercles), radar et toasts alignés sur le même langage visuel.
- **Menus façon jeu pro** : menu de modes à deux niveaux (titre + sous-titre, chevron de navigation), texture carbone discrète sur l'accueil, tuiles carrière avec survol dynamique et striage des duels de boss, classement final avec bannière de victoire et podium marqué par des liserés or/argent/bronze.
- **Monde enrichi** : grille de départ peinte sur le bitume (8 cases en quinconce), bornes de freinage 100/50 m à l'abord de chaque virage serré, 2 tribunes supplémentaires réparties sur le circuit, 4 tours de projecteurs (lampes incandescentes la nuit), 6 visuels de panneaux publicitaires (au lieu de 3).
- Cache hors ligne passé à `apex-v1.6.6`.

## v1.16.5 — arrières épurés : halos supprimés, diffuseur retiré

- **Orbes lumineux supprimés** : les sprites de halo flottants (phares halos blancs, halos de freinage et clignotants additifs) sont entièrement retirés — la lumière ne provient plus que des feux intégrés aux modèles 3D (émissif cuit dans la texture) et des vraies projecteurs du joueur la nuit.
- **Bac arrière retiré** : le diffuseur sombre plaqué sous le pare-chocs (boîte noire « collage ») est supprimé ; l'arrière garde la barre de feux discrète (rouge terne de jour, incandescente la nuit) et les 2 échappements chromés.
- **Feux arrière affinés** : intensité réduite (1,4 la nuit, 0,15 le jour) pour un rendu intégré, pas surchargé.
- Cache hors ligne passé à `apex-v1.6.5`.

## v1.16.4 — menu de modes, écran de charge sans logo, arrières de voitures détaillés

- **Menu d'ouverture façon jeu pro** : à l'accueil, colonne de boutons à droite — **CARRIÈRE** (ouvre la liste des courses), **GARAGE** (rouleur de voitures, classes et fiches), **MULTIJOUER 🔒** (bientôt). Bouton RETOUR pour revenir au menu depuis le garage.
- **Écran de charge** : le logo-badge disparaît — **APEX OVERDRIVE en grand en haut**, **8 voitures** (au lieu de 5) plus **larges** défilent sur la route animée. L'écran de chargement de course affiche aussi le mot-symbole en haut.
- **Arrières des voitures redessinés** : sur les 12 modèles 3D, ajout d'une **barre de feux arrière pleine largeur** (rouge de jour, incandescente de nuit), d'un **diffuseur** sombre sous le pare-chocs et de **2 échappements** chromés — l'arrière est aussi défini que l'avant, cohérent sur toute la flotte.
- Cache hors ligne passé à `apex-v1.6.4`.

## v1.16.3 — vitres préservées au repaint, écran de charge pro, intro dynamique

- **Vitres : vrai correctif** — la peinture ne se base plus sur un seuil de luminance (insuffisant : sur la voiture bleue, vitres et carrosserie sont toutes deux sombres). L'algorithme détecte maintenant la **teinte dominante de la carrosserie** dans la texture et ne repeint que cette famille de couleur : vitres bleutées/noires, pneus, phares et décos neutres gardent leur teinte d'origine sur **tous** les modèles (analyse pixel par pixel faite sur les 12 GLB).
- **Écran de charge refait « jeu pro »** : logo avec **anneau pulsant + arc doré rotatif**, mot-symbole APEX OVERDRIVE, barre de progression avec **graduations, reflet balayant** et pourcentage en grand format tabulaire.
- **Intro d'ouverture dynamique** : nouvelle couche de **lignes de vitesse** animées en fond, la voiture rouge **traverse l'écran** sous le titre, le sous-titre OVERDRIVE passe en dégradé orange/rouge — la séquence (rayons de lumière, slash rouge, lettres qui claquent, flash) joue à chaque démarrage à froid de l'application.
- Cache hors ligne passé à `apex-v1.6.3`.

## v1.16.2 — décor style rallye

- **Glissières rouge/blanc** : la barrière de sécurité devient galvanisée sur les lignes droites et **rouge sur l'abord de chaque virage serré** (±34 m autour de l'apex), comme les spéciales de rallye.
- **Chevrons d'abordée** : 4 panneaux flèches rouge/blanc par virage serré, placés à l'extérieur avant l'apex, pointant l'intérieur du virage et orientés face aux voitures qui arrivent.
- **Végétation dense** : en forêt et en montagne, la moitié des arbres deviennent des **sapins** (tronc + étages de cônes), presque deux fois plus nombreux (470 arbres, 410 buissons) et plus proches de la piste — les sous-bois défilent au bord du bitume.
- **Montagnes habillées** : anneau de **contreforts** (collines basses) qui relie les sommets au sol, et **calottes de neige** sur les pics (toujours en montagne, et en forêt sous la neige).
- Cache hors ligne passé à `apex-v1.6.2`.

## v1.16.1 — le jeu s'appelle APEX OVERDRIVE

- Renommage partout : titre de l'onglet, description, manifest PWA (nom installé sur le téléphone), écrans d'intro et de chargement, panneaux publicitaires et portique de la ligne de départ dans le monde 3D, application Android (Capacitor) et installateur Windows (Electron). Le logo « A » reste inchangé.
- Cache hors ligne passé à `apex-v1.6.1` pour que les PWA déjà installées reprennent le nouveau nom.

## v1.16.0 — survol caméra au départ, feux vivants, peinture en 💎, économie resserrée

- **Survol de la piste au départ de chaque course (~10 s)** : la caméra part d'un grand plan large en orbite, passe en rasant au-dessus de la grille des adversaires, puis se pose derrière votre voiture — le décompte 3-2-1 démarre pendant le passage bas, et la course s'élance à la pose. Bouton **PASSER ▸** en bas à droite pour démarrer tout de suite.
- **Feux vivants intégrés aux modèles 3D** : halos de phares la nuit, **feux stop rouges au freinage** et **clignotants** du côté du virage sur toutes les voitures (GLB et carrosseries procédurales), en plus des feux émissifs jour/nuit déjà présents dans les modèles.
- **Peinture sélective** : repeindre une voiture ne teinte plus les vitres ni les pneus — la texture d'origine est recoloriée pixel par pixel et seules les zones claires (carrosserie) changent de teinte ; vitres teintées restent noires, vitres claires restent claires.
- **Diamants 💎 (nouvelle monnaie rare)** : on en gagne 2 au départ, +1 en battant un boss, +1 au premier 3★ d'un circuit. Chaque peinture coûte **1 💎**, achetée une seule fois puis réutilisable à volonté sur toutes vos voitures.
- **Économie resserrée** : gains de course divisés d'environ moitié (1er : 160 ₵ + niveau × 7 au lieu de 300 ₵ + niveau × 14, boss ×2 au lieu de ×3), étoiles à 20 ₵ au lieu de 40, cadeaux quotidiens réduits — les voitures se méritent à nouveau.
- **IA plus maligne** : aspiration dans le sillage, dépassement par l'intérieur des virages serrés, freinage tardif calculé et nitro d'attaque quand elle est en chasse.
- **Qualité d'image** : pixel ratio jusqu'à 2,6 sur écrans denses et ombres en 3072 px en réglage « haute ».
- Cache hors ligne passé à `apex-v1.6.0`.

## v1.15.1 — vrai logo de course, écran de charge redessiné

- **Nouveau logo** : un « A » de course penché (dégradé rouge/orange) dont la barre transversale est une route avec bandes centrales, sur fond carbone — l'icône d'application, les favicons et l'icône maskable Android/iOS sont régénérés depuis `public/icons/logo.svg`.
- **Écran de charge refait** : le badge-logo entre en scène avec le mot APEX, fond carbone à rayures diagonales animées, carte de progression translucide avec liseré orange, barre de progression incandescente et bande damier rouge en bas — sur l'écran d'intro et l'écran de chargement de course.
- Cache hors ligne passé à `apex-v1.5.1` (les nouvelles icônes sont retéléchargées).

## v1.15.0 — voitures redressées, feux d'origine, nitro épuré, interface retravaillée

- **Orientation des voitures corrigée** : les modèles supercar étaient conduits à l'envers (la caméra voyait l'arrière). Le retournement superflu a été retiré — le nez regarde désormais la direction de la course.
- **Les rectangles ajoutés sur les carrosseries ont disparu** : plus de phares/feux stop plaqués ni de numéros ronds — les feux présents dans les modèles 3D themselves servent maintenant de feux : la nuit, la texture s'illumine (emissive) et les phares du joueur éclairent réellement la route.
- **Nitro épuré** : le cône de lumière translucide au-dessus des bidons a été supprimé — seuls le disque, l'anneau et le bidon flottant restent sur la piste.
- **Circuits plus variés** : 3 nouveaux archétypes de tracé (en S, losange pincé, épingles à cheveux) élargissent la génération — 14 formes qui tournent au fil des 100 niveaux.
- **Interface retravaillée** : thème « carbone » — panneaux sombres translucides, liserés rouge/orange, boutons et onglets de classes biseautés façon course, barres de stats incandescentes, bande à damier sur la fiche voiture.
- **Coach du tutoriel redessiné** : vrai avatar de pilote-mentor (casque intégral relevé, visière ouverte, casque-micro avec perche animée, combinaison d'écurie, clignement des yeux).
- **SAKURA RX (jaune) offerte** à tous les pilotes : présente dans le garage dès le début, y compris sur les sauvegardes existantes.
- **Musique : 8 pistes** (4 nouvelles CC0 d'OpenGameArt : Hyperflight Racing, Synthwave, Hyper Ultra-Racing, tEcHNo gEeK) et cache hors ligne passé à `apex-v1.5.0`.
- Numéros retirés de la fiche voiture ; `N°` n'apparaît plus dans l'interface.

## v1.14.0 — vraie cinématique d'ouverture en 3D

- **L'ouverture montre maintenant le jeu lui-même** : à l'arrivée sur l'accueil, la caméra 3D effectue un travelling orbitale de ~10 s autour de ta voiture (le vrai modèle 3D, posé sur la grille de départ, phares allumés la nuit) — angle bas à l'avant, rapprochement sur le flanc, puis élévation derrière la voiture, avant de rejoindre en douceur la caméra d'ambiance du circuit.
- L'écran-titre (logo APEX, cartouche « 13 voitures · 10 séries · 100 niveaux ») est désormais **translucide au-dessus de la scène 3D** — les voitures SVG 2D ont disparu au profit des vrais modèles.
- Un toucher passe la cinématique ; « Réglages → Revoir l'intro » la rejoue. Le moteur gère un mode `intro` dédié (caméra + fin automatique), indépendant de l'UI.

## v1.13.0 — pause automatique en arrière-plan, radar corrigé, décor enrichi, nouvelles musiques

- **Sortie de l'application = pause immédiate** : quand l'app passe en arrière-plan (changement d'onglet, autre appli, écran éteint), la course se met automatiquement en pause et l'audio est suspendu. Au retour, l'écran pause permet de reprendre exactement où on en était.
- **Radar (minimap)** : la ligne de départ est désormais matérialisée par un petit drapeau à damier à sa position exacte sur le circuit ; les pastilles des pilotes démarrent sur le tracé au lieu d'apparaître au centre.
- **Décor enrichi** : portails en béton aux entrées/sorties de tunnel, 8 panneaux publicitaires le long des pistes (marques fictives), arches métalliques supplémentaires en pleine course, et silhouette lointaine de la ville (gratte-ciels éclairés la nuit) pour les circuits urbains. Les phares jour/nuit existants restent inchangés.
- **Nouvelles musiques** : les 4 pistes sont remplacées par des morceaux électro/synthwave style jeu de course sous licence **CC0** (Space Synth Wave, City Loop, Oldskool, Montage — voir `public/audio/LICENCE.md`). Bump de cache `apex-v1.4.0` pour les télécharger chez les joueurs existants.

## v1.12.0 — cinématique d'ouverture étendue, installation sur téléphone

- **Ouverture cinématique (~12 s)** : l'écran-titre s'ouvre maintenant en trois actes — révélation du logo APEX (lettres, faisceaux, flash), puis parade des voitures de la flotte aux couleurs du jeu sur la route animée, puis cartouche « 13 voitures · 10 séries · 100 niveaux ». Un toucher passe l'intro à tout moment ; sous `prefers-reduced-motion`, elle se réduit à un fondu court.
- **Installation sur téléphone renforcée** : le bouton ⤓ de la barre d'accueil déclenche l'invite d'installation native (`beforeinstallprompt`) sur Android/Chrome/Edge, et sur iPhone/iPad (Safari ne fournit pas d'invite automatique) il affiche maintenant la marche à suivre (« Partager ⤴ → Sur l'écran d'accueil »). Le bouton n'apparaît que si l'app n'est pas déjà installée.

## v1.11.0 — voitures supercar GLB, bornes de nitro 3D, interface unifiée

- **Voitures supercar** : les 13 voitures utilisent désormais de vrais modèles 3D GLB low-poly (12 formes distinctes, style supercar, licence CC0 — voir `public/models/cars/LICENCE.md`), chargés par `GLTFLoader` avec repli automatique sur les carrosseries procédurales si un modèle manque. Numéros, feux, phares de nuit et flammes de nitro toujours présents ; la peinture personnalisée teinte le modèle.
- **Bornes de nitro 3D** : les bornes au sol deviennent des bidons flottants animés (5 styles : bouteille NOS, bidon hexagonal, aérosol, jerrican, cartouche), jaune +25 %, bleu +50 %, plus grands et visibles de loin ; rayon de ramassage élargi.
- **Interface unifiée** : suppression de l'habillage « émail » v1.9 (mélange de styles, `!important` en cascade) au profit du thème sombre rouge/ambre cohérent ; rotation portrait durcie (unités `dvh`), safe-areas (encoche), corrections de chevauchements HUD, carte du garage avec défilement.
- **Cache** : version des données passée à `apex-v1.3.0` — tous les joueurs retéléchargent les données (modèles inclus) au premier lancement.

## v1.10.0 — nitro à bornes, classes de voitures, phares, museaux

- **Nitro** : un appui lance une poussée jaune qui part toute seule (25 % de la jauge) ; un double appui la passe en bleu (50 %, 2× plus forte et 2× plus rapide). **Plus de recharge automatique** : on ramasse des bornes translucides sur la route (hexagone jaune +25 %, losange bleu +50 %, elles reviennent après 25 s). On démarre avec 60 %.
- **Classes D C B A S** : paliers fixes de vitesse. Voitures et niveaux de déblocage cohérents (D dès 1 et 8, C dès 20/26/31, B dès 38/44/50, A dès 56/64/70, S dès 76/86).
- **Courses exigeantes** : les adversaires suivent une voiture de référence qui dépend du niveau (classe D niv. 1-19, C 20-37, B 38-55, A 56-75, S 76-100), plus de la voiture du joueur. Il faut donc changer de voiture.
- **Limite des améliorations** : une voiture améliorée ne peut pas dépasser le palier de la classe suivante.
- **Phares** : éteints de jour, allumés la nuit, avec deux faisceaux qui éclairent la route.
- **Voitures** : museau en face de supercar (capot incliné, prise d'air, phares en biseau) ; roues rentrées dans la carrosserie ; la monoplace F-78 devient un coupé sport « STRADA F-78 ».

## v1.9.1 — jauge de nitro en arc, paysage forcé

- **Nitro** : jauge en arc en haut de l'écran (pourcentage et repères), orange en nitro simple, bleue en turbo. Corrige la jauge Windows qui restait toujours pleine.
- **Paysage forcé** : sur téléphone resté en portrait, l'interface est tournée d'un quart de tour pour s'afficher en paysage ; l'inclinaison (gyroscope) est adaptée. Les apps natives bloquent aussi le paysage (`scripts/lock-landscape.mjs`, lancé par `npm run cap:sync`).
- **Apps iOS / Android / Windows** : elles embarquent une copie du jeu ; il faut régénérer chaque app (`npm run cap:sync` puis recompiler, `npm run desktop` pour Windows) pour recevoir cette version. La version web / PWA se met à jour seule.

## v1.9.0 — tours par niveau, écran de démarrage animé, habillage vintage

- **Tours** : niveaux 1 à 20 = 1 tour ; 21 à 50 = 2 tours ; 51 à 100 = 3 tours (boss compris).
- **Démarrage** : un écran APEX avec voitures qui passent s'affiche dès l'ouverture de la page (avant même le chargement du jeu), et les voitures continuent de passer pendant le chargement.
- **Habillage vintage** : plaques d'émail (cadre laiton, rivets, grain), palette charbon chaud / ivoire / laiton / rouge émail, titres en Playfair Display italique, boutons façon écusson.

## v1.8.1 — ouverture fiable, sensibilité de l'inclinaison

- **Animation d'ouverture** : elle démarre maintenant une fois la scène 3D prête (avant, elle pouvait se terminer pendant le chargement) et n'est plus coupée par le réglage « réduire les animations » du système. Un bouton « Revoir » dans Réglages > Général la rejoue.
- **Sensibilité de l'inclinaison** (mobile) : curseur de 20 à 160 % dans Réglages > Commandes (60 % par défaut, plus douce qu'avant).

## v1.8.0 — boss, réparation, décors variés, nitro turbo

- **Niveaux boss** tous les 10 niveaux (10, 20, … 100) : duel contre un seul pilote, plus rapide. Victoire = 3 ★ et gain ×3 ; il faut le battre pour avancer.
- **État de la voiture** : au-delà de 70 % de dégâts, impossible de courir sans réparer (bouton 🔧 dans l'écran du circuit) ; en course, une voiture détruite met fin à la course (dernière place, aucun gain).
- **Rejouer une course déjà en 3 ★** ne rapporte que 5 % du gain.
- **Nitro** : un appui = nitro simple (orange) ; **double appui** = turbo bleu, 2× plus puissant et 2× plus gourmand.
- **Décors** : 4 variantes par niveau (rue dense, port avec conteneurs et grues, quartier teinté, forêt d'automne, neige en montagne), bordures de piste de couleurs différentes.
- **Museaux** des voitures en ogive (capot qui plonge, plus de face plate).
- **Réglages en course** : le panneau s'affiche désormais au-dessus de la pause.
- **Ouverture** : voitures de couleurs qui traversent l'écran sur une route animée.

## v1.7.0 — sécurité, réglages à onglets, chapitres, peintures

- **Audit sécurité** (voir `SECURITY.md`) d'après les 14 failles courantes et les 18 obligations légales : en-têtes HTTP (CSP, anti-iframe, nosniff, Permissions-Policy, HSTS…), codes promo hachés avec pause après 5 essais, sauvegarde locale revalidée (types, bornes, voitures connues, plafond de crédits), anti-retour d'horloge sur la récompense quotidienne, `.gitignore` pour les secrets, Dependabot.
- **Confidentialité** : politique intégrée aux réglages et bouton « Effacer mes données ».
- **Réglages à onglets** : Général, Commandes (schéma du clavier), Langue (grille), Confidentialité.
- **Chapitres** : barre de progression par série avec récompenses à 10, 20 et 30 ★ (crédits).
- **Voitures** : choix de peinture (8 couleurs) dans la fenêtre d'amélioration, visible dans le showroom et en course.
- Accessibilité : focus visible, animations réduites si demandé par le système.

## v1.6.0 — raccourcis discrets, ouverture, textes

- **Raccourci** plus étroit (≈ 7 m), glissières adaptées, plus aucun lampadaire, panneau, drapeau, pneu, publicité ni radar sur son tracé, et plus affiché sur la mini-carte.
- **Lignes d'écran** (effet « scanlines » sur PC) supprimées : c'étaient les filigranes qui défilaient.
- **Animation d'ouverture** : faisceaux lumineux, logo APEX lettre par lettre, voiture qui traverse l'écran (toucher pour passer).
- **Typographie** affinée (espacement, chiffres tabulaires, lissage) et textes corrigés (tutoiement homogène, « boost » retiré).
- **Voitures** : museau allongé de 0,5 m et arrondi, phares et pare-chocs avant décalés en conséquence.

## v1.5.4 — voitures de la v1.5.1

- Les voitures reviennent exactement à leur version v1.5.1 (carrosseries lissées, avant les retouches de volume, d'ailes et de roues). Le reste de la v1.5.2 est conservé.

## v1.5.3 — modèles de voitures d'origine

- Retour aux modèles de voitures de la v1.5 (formes d'origine, y compris CLASSICA GT, AURORA X, VEKTOR W) ; seule la peinture reste moins métallique pour qu'elles ne paraissent plus noires.

## v1.5.2 — retours vidéo

- Raccourci **dissimulé** : même asphalte et mêmes lignes que la piste, plus de panneau ni de bords jaunes, et plus aucun arbre ni bâtiment sur son tracé.
- Plus de traces de dérapage hors piste ; poussière réduite, plafonnée et estompée près de la caméra (fini les « barrages » beiges) ; halo du soleil adouci.
- **Plus clair** : asphalte plus clair, ambiance nocturne relevée, peinture des voitures non métallique (elles ne sont plus noires).
- **Voitures** : plus de volume (carrosserie rehaussée), ailes qui recouvrent les roues, roues moins larges et rentrées, sections plus arrondies.
- **Dégâts** : uniquement lors d'un choc à forte vitesse (voiture ou glissière), plus de dégâts au simple contact.
- **Réglages en course** : bouton ⚙ dans le HUD, met en pause et ouvre les réglages ; le son moteur est coupé en quittant la course.
- **Améliorations** de voiture : moteur, pneus, aéro (5 niveaux chacun, payés en crédits), appliquées en course.

## v1.5.1 — éclairage, carrosseries lissées, verrouillage clair

- **Carrière** : un écran de verrouillage montre deux conditions avec ✔/✘ (étoiles requises ET course précédente terminée sur le podium) ; plus de « 30 / 24 » trompeur.
- **Éclairage** plus clair : nouveaux thèmes de jour, exposition et lumière ambiante relevées, brouillard plus lointain, panneaux d'interface plus clairs.
- **Voitures** : carrosseries lissées par sections arrondies (plus de cubes), profils différents pour chaque modèle (coupé fastback, GT, coupé 80s, JDM, classique à long capot, hypercar, supercar en coin, proto, monoplace) ; accessoires aux angles arrondis ; adversaires de styles variés.

## v1.5 — 100 niveaux, circuits variés, nouvelles voitures

- **100 niveaux / 10 séries** (Côte, Montagne, Désert, Forêt, Nuit, Élite, Légende…). Règle d'étoiles claire : 1er = 3 ★, 2e = 2 ★, 3e = 1 ★ ; chaque série demande un total d'étoiles, affiché (« Il te manque N ★ »).
- **Circuits générés** plus longs et plus larges, archétypes différents (épingles serrées, enchaînements rapides, montagne…), **tunnels**, falaises, décors propres à chaque circuit.
- **Raccourcis** : une route en terre rejoint la piste plus loin et fait gagner ~5–6 s ; l'IA l'utilise aussi.
- **Mobile** : bouton marche arrière (R) et « retour piste » (↺), direction au gyroscope plus réactive, repli sur les boutons plus rapide.
- **3 nouvelles voitures** : CLASSICA GT (GT d'époque bordeaux), AURORA X (hypercar blanche/bleue à LED), VEKTOR W (supercar anguleuse).
- Correctif : les voitures étaient invisibles dans le showroom.

## v1.4 — nouvelle interface
- **Accueil showroom** : la voiture tourne en 3D, onglets de classe D/C/B/A/S, barres de stats, flèches précédent/suivant, achat/choix/réparation, bouton CARRIÈRE, duel en ligne verrouillé.
- **Carrière dans sa propre fenêtre** : 5 séries (Amateur, Urbain, Club, Championnat, Maîtres) avec onglets, tuiles, étoiles requises pour entrer ; fenêtre de détail de course (récompenses 3e/2e/1er, meilleur temps, tracé, voiture + score, bouton COURSE).
- **Chargement de course** avec tableau des adversaires, tracé et astuces ; **classement** final avec bouton SUIVANT.
- **Récompense quotidienne** (7 jours), **réglages** complets (musique/sons séparés, flou de vitesse, caméra derrière/dessus, qualité, pilotage boutons/auto/inclinaison, langue FR/EN/ES/PT, code promo, version).
- **Tutoriel de première ouverture** : coach, choix du mode de pilotage, main qui guide CARRIÈRE → première tuile → COURSE, pauses pédagogiques en course (virage, glisse avec FREIN, nitro), classement, SUIVANT, bouton PASSER.
- **Nouveau HUD** : pause, position/tour, tracé de la route devant, panneau de virage, vitesse + temps, état de la voiture, nitro, lignes de vitesse.
- **Gyroscope** : trois sources de capteur (devicemotion, deviceorientation, Accelerometer), test en direct dans les réglages, bouton d'inversion, repli automatique sur les boutons avec message.
- Mode de pilotage **AUTO**, chevrons bleus avant les virages, volume musique indépendant.
