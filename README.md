# DevBook

DevBook centralise les cahiers, feuilles et ressources de développement. Le client React/Vite appelle une API REST Express. Supabase Auth fournit les sessions et Supabase PostgreSQL stocke les données privées sous RLS.

## Stack et installation

- React, TypeScript, Vite et Express.
- Supabase Auth, PostgreSQL, `@supabase/supabase-js`.
- Zod pour valider chaque entrée API.

Prérequis : Node.js 22+, Bun et un projet Supabase. Installer les dépendances et configurer l’environnement :

```bash
bun install --frozen-lockfile
cp .env.example .env
# Remplacer les valeurs Supabase dans .env
bun run dev
```

Le serveur local écoute sur `http://localhost:3000`.

## Configuration Supabase

1. Créer un projet Supabase et renseigner `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans `.env`. Les deux clés anon/publishable sont publiques; **ne jamais mettre une service-role key dans le client ou dans `.env`**.
2. Dans Supabase **Authentication → Providers**, activer Google et configurer les identifiants OAuth Google. Ajouter `http://localhost:3000` ainsi que l’URL de production à la liste des redirections autorisées.
3. Installer la Supabase CLI et Docker pour lancer l’environnement local, puis appliquer les migrations :

   ```bash
   supabase start
   supabase status
   supabase db reset
   supabase test db
   ```

   `supabase db reset` applique `supabase/migrations/` et `supabase test db` exécute les tests pgTAP sous `supabase/tests/`.
4. Pour une base Supabase hébergée, lier le projet avec `supabase link` puis appliquer les migrations avec `supabase db push`.

L’inscription Google crée le profil automatiquement via un trigger sur `auth.users`. L’inscription et la connexion e-mail/mot de passe sont également exposées par `signUpWithEmail` et `signInWithEmail` (et par `signUp`/`loginWithEmail` dans `AuthContext`). Les sessions persistées et renouvelées sont gérées par Supabase Auth. Le middleware Express vérifie chaque jeton d’accès avant d’appeler les services.

## Modèle de données et sécurité

La migration initiale crée :

- `profiles(id)` lié à `auth.users(id)`.
- `notebooks(user_id)` appartenant à un profil.
- `pages(notebook_id, page_number)` avec numérotation unique et positive par cahier.
- `resources(page_id, position)` avec position unique par feuille et contrainte `1..6`.
- `favorites(user_id, resource_id)` avec unicité par utilisateur et ressource.

Les clés étrangères suppriment en cascade les descendants d’un profil, cahier, feuille ou ressource. RLS est activée sur chaque table. Les politiques limitent l’accès au propriétaire authentifié et les créations/suppressions de feuilles passent par des fonctions SQL transactionnelles qui vérifient `auth.uid()`, verrouillent le cahier et conservent au moins une feuille. Les contraintes PostgreSQL, et non le seul contrôle applicatif, empêchent les emplacements dupliqués ou une septième ressource même avec des requêtes simultanées.

Les services ne reçoivent jamais un propriétaire du navigateur : l’ID utilisateur vient du jeton validé par le middleware. La clé anon est utilisée avec le jeton de l’utilisateur afin que PostgreSQL applique RLS; aucune clé service-role n’est utilisée.

## Services backend

Les fonctions métier sont dans `src/services/`; elles reçoivent un client Supabase lié au jeton authentifié. `userId`, lorsqu’il est nécessaire pour filtrer ou écrire, provient exclusivement de `req.user.id`.

| Fonction | Paramètres | Résultat |
| --- | --- | --- |
| `createNotebook(client, input)` | `NotebookInput` validé par Zod | Cahier créé avec sa première feuille |
| `getNotebooks(client, userId)` | ID utilisateur authentifié | `NotebookSummary[]` |
| `getNotebookById(client, userId, notebookId)` | IDs UUID | Cahier avec feuilles, ressources et favoris |
| `updateNotebook(client, userId, notebookId, input)` | ID + champs validés | Cahier modifié |
| `deleteNotebook(client, userId, notebookId)` | ID cahier | ID supprimé |
| `createPage(client, notebookId)` | ID cahier | Feuille suivante, créée transactionnellement |
| `getPagesByNotebook(client, notebookId, userId)` | IDs cahier/utilisateur authentifié | Feuilles et ressources dans l’ordre |
| `getPageById(client, userId, pageId)` | IDs utilisateur/feuille | Feuille, ressources et état favori |
| `deletePage(client, pageId)` | ID feuille | `deleted`, `last_page` ou `not_found` |
| `createResource(client, pageId, input)` | ID feuille + données Zod | Ressource créée |
| `getResourcesByPage(client, pageId, userId)` | IDs feuille/utilisateur | Ressources et état favori |
| `updateResource(client, userId, resourceId, input)` | IDs + données Zod | Ressource modifiée |
| `deleteResource(client, resourceId)` | ID ressource | ID supprimé |
| `addFavorite(client, userId, resourceId)` | IDs authentifiés | Favori ajouté de manière idempotente |
| `removeFavorite(client, userId, resourceId)` | IDs authentifiés | Favori supprimé |
| `getFavorites(client, userId)` | ID utilisateur authentifié | Favoris avec leur origine |

Les identifiants exposés par l’API sont des chaînes UUID. Les réponses JSON conservent le camelCase déjà consommé par l’interface (par exemple `pageId`, `imageUrl`); les colonnes PostgreSQL restent en snake_case. Les erreurs de validation renvoient `400`, de session `401`, d’objet absent/non accessible `404` et de conflit d’emplacement `409`.

### Routes REST

- `GET/POST /api/notebooks`, `GET/PATCH/DELETE /api/notebooks/:id`
- `GET/POST /api/notebooks/:id/pages`, `GET/DELETE /api/pages/:pageId`
- `GET/POST /api/pages/:pageId/resources`, `PATCH/DELETE /api/resources/:id`
- `POST /api/favorites`, `DELETE /api/favorites/:resourceId`, `GET /api/favorites`
- `POST /api/resources/:id/favorite` (compatibilité UI : bascule du favori)
- `GET /api/search?q=...&category=...`, `POST /api/metadata`

Toutes les routes API exigent `Authorization: Bearer <access_token>`. Les types partagés sont dans `src/types/devbook.ts` et `src/types/database.ts`.

## Aperçus de liens

`src/server/ssrf.ts` récupère les métadonnées Open Graph/Twitter, le titre HTML et le favicon. La récupération est limitée à HTTP(S), résout et épingle chaque adresse IP publique avant la connexion, revalide chaque redirection, applique un délai d’attente et limite le HTML à 1 Mio. Si l’aperçu échoue, l’API renvoie un résultat manuel de secours; l’utilisateur peut toujours saisir les champs lui-même.

## Vérifications

```bash
bun run lint
bun test
bun run build
supabase test db
```

Les tests Supabase nécessitent la CLI et Docker. Les migrations remplacent le backend Firebase/Cloud SQL pour les nouvelles installations; elles **ne migrent pas** les comptes ni les données déjà présentes dans l’ancien Firebase/Cloud SQL.
