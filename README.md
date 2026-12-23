# NDC_NCC_2027-28

Public website and secure cadet portal for the NCC unit at **The National Degree College, Bagepalli**.

## Run the public website

The site is static. The workflow in `.github/workflows/deploy.yml` attempts to enable GitHub Pages on its first run, then publishes every push to `main`. If repository policy blocks automatic enablement, select **Settings → Pages → Build and deployment → GitHub Actions** once. Serve the repository root over HTTP for local development (ES modules do not run from `file://`), for example:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. After the first successful Pages deployment, the public site is available at `https://ndcncc15.github.io/NDC_NCC_2027-28/`. The public sections work without backend configuration; sign-in remains unavailable until Supabase is configured.

## Configure secure cadet access

1. Create a Supabase project. In **Authentication → Settings**, turn off public sign-ups. Cadets must not be able to self-register.
2. In the Supabase SQL editor, run [`supabase/schema.sql`](supabase/schema.sql).
3. Create the CTO account from **Authentication → Users** using an email controlled by Abhishek S. Copy its user UUID and run the CTO promotion statement at the end of `schema.sql`, replacing the placeholder UUID.
4. Copy `config.js` to `config.local.js` or edit the local `config.js` with the project URL and **anon/public** key. Do not add a service-role key to any browser file. The file is intentionally ignored by Git.
5. Install the Supabase CLI, log in, link the project and deploy the Edge Function:

   ```sh
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy create-cadet
   ```

   The function uses Supabase's server-side `SUPABASE_SERVICE_ROLE_KEY` secret and verifies the caller's authenticated profile has the `cto` role before creating a cadet. It is not safe to grant CTO role from browser input.
6. Host this repository on a static HTTPS host. Add the deployed host to Supabase **Authentication → URL Configuration** as the site URL and redirect URL.

The CTO creates a cadet login from the portal. Use a unique initial password of at least 12 characters and share it with the cadet through a separate secure channel. Cadets can view only their own profile, attendance, camp details and achievements. The CTO can access and manage the unit's cadet records; enter attendance, camp and achievement records using the Supabase dashboard.

## Data security

- Supabase Auth handles passwords and sessions; this project does not store passwords.
- PostgreSQL row-level security scopes cadet data to the signed-in cadet and allows the CTO role to manage records.
- The account-creation Edge Function checks the caller's server-stored role. Its service-role secret never leaves Supabase.
- Use HTTPS for the hosted website and secure the CTO's Supabase account with a strong password and MFA.

## Website content

The activities, camp descriptions and session notice are introductory content. Gallery photographs are illustrative stock images, not photographs of this unit. Replace them with college-approved photos and verified camp dates/results before publishing as official unit updates.
