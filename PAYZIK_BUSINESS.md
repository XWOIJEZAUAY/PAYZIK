# PAYZIK — Dossier complet pour business plan / business model / rapport

Ce fichier regroupe, en langage simple, toutes les informations utiles sur le produit PAYZIK, son marché, ses fonctions, sa technique, ses données, ses coûts et ses pistes de revenus. Ce n'est pas forcément un document "propre", mais il contient les infos indispensables pour faire un rapport complet.

## 1. Identité du produit

- Nom du produit : PAYZIK POS / PAYZIK — "Le réseau des commerces connectés".
- Slogan principal : "Ta caisse parle enfin ta langue."
- Autres phrases de marque : "Vends plus vite. Compte juste. Garde tes clients." / "Azul ! Le hanout passe au niveau supérieur."
- Type de produit : application web/PWA installable, empaquetable en app mobile Android/iOS avec Capacitor, sans réécrire le code React.
- Cible principale : les commerces de proximité au Maroc, surtout les hanouts, épiceries, pharmacies, cafés et pâtisseries.
- Cible secondaire : les clients finaux qui achètent dans ces commerces.
- Langue de l'interface : français principalement, avec support vocal/texte en darija et tamazight (Souss). L'IA comprend et répond dans ces langues.
- Monnaie : dirham marocain (DH).
- Couleurs officielles : rose/fuchsia #E91E83, violet profond #51206F, violet intermédiaire #8136A8, encre #21152C, lavande #F1E5FA. Typographie Inter.
- Logo/avatar officiel : https://payzik-l5fn.vercel.app/icons/icon-512.png. Ne pas redessiner le logo.
- Ton de marque : chaleureux, proche du hanout marocain, moderne, jamais "corporate". Pas de faux chiffres ni faux avis.

## 2. Problème résolu

PAYZIK répond aux problèmes des petits commerces de proximité :

- caisse manuelle ou calcul mental ;
- erreurs de prix et de rendu de monnaie ;
- stock mal suivi ;
- carnet de crédit papier ("kridi") difficile à gérer ;
- perte de clients car pas de fidélité ni de visibilité ;
- pas de paiement digital simple pour les petits montants ;
- pas d'outil de pilotage (chiffre d'affaires, ventes, clients) ;
- pas de présence en ligne pour les petits commerces.

## 3. Solution proposée

PAYZIK est une caisse intelligente complète pour le commerce de proximité :

- encaissement rapide par texte ou voix ;
- gestion du stock ;
- carnet de crédit (kridi) ;
- cartes PAYZIK rechargeables avec QR code ;
- carte publique des commerces du réseau ;
- notifications serveur cross-appareils ;
- tableau de bord / bilan ;
- commandes restaurant/tables ;
- promotions et offres ;
- onboarding commerçant avec géolocalisation business ;
- application installable hors ligne (PWA) ;
- support mobile Android/iOS.

## 4. Rôles utilisateurs

Il y a deux rôles principaux :

### Commerçant (merchant)

- crée un compte ;
- crée/gère sa boutique ;
- ajoute/modifie/supprime des produits ;
- encaisse des ventes ;
- gère le stock ;
- gère les crédits clients (kridi) ;
- gère les cartes PAYZIK et recharges ;
- reçoit des commandes ;
- crée des promotions ;
- consulte le bilan ;
- gère son profil et sa boutique.

### Client (customer)

- crée un compte ;
- découvre les commerces du réseau sur une carte/liste ;
- consulte le catalogue d'une boutique ;
- utilise une carte PAYZIK ;
- reçoit des notifications ;
- peut être lié à un commerçant pour le crédit.

Il n'y a pas de rôle admin visible dans le code actuel.

## 5. Fonctionnalités détaillées

### 5.1 Authentification et comptes

