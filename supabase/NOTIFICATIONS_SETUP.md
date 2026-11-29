# PAYZIK — notifications multi-appareils

Une action faite sur un appareil crée une ligne dans `public.notifications`.
Tous les appareils du même compte la reçoivent via Realtime. Si l'app est fermée,
le trigger `payzik_dispatch_push` appelle l'Edge Function `payzik-push`, qui envoie
un Web Push à chaque appareil abonné.

## Activation unique (côté serveur)

1. Appliquer `supabase/APPLY_ALL.sql` dans le SQL Editor du projet Supabase.

2. Générer les clés VAPID :

   ```bash
   node scripts/generate-vapid.mjs
   ```

3. Mettre `VITE_VAPID_PUBLIC_KEY` dans l'environnement du frontend (`.env.local`
   et Vercel). **Ne jamais mettre la clé privée ici.**

4. Déployer la fonction et poser les secrets serveur :

   ```bash
   supabase functions deploy payzik-push
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:contact@payzik.ma
   ```

   `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont déjà disponibles dans
   l'environnement Edge Function.

5. Dans le SQL Editor, enregistrer l'URL de la fonction et la clé de service dans
   le coffre-fort (remplacer les valeurs entre crochets) :

   ```sql
   select vault.create_secret('https://<ref>.supabase.co/functions/v1/payzik-push', 'payzik_push_url');
   select vault.create_secret('<service_role_key>', 'payzik_push_key');
   ```

   Ces valeurs restent côté serveur et ne sont jamais envoyées au navigateur.

6. Rebuild + redeploy du frontend, puis ouvrir la feuille « Notifications » une
   fois sur chaque appareil pour accepter l'autorisation d'alerte.

## Vérification

- Faire une action sur l'appareil A (paiement, recharge, commande, évaluation).
- L'appareil B doit afficher le toast vert et le badge sans rechargement.
- Appareil B fermé : une notification système PAYZIK doit apparaître.
