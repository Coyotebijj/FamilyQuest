# FamiliQuest : activer la synchronisation entre téléphones (Phase 7)

Durée : environ 10 minutes, une seule fois. Tout est gratuit (offre « Spark » de Firebase, pas de carte bancaire).
Les noms des boutons de la console Firebase peuvent légèrement changer ; l'idée reste la même.

## 1. Créer le projet
1. Va sur https://console.firebase.google.com et connecte-toi avec ton compte Google.
2. **Ajouter un projet** → nom : `familiquest` → tu peux refuser Google Analytics → **Créer**.

## 2. Récupérer la configuration
1. Sur la page d'accueil du projet, clique sur l'icône **Web** `</>` (« Ajouter une application »).
2. Surnom : `FamiliQuest`. Ne coche pas « Firebase Hosting ». **Enregistrer**.
3. Firebase affiche un bloc `const firebaseConfig = { apiKey: ..., authDomain: ..., projectId: ..., appId: ... }`. Garde cette page ouverte.

## 3. Activer la connexion anonyme
**Build → Authentication → Commencer → Méthode de connexion → Anonyme → Activer → Enregistrer.**

## 4. Créer la base Firestore
1. **Build → Firestore Database → Créer une base de données**.
2. Emplacement : un serveur en Europe (par exemple `eur3` ou `europe-west`). Mode **production**.
3. Onglet **Règles** : efface tout, colle le contenu du fichier `firestore.rules`, puis **Publier**.

## 5. Mettre la configuration dans l'application
*(Déjà fait dans la version livrée pour le projet `familyquest-febb0` : vérifie seulement que la ligne n'est pas vide.)*

Dans `index.html`, cherche la ligne :

    const FQ_FIREBASE = { apiKey: "", authDomain: "", projectId: "", appId: "" };

et remplis les 4 valeurs avec celles de l'étape 2 (garde les guillemets). Ces valeurs ne sont pas secrètes.
Dépose ensuite `index.html` **et** `service-worker.js` sur GitHub (comme d'habitude).

## 6. Première utilisation
- **Téléphone parent** : ouvre l'application → **Un parent** → **Non, je crée la famille** → crée ton code parent (6 à 8 chiffres) → note le **code famille** affiché (6 caractères). Tu le retrouves ensuite dans Paramètres › Famille et sécurité.
- **Téléphone de chaque enfant (Jade, Ruby, Phoebe)** : ouvre l'application → **Un enfant** → saisis le code famille → choisis le prénom.
- **Deuxième téléphone parent** (si besoin) : **Un parent** → **Oui, j'ai un code famille** → code famille, puis ton code parent.

Une pastille 🟢 en haut de l'écran indique que le téléphone est synchronisé (🟡 connexion, 🟠 hors ligne).

## 7. Test rapide (moins de 5 secondes)
1. Parent : ajoute une tâche → elle apparaît sur les téléphones des enfants.
2. Enfant : « ✅ J'ai terminé » → la demande apparaît chez le parent (pastille rouge sur Accueil).
3. Parent : Valider → l'enfant voit ses points et « 🎉 ».

## Notifications (Phase 8)
- Appuie sur la cloche 🔔 en haut de l'écran : tu y retrouves tout ce qui s'est passé (demandes, validations, nouvelles tâches, missions, niveaux, badges), et le bouton **Activer les notifications**.
- Une fois activées, elles s'affichent aussi **sur l'écran du téléphone quand l'application est en arrière-plan**.
- **iPhone** : il faut iOS 16.4 ou plus, et ouvrir FamiliQuest depuis l'icône ajoutée à l'écran d'accueil (Partager › Sur l'écran d'accueil).
- **Application complètement fermée** : sans serveur d'envoi, le téléphone ne peut pas être réveillé. Les alertes apparaissent alors à la prochaine ouverture, résumées dans la cloche. Les vraies notifications « push » (application fermée) demandent un serveur d'envoi (Firebase Cloud Functions, qui nécessite un abonnement avec carte bancaire) : c'est prévu en Phase 10 si tu le souhaites.

## En cas de problème
Va dans Paramètres › Famille et sécurité : la ligne « Synchronisation » affiche la cause.

| Message | Que faire |
|---|---|
| `permission-denied` | Les règles Firestore ne sont pas publiées (étape 4.3) ou la connexion anonyme n'est pas activée (étape 3). |
| `auth/operation-not-allowed` | Active la connexion **Anonyme** (étape 3). |
| `auth/api-key-not-valid` ou `invalid-api-key` | Une valeur de l'étape 5 est mal recopiée. |
| « Code famille introuvable » | Vérifie le code (6 caractères, sans espace) ; il vient du téléphone parent. |
| « Chargement impossible » | Pas de réseau, ou un filtre bloque `gstatic.com`. L'application réessaie toute seule. |

Le bouton **🔄 Synchroniser maintenant** relance la connexion. Sans réseau, tout continue de marcher : les demandes des enfants partent toutes seules au retour du réseau.

## Ce qu'il faut savoir
- **Sécurité** : le verrouillage parent / enfant protège contre une utilisation normale de l'application. Avec la connexion anonyme, un enfant très doué avec les outils de développement du navigateur pourrait modifier ses données. Pour une protection côté serveur, on pourra ajouter plus tard un vrai compte parent (e-mail + mot de passe).
- **Deux parents en même temps** : si deux parents modifient dans la même seconde, la dernière modification gagne.
- **Taille** : l'application garde la base légère (demandes traitées supprimées après 30 jours, historique ancien résumé au-delà de 3 000 lignes). L'offre gratuite de Firebase est très largement suffisante pour une famille.
- **Changer de téléphone** : un nouveau téléphone parent rejoint la famille avec le code famille et le code parent ; rien n'est perdu.
