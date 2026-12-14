import json
import os
from pathlib import Path
import sys
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

PROJECT = "tnxvcbuqjrwxcueacxiu"
SUPABASE = "https://api.supabase.com/v1"
NETLIFY = "https://api.netlify.com/api/v1"
REPO = "Gezim84/ai-use-case-tracker"
TRACKER = Path("supabase")
MANAGER = "manager@tracker.example"
DEMO_PASSWORD = "TrackerDemo2026!"


def api(root, path, token, method="GET", payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = Request(root + path, data=data, method=method, headers={
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json",
    })
    try:
        with urlopen(req, timeout=60) as result:
            body = result.read()
            return json.loads(body) if body else None
    except HTTPError as error:
        # Management API errors can include request values. Report only the status.
        raise RuntimeError(f"{method} {path.split('?')[0]} returned HTTP {error.code}") from None


def sql(token, query):
    return api(SUPABASE, f"/projects/{PROJECT}/database/query", token, "POST", {"query": query})


def known_tables(token):
    return sql(token, """
        select c.relname, c.relrowsecurity
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and c.relname in ('departments', 'profiles', 'use_cases')
        order by c.relname
    """)


def prepare_supabase(token):
    try:
        project = api(SUPABASE, f"/projects/{PROJECT}", token)
        print("Supabase project metadata is accessible:", project.get("ref") == PROJECT or project.get("id") == PROJECT)
    except RuntimeError as error:
        print(error)
    try:
        config = api(SUPABASE, f"/projects/{PROJECT}/config/auth", token)
        print("Supabase Auth configuration is accessible:", isinstance(config, dict))
    except RuntimeError as error:
        print(error)
    tables = known_tables(token)
    if not tables:
        migration = TRACKER / "migrations/20261214000100_tracker.sql"
        sql(token, migration.read_text())
        print("Applied the tracker migration.")
        tables = known_tables(token)
    if len(tables) != 3 or not all(row["relrowsecurity"] for row in tables):
        raise RuntimeError("The existing schema differs from the tracker migration.")
    policy_check = sql(token, """
        select count(*)::int as policies from pg_policies
        where schemaname = 'public' and (
          (tablename = 'departments' and policyname = 'departments_read') or
          (tablename = 'profiles' and policyname = 'profiles_read') or
          (tablename = 'use_cases' and policyname in (
            'use_cases_read', 'use_cases_insert', 'use_cases_update', 'use_cases_delete'
          ))
        )
    """)
    if policy_check != [{"policies": 6}]:
        raise RuntimeError("The existing policies differ from the tracker migration.")
    print("Verified RLS and the six expected policy names.")

    auth_path = f"/projects/{PROJECT}/config/auth"
    api(SUPABASE, auth_path, token, "PATCH", {"mailer_autoconfirm": True, "disable_signup": False})
    auth = api(SUPABASE, auth_path, token)
    if auth.get("mailer_autoconfirm") is not True or auth.get("disable_signup") is not False:
        raise RuntimeError("Supabase Auth settings could not be verified.")
    print("Verified email auto-confirmation and enabled sign-up.")

    existing = sql(token, """
        select email, id::text as id from auth.users where email in (
          'manager@tracker.example', 'sam@tracker.example', 'nia@tracker.example'
        )
    """)
    planned = {
        "manager@tracker.example": "43c20000-0000-4000-8000-000000000001",
        "sam@tracker.example": "43c20000-0000-4000-8000-000000000002",
        "nia@tracker.example": "43c20000-0000-4000-8000-000000000003",
    }
    if any(planned[entry["email"]] != entry["id"] for entry in existing):
        raise RuntimeError("An existing account uses a demo address. Left those accounts unchanged.")
    sql(token, "begin;\n" + (TRACKER / "seed.sql").read_text() + (TRACKER / "sample-use-cases.sql").read_text() + "\ncommit;")
    evidence = sql(token, """
        select count(*)::int as cases, count(distinct department_id)::int as departments,
               sum(hours_saved_per_week) filter (where status = 'In use')::float as hours
        from public.use_cases
        where id::text like '54d30000-0000-4000-8000-%'
    """)
    role = sql(token, """
        select p.role from public.profiles p join auth.users u on u.id = p.id
        where u.email = 'manager@tracker.example'
    """)
    if evidence != [{"cases": 10, "departments": 3, "hours": 15}] or role != [{"role": "manager"}]:
        raise RuntimeError("The hosted demo records did not match the expected baseline.")
    print("Verified demo manager role, 10 fictional cases, 3 departments, and 15 hours per week.")
    keys = api(SUPABASE, f"/projects/{PROJECT}/api-keys?reveal=false", token)
    publishable = next((item.get("api_key") for item in keys
                        if (item.get("api_key") or "").startswith("sb_publishable_")), None)
    if not publishable:
        raise RuntimeError("Supabase did not return a publishable key with the token permissions.")
    # The publishable key is intentionally browser-readable. Keep it out of CI logs.
    return publishable


def netlify_sites(token):
    sites = []
    for page in range(1, 11):
        current = api(NETLIFY, "/sites?" + urlencode({"page": page, "per_page": 100}), token)
        sites.extend(current)
        if len(current) < 100:
            break
    return sites


def deploy_linked_site(token, supabase_token, publishable):
    linked = [site for site in netlify_sites(token)
              if (site.get("build_settings") or {}).get("repo_path", "").lower() == REPO.lower()]
    print(f"Netlify authorization verified. Sites linked to the tracker repository: {len(linked)}.")
    if len(linked) != 1:
        raise RuntimeError("Deployment blocked: link one Netlify project to this GitHub repository.")
    site = linked[0]
    site_id = site["id"]
    account_id = site["account_id"]
    settings = site.get("build_settings") or {}
    if settings.get("repo_branch") != "main" or settings.get("stop_builds"):
        raise RuntimeError("The linked site must build from main with builds enabled.")
    site_url = site.get("ssl_url") or site.get("url")
    if not site_url or not site_url.startswith("https://"):
        raise RuntimeError("The linked site has no HTTPS URL.")
    if not publishable:
        raise RuntimeError("Deployment blocked: Supabase is not configured.")
    auth_path = f"/projects/{PROJECT}/config/auth"
    api(SUPABASE, auth_path, supabase_token, "PATCH", {"site_url": site_url})
    if api(SUPABASE, auth_path, supabase_token).get("site_url", "").rstrip("/") != site_url.rstrip("/"):
        raise RuntimeError("Supabase's live Site URL could not be verified.")

    variables = {
        "VITE_SUPABASE_URL": f"https://{PROJECT}.supabase.co",
        "VITE_SUPABASE_ANON_KEY": publishable,
        "VITE_GITHUB_REPO_URL": f"https://github.com/{REPO}",
        "VITE_DEMO_MANAGER_EMAIL": MANAGER,
        "VITE_DEMO_MANAGER_PASSWORD": DEMO_PASSWORD,
    }
    path = f"/accounts/{account_id}/env"
    suffix = "?" + urlencode({"site_id": site_id})
    existing = {item["key"] for item in api(NETLIFY, path + suffix, token)}
    for key, value in variables.items():
        if key in existing:
            api(NETLIFY, f"{path}/{key}{suffix}", token, "PATCH", {"context": "production", "value": value})
        else:
            api(NETLIFY, path + suffix, token, "POST",
                [{"key": key, "values": [{"context": "production", "value": value}]}])
    print("Configured the production build variables and verified the Supabase Site URL.")

    build = api(NETLIFY, f"/sites/{site_id}/builds?branch=main", token, "POST", {})
    deploy_id = build.get("deploy_id")
    if not deploy_id:
        raise RuntimeError("Netlify did not return a deploy ID.")
    for _ in range(24):
        deploy = api(NETLIFY, f"/deploys/{deploy_id}", token)
        state = deploy.get("state")
        if state == "ready":
            for route in ("/login", "/my-use-cases", "/review", "/dashboard"):
                with urlopen(site_url.rstrip("/") + route, timeout=20) as result:
                    if result.status != 200 or b"AI Use-Case Tracker" not in result.read():
                        raise RuntimeError(f"Live route check failed on {route}")
            print("Published and verified HTTPS route responses:", site_url)
            return
        if state in {"error", "failed", "canceled"}:
            raise RuntimeError(f"Netlify deploy {deploy_id} ended in state {state}.")
        time.sleep(10)
    raise RuntimeError(f"Netlify deploy {deploy_id} did not finish during the verification window.")


def main():
    supabase_token = os.environ.get("SUPABASE_ACCESS_TOKEN")
    netlify_token = os.environ.get("NETLIFY_AUTH_TOKEN")
    publishable = None
    failures = []
    if not supabase_token:
        print("Supabase blocked: no SUPABASE_ACCESS_TOKEN secret is available to this workflow.")
        failures.append("Supabase")
    else:
        try:
            publishable = prepare_supabase(supabase_token)
        except (RuntimeError, OSError, ValueError) as error:
            print(error)
            failures.append("Supabase")

    if not netlify_token:
        print("Netlify blocked: no NETLIFY_AUTH_TOKEN secret is available to this workflow.")
        failures.append("Netlify")
    else:
        try:
            deploy_linked_site(netlify_token, supabase_token, publishable)
        except (RuntimeError, OSError, ValueError) as error:
            print(error)
            failures.append("Netlify")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
