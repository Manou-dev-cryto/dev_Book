# DevBook

DevBook est une application Next.js App Router pour organiser cahiers, feuilles et ressources de développement. Neon PostgreSQL stocke les données, Drizzle ORM gère le schéma et Auth.js fournit des sessions persistées en base. La connexion Google et l’inscription/connexion par e-mail utilisent des cookies HTTP-only.

## Prérequis et lancement

- Node.js 20.9+ et Bun.
- Un projet Neon PostgreSQL.
- Un client OAuth Google pour activer la connexion Google.

```bash
bun install --frozen-lockfile
cp .env.example .env
# Renseigner les variables sans les publier ni les versionner.
bun run dev
```

Le serveur de développement Next.js écoute sur `http://localhost:3000`.

## Neon et migrations

1. Créer un projet Neon et copier sa chaîne de connexion PostgreSQL (de préférence la connexion pooled) dans `DATABASE_URL`.
2. Générer une migration après une modification de `src/db/schema.ts` :

   ```bash
   bun run db:generate
   ```

3. Vérifier les fichiers de migration et le schéma avant toute application.
4. Appliquer les migrations sur la base de développement :

   ```bash
   bun run db:migrate
   bun run db:check
   bun run db:verify
   ```

`bun run db:check` vérifie la cohérence des migrations; `bun run db:verify` vérifie tables et index présents dans Neon. `bun run db:push` synchronise directement le schéma et convient uniquement à une base de développement jetable. Ne l’exécute pas contre une base de production. Avant tout déploiement, sauvegarder la base cible, examiner le SQL généré et appliquer les migrations avec une validation explicite.

`DATABASE_URL` est utilisée exclusivement dans le code serveur (`src/db/`) et ne doit jamais être préfixée par `NEXT_PUBLIC_`.

## Auth.js et Google OAuth

Variables serveur requises :

```dotenv
AUTH_SECRET=
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
AUTH_URL=http://localhost:3000
DATABASE_URL=
```

Générer un secret aléatoire avec `openssl rand -base64 32`. En production, définir `AUTH_URL` sur l’origine HTTPS réelle. Enregistrer chaque secret dans le gestionnaire de secrets de l’environnement d’hébergement, jamais dans Git ou une variable `NEXT_PUBLIC_*`.

### Créer les identifiants Google

1. Ouvrir Google Cloud Console et créer ou sélectionner un projet.
2. Configurer l’écran de consentement OAuth (branding/écran de consentement) : nom de l’application, e-mail d’assistance et coordonnées de contact.
3. Choisir le type d’audience adapté. En mode test, ajouter les comptes Google autorisés comme utilisateurs de test.
4. Renseigner le domaine de production dans les domaines autorisés lorsque Google le demande. Pour un domaine de production, publier les pages d’accueil et de confidentialité requises.
5. Dans **API et services → Identifiants**, créer un **ID client OAuth** de type **Application Web**.
6. Ajouter les URI de redirection autorisées :
   - Développement : `http://localhost:3000/api/auth/callback/google`
   - Production : `https://<domaine-réel-de-DevBook>/api/auth/callback/google`
7. Copier le Client ID dans `AUTH_GOOGLE_ID` et le Client Secret dans `AUTH_GOOGLE_SECRET`. Ne pas les mettre dans le navigateur.

Le bouton « Continuer avec Google » utilise Auth.js, redirige vers `/dashboard` après succès et ne permet que des retours sur l’origine de l’application. Les sessions OAuth sont stockées dans la table `sessions`; les utilisateurs et comptes Google sont conservés dans `users` et `accounts`. Auth.js ne lie pas automatiquement un compte Google à un compte e-mail/mot de passe existant sur la seule base de l’adresse e-mail.

Les pages `/dashboard`, `/notebooks`, `/notebooks/[id]` et `/favorites` vérifient la session côté serveur. Les services tirent toujours l’identifiant propriétaire de cette session et contrôlent l’appartenance avant modification/suppression.

L’inscription e-mail existante est conservée. Les mots de passe sont hachés avec scrypt et jamais stockés en clair; les sessions utilisent les mêmes cookies HTTP-only/SameSite que l’application et sont persistées en base.
Les tentatives d’inscription/connexion par adresse sont limitées en base à huit par fenêtre de quinze minutes.

## Modèle de données

- Auth.js : `users`, `accounts`, `sessions`, `verification_tokens`.
- DevBook : `notebooks`, `pages`, `resources`, `favorites`.
- Les suppressions de l’utilisateur, du cahier, de la feuille ou de la ressource suppriment leurs données descendantes en cascade.
- Les feuilles ont un numéro unique par cahier.
- Les ressources ont une position unique comprise entre 1 et 6 par feuille. Les contraintes PostgreSQL empêchent une septième ressource et les collisions concurrentes.
- Les favoris sont uniques par couple utilisateur/ressource.

Les migrations Drizzle se trouvent dans `src/db/migrations/`.

## Données d’une ancienne base

La migration du code n’a pas été exécutée sur une base distante. Le script `scripts/migrate-supabase-data.ts` importe les tables DevBook et les profils/identités Google depuis le schéma Supabase de ce dépôt; il préserve les UUID utilisateurs et ressources, refuse toute cible Neon déjà peuplée, et démarre en simulation sans écrire.

1. Faire une sauvegarde vérifiée de Supabase et arrêter temporairement les écritures avant l’export.
2. Créer une base Neon de test et appliquer les migrations Drizzle.
3. Fournir les URL de connexion uniquement pour la commande, sans les sauvegarder dans Git ou le frontend, puis lancer la simulation :

   ```bash
   SOURCE_DATABASE_URL='<URL PostgreSQL source Supabase>' \
   DATABASE_URL='<URL PostgreSQL cible Neon de test>' \
   bun run db:import-supabase
   ```

4. Vérifier les comptes et les nombres de lignes source annoncés, puis seulement si la cible de test est correcte relancer avec `--apply` et le marqueur d’accord :

   ```bash
   SOURCE_DATABASE_URL='<URL PostgreSQL source Supabase>' \
   DATABASE_URL='<URL PostgreSQL cible Neon de test>' \
   CONFIRM_DATA_IMPORT=devbook-supabase-to-neon \
   bun run db:import-supabase --apply
   ```

Le script lit la source dans une transaction cohérente en lecture seule et copie les enregistrements dans une transaction Neon unique. Les mots de passe Supabase bcrypt sont temporairement acceptés et convertis en scrypt après une connexion réussie. Les sessions ne sont pas importées. Ce script ne couvre pas une exportation Firebase/Cloud SQL antérieure au Supabase; ces sources exigent un export et une correspondance distincts. Aucune base distante n’a été modifiée pendant cette tâche.

Les sessions Firebase/Supabase ne sont pas transférables. Les identités Google présentes dans `auth.identities` sont reprises avec leur sujet fournisseur (`sub`); les comptes OAuth doivent être confirmés après import. Ne pas relier automatiquement d’autres comptes sur la seule base d’un e-mail. Conserver une copie des anciennes sources et l’export jusqu’à validation de l’import.

## Vérifications et déploiement

```bash
bun run lint
bun test
bun run build
bun run db:check
bun run db:verify
```

Pour déployer, configurer `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` et `AUTH_URL` dans les secrets de la plateforme, enregistrer l’URI OAuth de production dans Google Cloud, puis appliquer les migrations Drizzle après sauvegarde et revue. La connexion Neon est serveur uniquement; aucun identifiant OAuth secret n’est exposé au navigateur.
