# FamiliQuest — structure du projet (v2.9, découpage « étape 1 »)

Aucune logique n'a été modifiée : les fichiers `css/` et `js/` sont l'original coupé aux limites de sections, dans le même ordre.

```
index.html            structure HTML (assistant, écrans, panneau Paramètres) + liens vers css/ et js/
css/                  chargés dans cet ordre (la cascade est inchangée)
  accueil.css  base.css  mise-en-page.css  parametres.css  responsive.css  mobile.css  roles.css  cartes-nav.css
js/                   scripts classiques chargés dans cet ordre (portée globale partagée, comme avant)
  core.js           utilitaires (esc, toast, sélecteur de membre)
  config.js         ← configuration Firebase (la seule chose à éditer pour changer de projet)
  roles.js          parent / enfant, PIN, première utilisation, code famille
  stats.js          statistiques + historique
  gamification.js   XP, niveaux, badges, missions du jour
  notifications.js  cloche et notifications du téléphone
  pwa.js            installation, mises à jour
  demandes.js       demandes « j'ai fait » / « j'achète », validation
  sync.js           synchronisation Firebase (SDK compat chargé à la demande)
  cartes-accueil.js cartes et écran d'accueil
  navigation.js  donnees.js  taches.js  recompenses.js  calendrier.js  parametres.js  rendu.js
  main.js           init() et liaisons d'événements
  demarrage.js      animation, enregistrement du service worker, assistant de démarrage
service-worker.js   cache v12 : précache de tous les fichiers ci-dessus ; ne supprime plus que les caches « familiquest-* »
manifest.json  apple-touch-icon.png  screenshot-*.png  firestore.rules (règles d'origine, inchangées)
securite/           conception Spark, règles candidates, tests (rien n'est déployé)
tools/split.py      script reproductible du découpage (prouve l'équivalence octet pour octet)
```

Pourquoi des scripts classiques et pas des modules ES : le code partage ~150 fonctions/variables globales et 21 gestionnaires `onclick=` en ligne.
Passer aux modules ES demanderait de réécrire ces liaisons ; ce sera plus sûr de le faire en même temps que la suppression des gestionnaires en ligne (étape sécurité).

⚠ `icon-192.png` et `icon-512.png` (référencés par le manifeste et le service worker) ne faisaient pas partie des fichiers fournis : ils doivent rester dans le dépôt.