- inscription par email ;
- connexion par email ;
- connexion Google OAuth ;
- rôles : merchant / customer ;
- persistance de session ;
- profil utilisateur avec nom, email, rôle, image, premium ;
- onboarding par étapes pour le commerçant ;
- brouillon d'inscription conservé à chaque étape ;
- finalisation après confirmation email ;
- compte par email unique.

### 5.2 Boutique et géolocalisation

- boutique avec nom, ville, image, coordonnées ;
- publication de la boutique uniquement avec une adresse professionnelle ;
- géocodage via Nominatim (OpenStreetMap), pays Maroc ;
- GPS uniquement après clic explicite ;
- possibilité de modifier la position plus tard ;
- interdiction d'utiliser l'adresse personnelle du commerçant ;
- carte publique des commerces géolocalisés ;
- liste complète des boutiques publiées par défaut ;
- filtres optionnels ;
- popup avec logo, nom, catégorie, adresse/quartier et bouton "Voir la boutique" ;
- clustering quand beaucoup de boutiques ;
- attribution OpenStreetMap obligatoire et visible.

### 5.3 Caisse (POS)

- ticket de vente ;
- ajout de produits au panier ;
- quantités ;
- total en DH ;
- paiement par cash, crédit, carte, wallet ;
- nom du client optionnel ;
- vider le ticket ;
- encaissement vocal/texte ;
- scanner de produits ;
- ticket numéroté ;
- historique des ventes ;
- annulation de vente ;
- mise à jour du stock après vente.

### 5.4 IA et voix

- intégration Gemini et Anthropic ;
- caisse en mode "caisse" et mode "client" ;
- séparation des intentions chat vs commande ;
- recherche de produits par nom/alias ;
- support darija/tamazight ;
- saisie vocale ;
- reconnaissance de codes-barres ;
- recherche d'images produits via Open Food Facts ;
- réponses courtes qui préservent le sens ;
- ne transforme pas un produit introuvable en salutation.

### 5.5 Stock

- liste des produits ;
- catégories : Boissons, Épicerie, Hygiène, Frais ;
- prix en DH ;
- stock ;
- emoji ;
- alias (variantes vocales) ;
- code-barres ;
- image ;
- note et nombre d'avis ;
- ajout de produit ;
- modification de produit ;
- suppression de produit ;
- ajustement de stock (+12 etc.) ;
- recherche par nom ;
- filtre par catégorie ;
- état vide clair ;
- synchronisation cloud manuelle possible ;
- images automatiques pour références courantes.

### 5.6 Kridi (crédit)

- carnet de crédit par client ;
- dette en DH ;
- historique des entrées ;
- achat à crédit avec détail des articles ;
- acompte ;
- clients liés depuis PostgreSQL ;
- fusion des clients cloud ;
- téléphone et note client ;
- date depuis laquelle le client est suivi.

### 5.7 Cartes PAYZIK

- carte rechargeable ;
- code public unique dans QR ;
- nom, téléphone, solde ;
- propriétaire ;
- PIN pour seuil ;
- top-up (recharge) ;
- paiement ;
- transactions topup/pay ;
- historique ;
- scan QR ;
- génération QR.

### 5.8 Recharges

- historique des recharges ;
- statuts pending/completed selon données ;
- client associé ;
- montant ;
- date ;
- synchronisation cloud.

### 5.9 Commandes

- commandes de tables numérotées ;
- lignes de commande ;
- total ;
- statut : new, preparing, served ;
- payé ou non ;
- méthode de paiement ;
- nom client ;
- code carte ;
- date de création.

### 5.10 Promotions et offres

- promotions commerçant ;
- titre, description, actif/inactif ;
- publicités/offres réseau ;
- mise en avant premium ;
- cashback pourcentage sur commerces.

### 5.11 Carte publique et découverte

- carte OpenStreetMap ;
- marqueurs personnalisés ;
- clustering ;
- popup boutique ;
- liste de toutes les boutiques publiées ;
- filtres optionnels ;
- attribution OSM visible.

### 5.12 Notifications

