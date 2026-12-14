# AI Use-Case Tracker

Vite, React, JavaScript, plain CSS and supabase-js. Browser code lives in `src/`, Netlify redirects in `public/`, and Supabase config, sample data and migrations in `supabase/`. The database tables are departments, profiles and use_cases.

Run `npm ci` and `npm run dev` locally. Run `npm run build` before merging. For local Supabase use `npx supabase start` from the repository root and copy the URL and publishable key to `.env.local` using `.env.example`.

Keep main deployable. Work on a feature branch, verify it and open a GitHub PR. Keep scope to the Brainster project spec. Use fictional data. Enforce ownership, role and field permissions in Postgres. Never expose privileged keys. Count weekly savings only from In use records. When changing dashboard metrics, follow the new-dashboard-card project skill.
