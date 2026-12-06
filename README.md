# GreedyWorldArchive

A website for our tabletop (D&D-style) campaigns: the GM uploads regional maps,
battlemaps, lore and handouts and decides what players can see; players join
with an invite code and create and play their own characters.

Built with **Next.js 16** (App Router, TypeScript, Tailwind) and **Supabase**
(logins, Postgres database, file storage). Deploys to **Vercel**.

## What works in this first version

- Sign up, log in, log out (email and password, with email confirmation).
- Campaigns: create one (you become its GM) or join one with an invite code.
- Uploads straight to Supabase Storage: PNG/JPG/WebP/GIF maps, `.txt`/`.md`
  lore, PDFs, up to 50 MB each. Files are private; the site shows them through
  one-hour signed links.
- GM-only by default: the GM toggles "Show to players" per map, file and lore entry.
- Lore entries written directly in the site.
- Character sheets: name, ancestry, class, level, HP, AC, the six ability
  scores and free-form notes. Players edit their own; the GM can edit all.

- **The table** (live session, `/campaigns/<id>/session`): the GM picks a map,
  battlemap, handout or lore page and it appears on every player's screen at
  once. Drag and scroll to pan and zoom; players follow the GM's view until
  they look around themselves. Grid overlay per map, tokens (players move
  their own character, the GM moves everything), pings, a measuring tape
  (5e diagonals), chat with GM whispers, and dice rolled in the database
  (`1d20+5`, `2d6+1d4`, `2d20kh1` for advantage). The party strip shows who
  is online and their HP.

- **Bestiary** (`/campaigns/<id>/bestiary`): the GM's enemies and NPCs, each
  with a 5e-style stat block and its token (picture or initials, colour, size
  on the grid). Create sheets by hand, or convert a PDF or pasted stat block
  (2014 and 2024 layouts, several creatures per PDF, two-column pages). The
  source PDF stays with the sheet. Sheets are GM only until shared.

- **GM side, player side and observers**: GMs get a "GM side" switch in the
  header (`/gm`): their campaigns, the player invite code, the observer code,
  members and their roles, session notes and the campaign details. The player
  side (`/campaigns`) is what friends see. An **observer** (for the GM's
  tablet) joins with the observer code and can read everything the GM can,
  sees the table as players do, and cannot change anything.
- **Session notes** (`/campaigns/<id>/notes`): the GM's notes per session.
  Observers can read them; players never see them.

Who can see and change what is enforced in the database with Row Level
Security (see `supabase/migrations/0001_init.sql`), not only in the UI.

## Set up Supabase (once)

1. Create a free project at <https://supabase.com/dashboard>.
2. Open **SQL Editor**, paste the contents of
   `supabase/migrations/0001_init.sql` and run it. This creates the tables,
   security rules and the private `campaign-files` storage bucket. Then run
   the other files in `supabase/migrations/` in number order (0002, 0005,
   0006, 0007, 0008).
3. In **Authentication > URL Configuration**, set **Site URL** to your site
   (e.g. `http://localhost:3000` while developing, your Vercel URL later) and
   add `http://localhost:3000/auth/confirm` and
   `https://<your-vercel-domain>/auth/confirm` to **Redirect URLs**.
4. In **Project Settings > API Keys**, copy the project URL and the
   **publishable** key.
5. Supabase's built-in mailer only sends to your own project team and only a
   few emails an hour. Until you set up your own SMTP (Authentication > Emails),
   turn off **Authentication > Sign In / Providers > Email > Confirm email** so
   friends can sign up straight away.

## Run locally

```bash
cp .env.example .env.local   # then paste your URL and publishable key
npm install
npm run dev                  # http://localhost:3000
```

## Deploy to Vercel

1. Import this GitHub repository at <https://vercel.com/new>.
2. Add the two environment variables from `.env.example`.
3. Deploy, then add the Vercel URL to Supabase's Site URL and Redirect URLs.

Every push to `main` updates the live site. Every other branch and pull
request gets its own **preview URL** (shown on the pull request), so a new
feature can be tried before it is merged. Previews use the same Supabase
project, so run a branch's new migrations there before trying it.

## Modules

Each feature of a campaign is a module, kept in its own folder:

```
src/modules/
  index.ts          the list of modules (order = order on the campaign page)
  types.ts          what a module provides (CampaignModule)
  library/          uploads, maps, handouts, file pages      0001, 0002
  lore/             lore entries                             0001
  characters/       character sheets                         0001, 0005
  table/            the live session                         0006
  bestiary/         creatures and stat blocks                0007
```

A module folder holds its pages (`pages/`), server actions, components,
helpers and a `module.ts` that says:

- `name`, `blurb`: what it is;
- `path`: its own page under `/campaigns/<id>/`, shown as a button in the
  campaign header;
- `Panel`: an optional section on the campaign home page that loads its own data;
- `migrations`: which files in `supabase/migrations/` it needs.

The files under `src/app/campaigns/[id]/<path>/` are one-line routes that
point at the module's pages, because Next.js needs its routes in `src/app/`.

**Add a module:** create `src/modules/<name>/` with a `module.ts`, add a route
file per page, add its SQL as the next numbered migration, and list it in
`src/modules/index.ts`. **Switch one off:** remove it from that list.

Shared code stays outside the modules: `src/lib/` (Supabase clients,
`requireUser`, `loadCampaign`, the database types) and `src/components/`.
A module may import another module's helpers (the table uses the library's
file previews, for example), but never its pages.

## Project layout

```
src/app/                         routes: login, campaigns, campaign home
  campaigns/[id]/page.tsx        campaign home: header + each module's panel
  campaigns/[id]/<module>/       one-line routes into src/modules/
src/modules/                     the features (see Modules)
src/components/                  shared UI (user menu, visibility badge)
src/lib/                         Supabase clients, auth, campaign loader, types
src/proxy.ts                     refreshes the login session on each request
supabase/migrations/             database schema and security rules
```

## Ideas for next steps

- Fog of war and a GM-only token layer for the table.
- Place bestiary creatures on the table's battlemaps (tokens already have a
  `creature_id` column for it).
- Battlemap grid with tokens players can move.
- Character portraits, inventory and spell lists.
- Markdown rendering for lore, dice roller, session notes.
