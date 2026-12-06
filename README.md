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

Who can see and change what is enforced in the database with Row Level
Security (see `supabase/migrations/0001_init.sql`), not only in the UI.

## Set up Supabase (once)

1. Create a free project at <https://supabase.com/dashboard>.
2. Open **SQL Editor**, paste the contents of
   `supabase/migrations/0001_init.sql` and run it. This creates the tables,
   security rules and the private `campaign-files` storage bucket. Then run
   the other files in `supabase/migrations/` in number order (0002, 0005,
   0006, 0007).
3. In **Authentication > URL Configuration**, set **Site URL** to your site
   (e.g. `http://localhost:3000` while developing, your Vercel URL later) and
   add `http://localhost:3000/auth/confirm` and
   `https://<your-vercel-domain>/auth/confirm` to **Redirect URLs**.
4. In **Project Settings > API Keys**, copy the project URL and the
   **publishable** key.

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

## Project layout

```
src/app/                         pages and server actions
  login/                         log in and sign up
  auth/confirm/                  email confirmation link target
  campaigns/                     your campaigns, create / join
  campaigns/[id]/                maps, lore, files, characters
  campaigns/[id]/characters/[characterId]/   character sheet
src/components/upload-form.tsx   browser-to-Storage upload
src/lib/supabase/                Supabase clients (server, browser, proxy)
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