- notifications locales et serveur ;
- tables Supabase pour notifications ;
- table push_subscriptions ;
- edge function payzik-push ;
- Web Push ;
- clés VAPID ;
- déclenchement via triggers ;
- notifications cross-appareils ;
- affichage même app fermée via service worker ;
- clic sur notification ouvre l'app.

### 5.13 Bilan et dashboard

- chiffre d'affaires du jour ;
- comparaison avec hier ;
- ventes ;
- clients ;
- commandes ;
- graphique hebdomadaire ;
- dernières ventes ;
- KPIs.

### 5.14 Profil commerçant

- nom de la boutique ;
- ville ;
- image ;
- état de publication ;
- responsable ;
- déconnexion ;
- paramètres.

## 6. Données et base de données

Tables principales (Supabase/PostgreSQL) :

- profiles : id, email, name, role, premium, created_at.
- products : id, merchant_id, name, price_dh, stock, category, emoji, aliases, image, created_at.
- sales : id, merchant_id, customer_id, ticket_no, lines, total_dh, method, client_name, created_at.
- kridi : id, merchant_id, customer_id, customer_name, amount_dh, label, items, created_at.
- cards : id, owner_id, code, name, phone, balance_dh, created_at.
- card transactions : topup/pay, amount, label, date.
- promotions : id, merchant_id, title, description, active, created_at.
- shops : nom, ville, adresse, latitude, longitude, image, publication.
- shop_clients : lien boutique-client, statut, date.
- shop_orders : commandes.
- notifications : notifications utilisateur.
- push_subscriptions : abonnements Web Push.

Politiques de sécurité :

- RLS activé ;
- données par utilisateur ;
- RPC publiques SECURITY DEFINER pour carte/liste ;
- aucune donnée privée (téléphone, responsable, owner) dans les RPC publics ;
- garde de publication de boutique selon localisation.

## 7. Architecture technique

Frontend :

- React 19 ;
- TypeScript ;
- Vite 8 ;
- Tailwind CSS ;
- React Leaflet / Leaflet ;
- Lucide React ;
- jsQR ;
- qrcode ;
- Capacitor (Android/iOS).

Backend / services :

- Supabase (PostgreSQL, Auth, RLS, Edge Functions) ;
- Supabase Storage possible pour images ;
- Nominatim OpenStreetMap pour géocodage ;
- Open Food Facts pour images produits ;
- Gemini API ;
- Anthropic API ;
- service worker pour PWA ;
- Web Push avec VAPID.

Hébergement :

- GitHub pour le code ;
- Vercel pour la production ;
- Supabase pour la base ;
- possibilité Cloudflare Pages / Netlify ;
- Android Studio pour APK ;
- Xcode/Mac pour iOS natif.

Variables d'environnement :

- VITE_GEMINI_API_KEY ;
- VITE_ANTHROPIC_API_KEY ;
- VITE_SUPABASE_URL ;
- VITE_SUPABASE_ANON_KEY ;
- VITE_VAPID_PUBLIC_KEY ;
- secrets Supabase pour push.

## 8. Synchronisation et hors ligne

- localStorage sert d'abord l'interface ;
- Supabase charge l'état cloud avant le rendu ;
- synchronisation des produits toutes les 5 secondes si changement ;
- service worker met en cache l'app shell ;
- les appels IA/Supabase/Open Food Facts restent sur le réseau ;
- page de repli offline.html ;
- cache versionné (v8 actuellement).

## 9. Marché et positionnement

Marché cible principal : Maroc.

Segments :

- hanouts de quartier ;
- petites épiceries ;
- pharmacies de proximité ;
- cafés ;
- pâtisseries ;
- petits restaurants avec tables.

Utilisateurs finaux :

- clients de quartier ;
- familles ;
- personnes utilisant le crédit kridi ;
- personnes préférant le cash ;
- commerçants peu digitalisés.

Positionnement :

