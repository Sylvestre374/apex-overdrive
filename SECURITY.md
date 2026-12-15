# Sécurité — APEX Track Day

Jeu 100 % local (aucun serveur, aucun compte, aucune base de données, aucun envoi de fichier).

## Audit (14 failles courantes + 18 obligations légales)

| Point | État |
|---|---|
| Page /admin, ID modifiable dans l'URL | Sans objet : pas de back-end ni de pages protégées |
| Clés d'API dans le navigateur, `.env` dans git | Aucune clé ; `.env*`, `*.pem`, `*.key` ajoutés au `.gitignore` |
| Prix modifié, quantité négative, paiement simulé | Pas de paiement. Les prix sont des constantes ; la sauvegarde locale est revalidée (types, bornes, voitures connues, plafond de crédits) à chaque chargement |
| Code promo ×100 | Codes stockés sous forme d'empreintes (plus en clair), 1 usage par code, pause de 60 s après 5 essais ratés |
| Rôle « admin » à l'inscription, code à 4 chiffres | Sans objet : pas d'inscription |
| Instructions d'IA ignorées | Sans objet : aucune IA embarquée |
| Script dans le pseudo (XSS) | React échappe tout ; aucun `innerHTML`/`eval` ; CSP stricte (`script-src 'self'`, pas de domaines tiers) |
| Faux fichier uploadé, injection SQL | Sans objet : ni upload ni base |
| Double récompense quotidienne (horloge reculée) | Bloquée |
| En-têtes HTTP | CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP, HSTS (voir `vercel.json`) |
| Electron | `contextIsolation`, `sandbox`, pas de `nodeIntegration`, navigation externe bloquée |
| Dépendances | Dependabot activé (`.github/dependabot.yml`) ; lancer aussi `npm audit` |

Limite honnête : dans un jeu qui tourne entièrement chez le joueur, la sauvegarde locale reste modifiable par quelqu'un qui le veut. Ce n'est un risque que si un classement en ligne est ajouté un jour : il faudra alors valider les scores côté serveur.

## Légal (RGPD / accessibilité)

- Pas de cookies, pas de traceurs, pas d'analytics, pas de publicité, pas de faux avis → pas de bandeau cookies nécessaire.
- Politique de confidentialité intégrée (Réglages → Confidentialité) et bouton « Effacer mes données ».
- Polices et sons embarqués (aucun service tiers) ; polices sous licence OFL ; voitures, pilotes et marques fictifs.
- Accessibilité : focus visible au clavier, animations réduites si `prefers-reduced-motion`, commandes clavier documentées.

## Signaler une vulnérabilité

Ouvrir une *issue* privée (« Security advisory ») sur https://github.com/Sylvestre374/apex-track-day.
