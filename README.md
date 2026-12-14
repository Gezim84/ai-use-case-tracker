# AI Use-Case Tracker

Brainster homework for tracking how employees use AI at work. Employees manage their own entries. Managers can also review all entries and see weekly savings.

## Run locally

1. Install Node.js 22 or newer and Docker.
2. Run `npm ci`, then `npx supabase start`.
3. Copy `.env.example` to `.env.local`. Use the local Supabase API URL and publishable key printed by the CLI. Set the demo email to `manager@tracker.example` and demo password to `TrackerDemo2026!`.
4. Run `npm run dev`. Run `npm run build` to create the deployable frontend.

The local seed supplies a demo manager, two sample employees and ten fictional use cases across three departments. The starting dashboard has **15 hours per week** and status counts of **2 Idea, 2 Testing, 5 In use and 1 Rejected**.

## Publish on Netlify

1. Push the project to the GitHub repository. Apply the migration from `supabase/migrations/` to the hosted Supabase project. In Supabase Auth, enable email/password sign-up and turn off email confirmation.
2. Create three fictional users through the app's sign-up form so their profiles are created automatically. Use `manager@tracker.example`, `sam@tracker.example` and `nia@tracker.example`. If the hosted Auth provider requires different addresses, use the same replacements in the sample SQL and demo variables.
3. In the Supabase dashboard, set the manager profile's `role` to `manager`. Run `supabase/sample-use-cases.sql` in the SQL editor. Reserve the demo project for fictional data because the demo manager login is public.
4. Connect Netlify to the GitHub repository and deploy from `main`. Set all five values from `.env.example` in Netlify. Supply a publishable or anon key, never a privileged key. Set the GitHub repository URL for the footer and use the same demo manager credentials created in step 2.
5. In Supabase Auth, set Site URL to the live Netlify URL. Verify a fresh sign-up, employee create/edit/delete, manager review and comment, dashboard totals, and a direct page refresh before submitting the live HTTPS link.

## Database permissions

RLS limits rows by employee ownership or manager role. Column grants allow owners to change only their entry fields. The review database function checks the manager role before updating status and comment. Sign-up always creates an employee profile, even when extra role metadata is supplied. Only department names and IDs are available before sign-in so the sign-up form can populate its department dropdown.

## Workflow

The assignment calls for Claude Code and feature branches merged through GitHub pull requests. This implementation was created in Codex. The repository includes a CLAUDE.md and a custom dashboard skill. GitHub PRs and hosted deployment must be verified separately.
