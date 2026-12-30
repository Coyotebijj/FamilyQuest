# FamiliQuest : synchroniser les téléphones (version sécurisée)

Durée : environ 30 minutes, une seule fois. Tout est gratuit (offre « Spark » de Firebase, pas de carte bancaire).
Les noms des boutons de la console Firebase peuvent légèrement changer ; l'idée reste la même.

## Comment ça marche
- Les **parents** se connectent avec **un compte famille** (adresse e-mail + mot de passe, adresse vérifiée). Les parents utilisent le même compte.
- Les **enfants** n'ont ni e-mail ni mot de passe : un parent leur donne un **code d'invitation** (ou un QR code), à usage unique, valable 24 h.
- Seul un parent connecté peut écrire les **points, l'XP, les tâches** et **valider ou refuser** une demande. Un enfant ne voit et ne crée que **ses** demandes.
- Le **code parent** (PIN) reste sur le téléphone : il n'est jamais envoyé sur Firebase.

## 1. Créer le projet
1. https://console.firebase.google.com → **Ajouter un projet** → nom au choix → tu peux refuser Google Analytics → **Créer**.

## 2. Récupérer la configuration
1. Page d'accueil du projet → icône **Web** `</>` → surnom `FamiliQuest` (ne coche pas « Firebase Hosting ») → **Enregistrer**.
2. Firebase affiche un bloc `firebaseConfig = { apiKey, authDomain, projectId, ... appId }`. Garde cette page ouverte.

## 3. Activer la connexion
**Build → Authentication → Commencer → Méthode de connexion**, puis active les **deux** fournisseurs :
- **Anonyme** (utilisé par les enfants) ;
- **Adresse e-mail/Mot de passe** (utilisé par les parents ; laisse « lien envoyé par e-mail » désactivé).

## 4. Créer la base et publier les règles
1. **Build → Firestore Database → Créer une base de données** → un serveur en Europe → mode **production**.
2. Onglet **Règles** : efface tout, colle le contenu du fichier **`firestore.rules`** de ce dépôt, puis **Publier**.
   Ces règles sont ce qui empêche un enfant de modifier les points ou de se donner le rôle parent. Ne les modifie pas sans refaire les tests (dossier `securite/tests` de l'archive complète).

## 5. Mettre la configuration dans l'application
Dans le fichier **`js/config.js`**, remplis les 4 valeurs de la ligne `const FQ_FIREBASE = { apiKey: "", authDomain: "", projectId: "", appId: "" };` avec celles de l'étape 2 (garde les guillemets). Ces valeurs ne sont pas secrètes : la sécurité vient des règles.
Dépose ensuite les fichiers sur GitHub (dossiers `css` et `js` compris).

## 6. Première utilisation
**Premier téléphone (parent)**
1. Ouvre l'application → **Un parent** → **Démarrer sans synchronisation** → crée ton code parent et configure les membres.
2. Mode parent (cadenas) → **Paramètres › Famille et sécurité** → **👤 Compte parent** → **Créer un compte** (adresse e-mail + mot de passe long et unique), puis clique sur le lien reçu par e-mail et appuie sur **J'ai vérifié mon adresse**.
3. **🔐 Famille sécurisée** → crée la famille, puis **Activer la synchronisation sécurisée** (une sauvegarde JSON est téléchargée : garde-la). Avant, traite les demandes en attente.

**Téléphone d'un enfant**
1. Sur le téléphone du parent : **🔐 Famille sécurisée → Inviter un enfant** → appuie sur son prénom : un code et un QR code s'affichent.
2. Sur le téléphone de l'enfant : ouvre l'application → **Un enfant** → saisis le code (ou scanne le QR code) → **Rejoindre**.

**Autre téléphone de parent** : **Un parent → Me connecter avec le compte famille** → même adresse e-mail et même mot de passe, puis crée son propre code parent.

Une pastille 🟢 en haut de l'écran indique que le téléphone est synchronisé (🟡 connexion, 🟠 hors ligne).

## 7. Test rapide
1. Enfant : **✅ J'ai terminé** → la demande apparaît chez le parent (pastille rouge sur Accueil).
2. Parent : **Valider** → l'enfant voit ses points et « 🎉 ».

## Notifications
- Cloche 🔔 en haut de l'écran : l'historique de ce qui s'est passé (demandes, validations, nouvelles tâches, missions, niveaux, badges) et le bouton **Activer les notifications**.
- Une fois activées, elles s'affichent aussi **quand l'application est en arrière-plan**.
- **iPhone** : iOS 16.4 ou plus, et ouvrir FamiliQuest depuis l'icône ajoutée à l'écran d'accueil.
- **Application complètement fermée** : sans serveur d'envoi, le téléphone ne peut pas être réveillé. Les alertes apparaissent à la prochaine ouverture. Les vraies notifications « push » demandent des Cloud Functions, donc une offre payante : elles ne sont pas utilisées.

## En cas de problème
Paramètres › Famille et sécurité : la ligne « Synchronisation » affiche la cause.

| Message | Que faire |
|---|---|
| `permission-denied` | Les règles ne sont pas publiées (étape 4), ou le parent n'est pas connecté avec le compte famille, ou son adresse n'est pas vérifiée. |
| « Connecte-toi avec le compte famille » | Paramètres › Compte parent › Connexion. |
| `auth/operation-not-allowed` | Active « Anonyme » **et** « Adresse e-mail/Mot de passe » (étape 3). |
| `auth/api-key-not-valid` ou `invalid-api-key` | Une valeur de `js/config.js` est mal recopiée. |
| « Il reste des demandes en attente » | Valide, refuse ou annule-les, puis réessaie. |
| « Code introuvable », « expiré », « déjà utilisée » | Crée une nouvelle invitation depuis le téléphone parent. |
| L'e-mail de vérification n'arrive pas | Regarde les indésirables, puis **Compte parent → Renvoyer l'e-mail de vérification**. |
| « Chargement impossible » | Pas de réseau, ou un filtre bloque `gstatic.com`. L'application réessaie toute seule. |

Le bouton **🔄 Synchroniser maintenant** relance la connexion. Sans réseau, tout continue de marcher : les demandes des enfants partent toutes seules au retour du réseau.

## Ce qu'il faut savoir (limites)
- Les parents partagent le même compte : on ne peut pas savoir lequel a validé une demande. Pour retirer l'accès à quelqu'un, change le mot de passe du compte.
- N'importe qui peut créer un compte et sa propre famille (une par compte) ; un appareil malveillant peut tenter d'épuiser le quota gratuit (pas de limitation de débit sous Spark).
- Pas de double authentification. Un téléphone de parent reste toujours en mode parent (pas de cadenas) : protège-le avec le verrouillage de ton téléphone, car quiconque l'ouvre a tous les pouvoirs de parent.
- Un enfant peut modifier l'affichage de **son** téléphone, mais rien n'est écrit sur la base : il n'a aucun droit d'écriture.
- **Deux parents en même temps** : si deux parents modifient dans la même seconde, la dernière modification gagne.
- **Taille** : l'application garde la base légère (demandes traitées supprimées après 30 jours, historique ancien résumé au-delà de 3 000 lignes). L'offre gratuite suffit très largement à une famille.
