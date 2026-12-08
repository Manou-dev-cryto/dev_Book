# DevBook

**« Tous tes projets. Tous tes liens. Un seul endroit. »**

DevBook est un cahier numérique conçu pour les développeurs afin de centraliser, organiser et retrouver facilement leurs projets, documentations, applications et outils dans une interface inspirée de la papeterie traditionnelle.

---

## Technologies utilisées

- **Application** : Next.js App Router, React 19, TypeScript, Tailwind CSS v4, Motion, Lucide React
- **Backend** : Route Handlers Next.js, validation Zod, parsing HTML `cheerio` (aperçus avec protection anti-SSRF)
- **Base de données** : Neon PostgreSQL avec Drizzle ORM et `@neondatabase/serverless`
- **Authentification** : Auth.js v5 avec sessions en base et Google OAuth (nécessite `AUTH_GOOGLE_ID` et `AUTH_GOOGLE_SECRET`)

La migration est en cours : les nouvelles routes Next.js et le schéma Neon sont ajoutés, mais les anciens fichiers et dépendances Firebase/Express/Vite restent présents jusqu'à validation de la migration des données et confirmation avant leur suppression.

---

## Fonctionnalités disponibles

- **Authentification & Isolation** : Session Auth.js côté serveur ; chaque utilisateur n'accède qu'à ses propres cahiers, feuilles, ressources et favoris.
- **Gestion des cahiers** : Création, consultation, renommage, description, suppression (avec confirmation) et comptage des feuilles et ressources.
- **Feuilles & 6 emplacements** : Navigation précédent/suivant et accès direct par numéro de feuille ; ajout/suppression de feuilles ; contrainte stricte d'un maximum de **6 emplacements uniques** (positions 1 à 6) par feuille, vérifiée en base (`CHECK` + index unique) et côté serveur.
- **Ressources & Aperçus sécurisés** : Ajout, modification, suppression, ouverture dans un nouvel onglet, récupération automatique Open Graph / titre / description / favicon côté serveur avec protection anti-SSRF (blocage localhost, IP privées, redirections internes), et saisie manuelle toujours disponible.
- **Favoris & Recherche** : Épinglage de ressources en favoris et recherche instantanée par titre, catégorie, URL ou description.
- **Responsive Android & Desktop** : Interface cahier avec reliure cuir et papier ivoire sur ordinateur, ergonomie mobile-first avec cibles tactiles ≥ 44 px et barre de navigation basse sur smartphone.

---

## Structure du projet

```text
devbook/
├── public/
│   ├── icons/devbook-icon.svg
│   └── manifest.json
├── src/
│   ├── app/
│   │   ├── api/                 # Route Handlers Next.js
│   │   ├── dashboard/
│   │   ├── login/
│   │   └── notebooks/
│   ├── assets/images/
│   ├── components/
│   │   ├── auth/LoginScreen.tsx
│   │   ├── layout/TopNav.tsx
│   │   ├── notebook/
│   │   ├── pages/NotebookWorkspace.tsx
│   │   ├── resources/
│   │   └── ui/ConfirmDialog.tsx
│   ├── context/AuthContext.tsx
│   ├── db/
│   │   ├── migrations/
│   │   ├── neon-schema.ts
│   │   └── neon.ts
│   ├── lib/
│   │   └── auth/
│   ├── services/
│   │   ├── api.ts
│   │   ├── favorite.service.ts
│   │   ├── notebook.service.ts
│   │   ├── page.service.ts
│   │   └── resource.service.ts
│   ├── types/devbook.ts
│   ├── App.tsx
│   ├── index.css
│   └── auth.ts
├── server.ts
├── drizzle.neon.config.ts
├── package.json
└── README.md
```

---

## Variables d'environnement

Copier `.env.example` vers `.env.local` et renseigner les valeurs dans l'environnement local ou d'hébergement :
- `DATABASE_URL` : URL Neon poolée pour les requêtes applicatives.
- `DATABASE_URL_UNPOOLED` : URL Neon directe utilisée par Drizzle Kit pour les migrations.
- `AUTH_SECRET` : secret de session Auth.js.
- `AUTH_GOOGLE_ID` et `AUTH_GOOGLE_SECRET` : identifiants OAuth Google. Tant qu'ils ne sont pas définis, la connexion Google reste désactivée.

Ne jamais publier ces secrets. La configuration SQL Cloud et Firebase appartient encore à l'ancien backend; aucune donnée de production n'est importée automatiquement par cette étape.

---

## Commandes de lancement

```bash
# Installer les dépendances
bun install

# Démarrer Next.js en développement
bun run dev

# Vérifier le typage TypeScript
bun run lint

# Vérifier la configuration et les migrations Drizzle
bun run db:check
bun run db:generate
bun run db:migrate

# Compiler pour la production
bun run build

# Lancer le serveur de production
bun run start
```

Appliquer les migrations uniquement sur une branche Neon de développement avant toute opération sur la production. Une sauvegarde de la base Cloud SQL et un export des utilisateurs Firebase sont requis avant toute migration de données ou suppression de l'ancien backend.
