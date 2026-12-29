# FamiliQuest : structure du projet

Application familiale gamifiée (tâches, missions, récompenses, niveaux), installable comme PWA, synchronisée par Firebase (offre gratuite Spark).

```
index.html           structure HTML (écran d'accueil, écrans, panneau Paramètres) + liens vers css/ et js/
css/                 chargés dans l'ordre : accueil, base, mise-en-page, parametres, responsive, mobile, roles, cartes-nav, comptes, famille
js/                  scripts classiques, chargés dans l'ordre d'index.html (portée globale partagée)
  core, config         utilitaires ; configuration Firebase (la seule chose à éditer pour changer de projet)
  roles                parent / enfant, code parent (PIN), première utilisation
  stats, gamification, notifications, pwa, demandes
  sync                 état de la synchronisation, file d'attente, initialisation de Firebase (fbCore)
  comptes              comptes parents (e-mail, vérification, mot de passe oublié)
  qrcode-lib, famille  famille sécurisée, invitations (code et QR code), rattachement
  securite             synchronisation sécurisée (fq2/…) et activation par téléphone
  cartes-accueil, navigation, donnees, taches, recompenses, calendrier, parametres, rendu, main, demarrage
service-worker.js    cache hors ligne (réseau d'abord) ; version à incrémenter à chaque mise à jour
firestore.rules      règles de sécurité Firestore à publier dans la console Firebase
manifest.json  icon-*.png  apple-touch-icon.png  screenshot-*.png     installation PWA
GUIDE-FIREBASE.md    mise en service de la synchronisation
```

La sécurité repose sur les règles Firestore (parents = compte e-mail vérifié, enfants = invitation) : voir `GUIDE-FIREBASE.md`. Ne les modifie pas sans relancer les tests.
