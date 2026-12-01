# DragStore Pro

Caisse et gestion pour une droguerie de quartier en Tunisie : ventes au comptant, par carte ou
**à crédit**, stock, factures avec TVA et timbre fiscal, comptes clients et notifications.

| Dossier                           | Contenu                                                      |
| --------------------------------- | ------------------------------------------------------------ |
| [`DragStore-Pro/`](DragStore-Pro) | Interface : React (Vite, TanStack Router/Query, Tailwind)    |
| [`backend/`](backend)             | Serveur : Node 24, Express 5, MongoDB |
| `demarrer-dragstore.bat`          | Démarrage du serveur sous Windows (production)               |
| `DragStore-Pro.zip`               | L'export d'origine du frontend, non modifié                  |

## Démarrer en développement

Node.js **24 ou plus récent** est nécessaire. Renseignez d'abord la connexion MongoDB dans
`backend/.env` (`MONGODB_URI`, voir plus bas). Ouvrez ensuite deux terminaux :

```sh
cd backend && npm install && npm run dev          # API sur :4000, données de démo au 1er démarrage
cd DragStore-Pro && npm install && npm run dev    # interface sur http://localhost:5173
```

Comptes de démo : `admin` / `admin123`, `vendeur1` / PIN `1234`, `vendeur2` / PIN `5678`.

Si la base de démo date d'une version précédente (produits d'épicerie), ouvrez
**Paramètres → Données → Réinitialiser la démo** pour charger le catalogue droguerie.

Pour tester avec un téléphone sur le même Wi-Fi, utilisez `npm run dev:lan` à la place de
`npm run dev`.

## Mettre en production (PC du magasin)

1. `cd DragStore-Pro && npm ci && npm run build`
2. `cd backend && npm ci --omit=dev`, puis dans `backend/.env` : `NODE_ENV=production`,
   `MONGODB_URI=`, `ADMIN_PASSWORD=` (10 caractères minimum, sert au premier démarrage sur une
   base vide), `HOST=0.0.0.0`.
3. Lancez `demarrer-dragstore.bat`, ou installez-le comme service (NSSM ou pm2) pour qu'il
   démarre avec Windows.
4. Les caisses ouvrent `http://<adresse-du-PC>:4000`.

Sans HTTPS sur un réseau local fermé, ajoutez `COOKIE_SECURE=false`. Pour que les téléphones
puissent utiliser leur caméra, activez HTTPS : voir [backend/README.md](backend/README.md#https-needed-for-phone-cameras).
Les sauvegardes sont automatiques (chaque jour, dans `backend/data/backups`) : copiez ce dossier
régulièrement sur une clé USB. Restauration : `npm run restore -- <fichier> --yes` dans `backend`.

## Base de données MongoDB

1. Sur MongoDB Atlas : **Database Access** → créez un utilisateur dédié avec le rôle
   `readWrite` sur la base `dragstore` uniquement (pas « Atlas admin »).
2. **Network Access** : autorisez seulement l'adresse IP publique du magasin, pas `0.0.0.0/0`.
3. **Connect → Drivers** : copiez la chaîne `mongodb+srv://…`, remplacez `<db_password>` par le
   mot de passe, et collez-la dans `backend/.env` → `MONGODB_URI=`.
4. Démarrez le serveur : il crée lui-même les collections et les index, puis les données de démo
   (en développement) ou un magasin vide avec le compte admin (en production).

Seul le serveur connaît la chaîne de connexion. Le navigateur n'accède jamais à MongoDB : tout
passe par l'API, qui vérifie la session, les droits et chaque champ reçu. Ne partagez jamais
`backend/.env` (il est exclu de Git).

## Lecteurs de codes-barres

À régler par appareil dans **Paramètres → Lecteurs de codes-barres** (avec une zone de test).

| Lecteur                                        | Comment l'utiliser                                                                                                                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Douchette **USB**                              | Branchez-la : elle « tape » le code. Rien à installer.                                                                                                                                                                                     |
| Douchette **Bluetooth** (mode clavier / HID)   | Appairez-la avec le PC, la tablette ou le téléphone : elle fonctionne comme une douchette USB. Si elle n'est pas reconnue, augmentez le délai dans les réglages.                                                                           |
| Douchette **série** (USB-COM ou Bluetooth SPP) | Activez « Douchette série », puis « Choisir le port » (Chrome ou Edge). En Bluetooth SPP, Windows crée un port COM lors de l'appairage.                                                                                                    |
| **Caméra** de l'appareil                       | Bouton caméra à la caisse. Fonctionne en `https://` ou sur `http://localhost`.                                                                                                                                                             |
| **Téléphone** comme scanner sans fil           | Bouton « Téléphone » à la caisse : un QR code et un code à 6 chiffres s'affichent. Sur le téléphone, scannez le QR code (ou ouvrez `/scanner`), connectez-vous et saisissez le code. Chaque code lu arrive dans le panier de cette caisse. |

- **Encaissement** : par scan, avec n'importe lequel de ces lecteurs, ou manuellement (bouton
  clavier, recherche par nom ou clic sur le produit).
- **Création de produit** : le code-barres ne peut être saisi que par un scan (douchette,
  téléphone ou caméra). Il n'est plus généré automatiquement et ne se tape pas au clavier.

## Fonctions principales

- **Crédit client** : moyen de paiement « Crédit » à la caisse, avec un acompte facultatif et un
  plafond par client. La page **Clients & crédits** affiche les soldes et l'historique, permet
  d'encaisser les règlements et de filtrer les retards.
- **Notifications** (cloche en haut) :
  - ruptures de stock ;
  - stocks sous le minimum ;
  - crédits élevés impayés depuis longtemps (seuils réglables dans **Paramètres → Remises &
    crédits**, 200 DT et 30 jours par défaut).
- **Apparence** : thème clair, sombre ou système, 8 palettes de couleurs ou des couleurs
  personnalisées, choix des coins arrondis. Ces réglages sont propres à chaque appareil.
- **Remise maximale des vendeurs** : 10 % par défaut, réglable et vérifiée par le serveur.
- **Export Excel (CSV)** des ventes depuis **Factures & Ventes**.
- **Hors ligne** : toutes les polices sont intégrées. Rien n'est chargé depuis internet.