- plus simple qu'une caisse traditionnelle ;
- moins cher qu'un POS matériel ;
- adapté au langage local ;
- fonctionne sur téléphone ;
- fonctionne hors ligne partiellement ;
- inclut le crédit client, très important au Maroc ;
- donne de la visibilité locale via la carte.

## 10. Concurrence et différenciation

Différences par rapport aux caisses classiques :

- pas de matériel dédié ;
- PWA installable ;
- voix en darija/tamazight ;
- kridi intégré ;
- carte locale des commerces ;
- cartes PAYZIK ;
- notifications cross-appareils ;
- géolocalisation business responsable ;
- coût très bas.

## 11. Modèle économique possible

Le code ne montre pas encore une facturation complète, mais il contient des hooks pour plusieurs revenus. Pistes réalistes :

### Revenus directs

- abonnement premium commerçant (ex. mise en avant, analytics, multi-utilisateurs) ;
- commission sur transactions PAYZIK card/wallet ;
- frais de recharge de cartes ;
- publicité/promotions sponsorisées par fournisseurs ou grandes marques ;
- mise en avant payante sur la carte publique ;
- abonnement analytics/bilan avancé ;
- frais de mise en service/onboarding ;
- white-label pour associations ou réseaux de commerces.

### Revenus indirects

- données agrégées anonymisées sur consommation locale ;
- partenariats avec fournisseurs ;
- partenariats avec banques/paiements ;
- commission sur commandes en ligne.

### Coût pour le commerçant

- version gratuite pour démarrer ;
- premium pour fonctionnalités avancées ;
- transaction fee faible.

## 12. Structure de coûts

Coûts techniques actuels :

- Vercel gratuit/low-cost ;
- Supabase gratuit au départ ;
- GitHub gratuit ;
- Nominatim gratuit mais limité (1 requête/seconde) ;
- Open Food Facts gratuit ;
- Gemini/Anthropic payants selon usage ;
- hébergement images selon usage ;
- notifications push via Supabase Edge Functions.

Coûts business :

- acquisition commerçants ;
- support client ;
- formation ;
- marketing local ;
- maintenance ;
- conformité légale ;
- sécurité.

## 13. Métriques à suivre

- nombre de commerçants inscrits ;
- nombre de commerçants actifs par semaine ;
- nombre de ventes ;
- volume en DH ;
- nombre de produits ;
- nombre de crédits kridi ;
- nombre de cartes PAYZIK ;
- volume de recharges ;
- taux de rétention ;
- nombre de boutiques publiées sur la carte ;
- nombre de vues catalogue ;
- nombre de notifications envoyées/ouvertes ;
- taux de conversion inscription -> première vente ;
- temps moyen pour faire une vente.

## 14. Limites et risques actuels

- dépendance aux API IA payantes ;
- service worker peut garder une ancienne version si mal invalidé ;
- sync cloud dépend du réseau ;
- pas de rôle admin visible ;
- pas de facturation intégrée visible ;
- géocodage Nominatim limité ;
- iOS natif nécessite Mac/Xcode ;
- Android nécessite Android Studio ;
- données financières sensibles : besoin RLS solide ;
- secrets frontend exposés si mal gérés ;
- pas d'audit complet de toutes les fonctionnalités ;
- pas de tests automatisés visibles ;
- dépendance à Supabase.

## 15. État actuel du projet

- production : https://payzik-l5fn.vercel.app ;
- repo : XWOIJEZAUAY/PAYZIK ;
- Supabase ref : ihiczzcajzwfhjwirjya ;
- compte marchand test : Brahim Benalla, boutique HANOUT HASSAN/HANOUT BRAHIM, Agadir ;
- produits test : Café, Eau 1.5L, Lait 1L, Pain, Riz 1kg, حليب 1/2 ;
- carte publique fonctionne ;
- notifications serveur déployées ;
- migrations appliquées ;
- build et lint passent.

## 16. Fichiers importants

