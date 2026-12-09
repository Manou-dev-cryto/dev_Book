# DevBook

DevBook est une application Next.js App Router pour organiser cahiers, feuilles et ressources de développement. Neon PostgreSQL stocke les données, Drizzle ORM gère le schéma et Auth.js fournit des sessions persistées en base. La connexion et la création de compte passent par Google OAuth et Auth.js.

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

1. Créer un projet Neon et copier la chaîne pooled dans `DATABASE_URL` et la chaîne directe dans `DATABASE_URL_UNPOOLED`.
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
Drizzle privilégie `DATABASE_URL_UNPOOLED` pour les migrations; ne lance aucune migration avant d’avoir confirmé la branche Neon cible.

## Auth.js et Google OAuth

Variables serveur requises :

```dotenv
AUTH_SECRET=
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
AUTH_URL=http://localhost:3000
AUTH_TRUST_HOST=
DATABASE_URL=
DATABASE_URL_UNPOOLED=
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

Le bouton « Continuer avec Google » utilise Auth.js, redirige vers `/dashboard` après succès et ne permet que des retours sur l’origine de l’application. La première connexion crée un compte; les sessions OAuth sont stockées dans `sessions`, et les utilisateurs et comptes Google dans `users` et `accounts`. Auth.js ne lie pas automatiquement un compte existant à un compte Google sur la seule base de l’adresse e-mail.

Les pages `/dashboard`, `/notebooks`, `/notebooks/[id]` et `/favorites` vérifient la session côté serveur. Les services tirent toujours l’identifiant propriétaire de cette session et contrôlent l’appartenance avant modification/suppression.

## Modèle de données

- Auth.js : `users`, `accounts`, `sessions`, `verification_tokens`.
- DevBook : `notebooks`, `pages`, `resources`, `favorites`.
- Les suppressions de l’utilisateur, du cahier, de la feuille ou de la ressource suppriment leurs données descendantes en cascade.
- Les feuilles ont un numéro unique par cahier.
- Les ressources ont une position unique comprise entre 1 et 6 par feuille. Les contraintes PostgreSQL empêchent une septième ressource et les collisions concurrentes.
- Les favoris sont uniques par couple utilisateur/ressource.

Les migrations Drizzle se trouvent dans `src/db/migrations/`.

## Données historiques

Aucune donnée historique n’a été importée et aucune base distante n’a été modifiée. Les exports et correspondances d’identifiants historiques doivent être obtenus et validés avant toute migration vers une branche Neon de développement. Les comptes Google existants doivent être rapprochés à partir d’identifiants vérifiés; ne pas relier des comptes automatiquement sur la seule base d’une adresse e-mail. Voir `docs/FIREBASE_REMOVAL_REPORT.md`.

## Vérifications et déploiement

```bash
bun run lint
bun test
bun run build
bun run db:check
bun run db:verify
```

Pour déployer, configurer `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` et `AUTH_URL` dans les secrets de la plateforme, enregistrer l’URI OAuth de production dans Google Cloud, puis appliquer les migrations Drizzle après sauvegarde et revue. La connexion Neon est serveur uniquement; aucun identifiant OAuth secret n’est exposé au navigateur.