- src/features/mobile/merchant.tsx : espace commerçant ;
- src/features/mobile/client.tsx : espace client ;
- src/features/mobile/PayzikMobile.tsx : shell app ;
- src/state/store.ts : état local et sync ;
- src/services/backend/payzikCatalog.ts : produits cloud ;
- src/services/ai : IA ;
- src/features/mobile/ShopMap.tsx : carte ;
- src/features/auth/AuthView.tsx : auth ;
- public/sw.js : service worker ;
- supabase/APPLY_ALL.sql : migrations ;
- docs/BRAND_KIT.md : marque.

## 17. Fonctionnalités IA et fonctionnalités avancées (obligatoires pour le modèle d'affaires)

### 17.1 IA côté commerçant (caisse)
L'assistant IA de la caisse peut :
- ajouter un produit au panier par nom et quantité ;
- retirer un produit du panier ;
- voir le stock complet ;
- détecter le stock bas ou la rupture ;
- modifier le stock exact ou par delta ;
- modifier le prix d'un produit ;
- ajouter un nouveau produit au catalogue ;
- consulter le catalogue ;
- voir le panier ;
- encaisser par espèces, carte PAYZIK ou kridi ;
- payer avec une carte PAYZIK après vérification du code/QR et du solde ;
- lister les cartes ;
- trouver une carte par code, nom ou alias ;
- voir le solde d'une carte ;
- voir les derniers mouvements ;
- recharger une carte ;
- voir les ventes du jour ;
- voir le total encaissé ;
- voir les derniers tickets ;
- voir les crédits en cours ;
- voir le crédit d'un client précis ;
- voir l'historique des achats à crédit ;
- ajouter une dette avec produits et montant ;
- modifier un client (nom, téléphone, note) ;
- enregistrer un paiement de dette (acompte) ;
- voir le total du kridi.

L'IA ne fait aucune action sans confirmation et ne simule jamais un paiement.

### 17.2 Offres et promotions
Le commerçant peut :
- créer une offre avec titre, réduction et description ;
- publier l'offre pour les clients ;
- désactiver une offre ;
- voir les offres actives.

Côté client :
- les offres des boutiques partenaires apparaissent sur l'accueil ;
- les promotions sont visibles dans la découverte des commerces ;
- les clients peuvent voir les réductions avant d'acheter.

### 17.3 Commande depuis la maison
Le client peut commander sans attendre sur place :
1. choisir une boutique ;
2. ouvrir le catalogue ;
3. payer avec sa carte PAYZIK ;
4. le paiement est débité réellement ;
5. une commande de préparation est envoyée à la boutique ;
6. la boutique prépare la commande ;
7. le client se déplace seulement quand la commande est prête.

Avantages :
- pas d'attente en caisse ;
- paiement avant déplacement ;
- commande préparée à l'avance ;
- gain de temps ;
- notification si la boutique ne reçoit pas la commande ;
- statut côté commerçant : nouvelle, en préparation, servie.

### 17.4 IA côté client
L'assistant IA client est en lecture seule et ne fait aucune action financière :
- rechercher des produits dans le catalogue public ;
- lister les boutiques disponibles ;
- donner le solde de la carte ;
- résumer les dépenses (mois, total, nombre d'opérations) ;
- expliquer comment payer, recharger ou voir l'historique ;
- comprendre la voix et le texte en français, darija et tamazight ;
- transcription en temps réel ;
- ne peut pas payer, recharger ou encaisser à la place du client.

## 18. Résumé simple

PAYZIK est une caisse intelligente pour les petits commerces marocains. Elle permet de vendre, gérer le stock, suivre le crédit client, utiliser des cartes rechargeables, recevoir des commandes, faire des promotions, être visible sur une carte locale et recevoir des notifications. Elle fonctionne sur téléphone, peut être installée comme app, et utilise Supabase pour la synchronisation. Le modèle économique peut combiner abonnement premium, commissions sur paiements, publicité locale et services avancés. Le projet est déjà en production partielle, avec une base technique solide mais encore des améliorations à faire sur l'audit UX, la sécurité et les revenus.