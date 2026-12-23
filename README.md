# BasaBloom

An installable Zimbabwean freelance marketplace with a React client, Express API and a choice of Supabase PostgreSQL or local SQLite. One account can buy and sell. The live database starts empty. Tests create their own temporary databases.

## Launch the marketplace with Supabase

[Deploy to Render](https://render.com/deploy?repo=https://github.com/Tendai17/basabloom) uses this repository’s render.yaml. It requests a free web service. Check Render’s plan before creating it. Free services can sleep between visits. Use an always-on host when continuous availability matters.

1. In the [Supabase project dashboard](https://supabase.com/dashboard/project/dqrslpbsbtnfjoaneewz), choose **Connect**, select **Session pooler**, then copy the **URI** on port **5432**. Leave the password placeholder unchanged.
2. Open the Render deployment link, sign in with GitHub and select this repository if prompted. Enter a Blueprint name such as BasaBloom.
3. Paste the copied URI into **SUPABASE_SESSION_POOLER**. Put the actual database password into **SUPABASE_DB_PASSWORD** exactly as it is, without URL encoding. Keep passwords out of GitHub, browser code, screenshots and chat.
4. Apply the blueprint. When the service is Live, open its **onrender.com** address. Check that adding `/healthz` to that address returns `{"ok":true,"database":"postgresql"}`. Test signup on a second device.

The blueprint pins the public project URL, generates a stable signing secret and uses Render’s HTTPS origin. The Docker entry point validates the pooler template, encodes the password and creates the private basabloom schema on its first run. Existing installations keep their tables. Startup stops on a database error. This path assumes a new project or an existing BasaBloom schema. If you have SQLite records to move, use the migration instructions below **before** deploying. Offline Pages documents remain in each browser. Future application releases require a manual deployment in Render.

For other hosts use the complete private `postgresql://` URI as SUPABASE_DB_URL and follow the manual installation steps below. The public `https://` project URL alone cannot connect a PostgreSQL client.

## Open BasaBloom

[Open the public PWA](https://tendai17.github.io/basabloom/). The [service directory](https://tendai17.github.io/basabloom/services/) covers skills, not verified provider listings. Create a [brief](https://tendai17.github.io/basabloom/brief/) or [service card](https://tendai17.github.io/basabloom/sell/), save it and send the link directly to a contact. Providers can reply with a linked quote. Save replies in the original browser to compare them on the brief. The [workspace](https://tendai17.github.io/basabloom/workspace/) tracks documents and their status. Download branded PDF copies for your records.

The public pages work offline after the initial service worker installation. Records stay in local browser storage and are lost when site data is cleared. Shared links contain the document in the URL fragment. Anyone with a link can read, modify or forward a copy. Do not include sensitive information. These links cannot be revoked. No identity, acceptance or payment is verified. GitHub Pages has no server-side accounts, chat, bookings or payments.

For private testing of the full marketplace, [create a GitHub Codespace](https://codespaces.new/Tendai17/basabloom) from main and open port 3000 in the Ports panel once setup finishes. This uses a separate SQLite database in that Codespace by default. GitHub usage limits and charges may apply. Keep the port private and stop the Codespace when finished.

To update GitHub Pages, edit client/Pages.jsx, client/Business.jsx and the associated styles and modules. Run `npm run build:pages` and `npm run test:browser` with Chromium installed. Commit the generated index.html, sw.js, site directory and the index.html files in all route directories listed in client/routes.js. Configure Pages to deploy from the root of main. The Express build remains separate and serves the full marketplace. The embedded DM Sans fonts use the SIL Open Font License in client/fonts/OFL.txt.

## Start on a computer

Use Node.js 24 LTS. On Windows, extract the folder and run Start-Windows.cmd. From a terminal in the project root, run

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4173 in a browser on that computer. Keep the process running. Stop with Ctrl+C. After editing client files, rebuild with npm run build. Use npm start to start a previously built copy. No database download or external service is needed for the core marketplace.

SQLite stores users, listings, messages, uploaded files, contracts, reviews, sessions and staff records under DATA_DIR (default .data). Development creates a local signing key there. Keep this directory private. This version has no MongoDB dependency or automatic importer. The source archive contained no prior account database. If you have a separate MongoDB deployment, arrange a migration before switching.

## Move to Supabase PostgreSQL

The server selects PostgreSQL when SUPABASE_DB_URL is set. Otherwise it uses SQLite. A PostgreSQL connection failure stops startup to avoid writing to two different databases. The React client continues to use the same Express API. This migration keeps the existing bcrypt passwords, account IDs, private delivery permissions, session records, email tokens, payment history, notification subscriptions and files. It does not enable Supabase Auth, Storage or Realtime. Uploaded files are stored in PostgreSQL bytea columns.

1. Install dependencies with `npm ci`. Use Node 24.2 or later. Identify the authoritative SQLite instance. Stop all writers for the final copy. Before setting the new variable, run `npm run backup -- /private/path/pre-migration.sqlite`. Keep the original database and signing key. Use the same JWT_SECRET on the new server if sessions should remain valid.
2. In the destination Supabase project, select Connect and copy the PostgreSQL Session pooler URI on port 5432. Supply the actual database password with URL encoding. Set SUPABASE_DB_URL privately on the migration machine. Use the server environment or a protected .env file. Keep credentials out of browser code, Git and chat. This is a PostgreSQL connection, so the host needs outbound database access. The connector verifies TLS. If the endpoint requires a private CA, set SUPABASE_CA_FILE to the path of the trusted project root certificate from Supabase. URI query options are ignored.
3. Run `npm run migrate` from the checkout with the source database at DATA_DIR/bloom.sqlite. The migration account must be able to create a schema. The command creates a private basabloom schema, checks the SQLite file, copies and verifies each row, prints counts and rolls back by default. An existing basabloom schema blocks the migration. The tool never drops or replaces an existing schema.
4. After checking counts and destination, run `npm run migrate -- --commit` once. For a brand-new deployment **without an existing SQLite file**, use `npm run migrate -- --empty` then `npm run migrate -- --empty --commit` instead. The empty option skips the source entirely.
5. Configure the application server with the destination SUPABASE_DB_URL. Prefer a dedicated runtime role with USAGE on schema basabloom, SELECT/INSERT/UPDATE/DELETE on its tables and USAGE on its sequences. Keep this schema outside the Supabase Data API exposed schemas. Never grant the mobile client direct table access. Set a stable JWT_SECRET. Run `npm start`, check /healthz for the postgresql backend, then check sign-in, a private file and existing records before reopening writes.
6. Enable database backups in Supabase and test restores. Before new PostgreSQL writes, rollback is possible by unsetting SUPABASE_DB_URL and restarting with the original SQLite database. Once PostgreSQL has accepted new writes, reconcile them first. The importer is a one-time copy with no ongoing replication.

To exercise the PostgreSQL test suite, set BLOOM_TEST_PG to a disposable local PostgreSQL maintenance URI using 127.0.0.1, database postgres and a login with CREATEDB permission. Tests create and drop randomly named databases. Never use a live project for fixtures. Without BLOOM_TEST_PG, tests use isolated SQLite files and skip the cross-database migration test.

## Full marketplace

Run the Express build at the root of its own origin. The React app shares one HTTP-only session between both roles. A new user chooses [I offer services](http://127.0.0.1:4173/join/provider) or [I need a service](http://127.0.0.1:4173/join/client). Continue, Back and Save and exit persist role-specific onboarding steps on the account. Use More → Profile to edit a role, add another or manage alerts. A completed provider profile remains public when switching to hiring. The client card separately presents hiring details. Keep personal contact details out of descriptions, photos and attachments.

- **Find Work** offers ranked standard jobs, an unrestricted All Jobs tab and a Quick Jobs tab with optional Matches me. Standard bids do not require matching skills or availability. Providers can save jobs, set a 5–480 minute availability session, adjust areas, pause, extend, withdraw proposals or pass on individual Quick Jobs. Sessions use server time and end even if a device goes offline. They express a commitment to be available until the selected time. They do not track an open browser tab or GPS location.
- **Hire** offers the service catalogue, a provider directory and the Standard or Quick job composer. Save draft keeps one text draft per listing kind. Reattach images after returning. The job owner can invite a provider to an open standard brief from the provider’s profile. A service buyer can request a package or send an inquiry. After an inquiry the provider can send a private custom quote in the conversation. Custom quotes require the buyer’s approval.
- **Live matches** shows the actual job, offer window and responses. Choose a price or send a counter with an ETA. Only the client’s confirmation starts work. The start window describes flexibility around the agreed start. Scheduling checks use the stated start and duration, with ETA as a note. Offer closing time defaults to start. The database transaction rechecks authority, job status, price, expiry, provider session, blocks and conflicts. It accepts one offer and closes competitors. Editing, switching modes or pausing a request cancels pending proposals. Reposting reuses the same ID. Accepted terms live on the order and cannot be revised by editing a listing.
- **Orders** retains private delivery, revisions, disputes, payment records, reviews and message history. Public ratings use completed orders. Files attached as proposal samples and delivery files require participant access. Job reference images, covers and portfolio items are public. Only upload material intended for that audience. Check PDFs before opening. There is no automatic money movement.
- **Alerts** are stored in the database, including read state and links. SSE refreshes the signed-in session after committed changes. Reconnect fetches current state and polling continues during stream outages. Daily means at most the first matching standard alert per Harare calendar day. Quick alerts have a separate switch. Turning off offer notifications suppresses email and push for offers and expiry, while the in-app activity record remains available. Sound starts off. Generic push previews reveal no private content. Device and mail delivery are best effort. An open browser can still browse jobs without granting permission.

### Matching and optional writing assistant

The deterministic ranking in server/domain.js weights skills and semantic similarity at 45%, category at 20%, area or remote compatibility at 15%, start time at 10% and starting rate at 10%. Missing optional signals are excluded from the denominator. Ties use publication time and ID. Reviews, names and photos do not affect rank. Quick Job eligibility requires a completed active provider role, compatible work mode, a matching town or service area for on-site work, a compatible schedule, relevant skills or category, and an open offer window. Manual service areas use comma-separated town or suburb names. Remote matching ignores towns. Shared labels and aliases live in shared/skills.js.

The app works without AI credentials. For the optional OpenAI-compatible adapter in server/assist.js, set AI_API_KEY on the server and optionally AI_BASE_URL, AI_MODEL and AI_EMBEDDING_MODEL as in .env.example. The endpoint must accept HTTPS Chat Completions JSON mode and optionally embeddings. Restart the server. In provider setup or the job composer, type a short description, opt in and choose Get suggestions. Review each suggestion separately. Keep confidential details out of the helper. Only the entered snippet is sent with the task and allowed vocabulary. Common contact and address patterns force local suggestions. Pattern checks cannot guarantee detection of all personal details. No account record or exact location is supplied by the app.

The limit is eight requests per signed-in account per minute, with a seven-second timeout per external call. Invalid outputs, missing keys and failures fall back to labelled local suggestions. Valid suggestions and optional embeddings for approved taxonomy terms use bounded in-process caches. Only terms with cached vectors contribute semantic similarity. Custom skills always support deterministic matching. Model output never overrides eligibility or submits a form. Review provider pricing, privacy settings and retention before enabling external processing.

### Upgrade and rollback

1. Back up the application version, database and signing key. Stop writes during cutover. For SQLite run `npm run backup -- /private/path/pre-upgrade.sqlite` with the correct DATA_DIR. For PostgreSQL use a verified provider snapshot or encrypted dump of the basabloom schema and test restoration.
2. Use Node 24.2+ and run `npm ci` then `npm run build`. For an existing installation point the maintenance environment to the correct DATA_DIR or PostgreSQL session pooler URI and run `npm run upgrade`. The command is repeatable. SQLite also installs these indexes at startup. Existing PostgreSQL installations need the schema owner for server/upgrade.sql. New PostgreSQL imports include that file. Do not run the initial importer against an existing schema. Without SUPABASE_DB_URL the upgrade targets SQLite.
3. No destructive record conversion is required. Existing JSON documents keep their IDs. Missing roles need explicit setup before new publishing, proposals or bookings. Old availability flags cannot start a live session. Previously agreed orders, messages, reviews, sessions, portfolio items and public URLs remain usable. Unique pending-offer indexes can reject historic duplicates. Investigate conflicts with the database owner before retrying. Do not delete rows automatically.
4. Restart with the normal runtime account. Verify health, a previous session and order, and the smoke test below. If rollback is needed, stop writers. Before new writes restore the previous build, key and pre-upgrade backup to a fresh database location, verify it and switch back. After new writes, reconcile all new orders and payment history before restoring. Never point two active writers at divergent copies.

### Deploy the full application from GitHub

One practical route is a single Render Web Service built from this repository with Supabase PostgreSQL.

1. Put this source version on the intended GitHub branch. Create or select the PostgreSQL project. Follow **Move to Supabase PostgreSQL** for a fresh setup or the upgrade section above for an existing schema. Perform the migration from a trusted maintenance environment with database access. The HTTPS Supabase project URL cannot be used as a database URI.
2. Connect that branch in Render, select the Docker runtime and the root Dockerfile. Use one always-on instance. Configure HOST=0.0.0.0, the assigned PORT, NODE_ENV=production, TRUST_PROXY=1 behind one trusted proxy, a stable JWT_SECRET and the server-only SUPABASE_DB_URL. Set ORIGIN to the final public HTTPS origin without a trailing slash. Set the health check to /healthz. Keep automatic deploys disabled during database cutover.
3. Confirm HTTPS, secure cookies, private asset access and a health response reporting postgresql. Ensure /api/events stays open without proxy buffering or caching, including the 20-second keepalive. Use the browser network panel to check event delivery. Avoid additional proxies unless their forwarded headers and streaming settings are configured. Optional AI, SMTP, VAPID and Paynow settings are described here and below. No optional credential is needed for the core order flow.
4. After verifying the live origin, run `MARKETPLACE_URL=https://your-service.example npm run build:pages` with the actual origin in the shell. Include only the public origin. This build deliberately ignores secret .env files. Commit the regenerated route HTML, site assets and sw.js to the Pages publishing branch. Without MARKETPLACE_URL the public build explains its offline features. Shared Pages documents stay separate from marketplace accounts.

### Two-device smoke test

On a staging server use fresh test accounts and leave payments, mail and push disconnected. Use distinct browser profiles if you only have one device.

1. On device A join as a provider. Complete the profile for event photography in Harare, choose Both and add Harare as a service area. Select Quick alerts. Open Find Work, go available for an hour and open Quick Jobs.
2. On device B join as a client, choose individual hiring, complete setup and select Find someone now. Post a photography job in Avondale, Harare with a future Harare start, a proposed amount and a closing time before the start.
3. Check that A receives an alert and sees the card without refreshing. Reply at the posted price or counter. B should see the offer and be able to send a message. Confirm hire once. Both devices should open the same order, with no second provider confirmation.
4. On A submit delivery notes. On B request a revision if included, approve final delivery and leave a review. Check the alerts and reload both devices. Do not initiate payment in this test.

## Install on a phone

Deploy on an HTTPS domain using the server instructions below. A phone cannot reach a computer's loopback address. Open the domain on the phone. Choose Install app in the footer or use the browser's install menu. In iPhone Safari use Share → Add to Home Screen. Availability depends on browser and OS.

The service worker caches the interface, fonts, icons and artwork. The device keeps up to 60 recent public listing summaries for 24 hours. Private API responses and uploaded files are excluded from the offline cache. Offline reads may be stale. Reconnect to submit changes, sign in or refresh work. Clear site data to erase local copies.

## Single-server deployment

Use one Node 24 process. For SQLite, provide a persistent local disk. With Supabase and a stable JWT_SECRET, the application can use ephemeral server storage. Static hosting alone cannot run this project. Build with npm ci and npm run build. Start with npm start. A Dockerfile is included. If using Docker with SQLite, mount a named volume at /app/.data and keep it across releases. The node user needs write permission. Never expose the database directory over HTTP. Run the service behind an HTTPS reverse proxy. Forward the original host, support unbuffered event streams at /api/events and allow 8 MB JSON requests. Check GET /healthz for database readiness and GET /api/state for the catalogue.

Use .env.example as a reference. Keep values in a host secret manager or a private .env file outside version control.

- Set NODE_ENV=production, HOST=0.0.0.0, PORT to the internal port, ORIGIN to the public HTTPS origin without a trailing slash, and JWT_SECRET to a stable random secret of at least 32 characters. Set TRUST_PROXY=1 only behind one trusted proxy that overwrites forwarded headers.
- Register an operator. Get the account ID from Profile → Account ID and verification. Verify ownership independently and set ADMIN_ID to that ID. Restart and open Workspace → Moderation. Review reported content, dispute decisions, profile requests and the staff audit trail. A checked badge represents manual review. Validate qualifications independently for regulated services.
- For email verification, recovery and optional activity alerts, configure SMTP_HOST, SMTP_PORT (587 with STARTTLS or 465 with TLS), SMTP_USER, SMTP_PASS, MAIL_FROM and ORIGIN. Test actual delivery. Recovery links expire after 30 minutes and reset revokes sessions.
- For device push run npm run keys privately once. Set VAPID_PUBLIC, VAPID_PRIVATE and VAPID_CONTACT with a real operations contact. Keep the keys stable across releases. Enable notifications in Profile. On iOS use a supported installed Home Screen app. In-app alerts work independently.
- For SQLite, run npm run backup -- /private/path/new-name.sqlite to take a consistent snapshot. Use a new path each time. Store backups encrypted off-host, protect signing keys separately and practise restoring. Stop the server and restore a verified snapshot as bloom.sqlite in a fresh data directory before starting. Avoid mixing a backup with older WAL files.

## Paynow Zimbabwe and fees

Use approved USD Paynow integrations that settle to the respective providers. Confirm that your merchant agreement permits the arrangement. Configure PAYNOW_MERCHANTS as a private JSON object mapping each provider account ID to its integration id and key, as shown in .env.example. Do not place credentials in profiles, chat or the client bundle. The server needs HTTPS access to www.paynow.co.zw and public callbacks at /paynow/result/:orderId.

After acceptance, a client can start hosted checkout. The server uses the stored order amount, verifies the signed initiation response and saves the checkout and poll URLs. A callback triggers a fresh signed status inquiry. The client or provider can also choose Check payment status. The order reference and amount must match. Returning to the site alone never confirms payment. Keep the merchant configuration stable for outstanding orders. Investigate pending transactions through the merchant account before attempting any separate payment. Test the complete flow with the gateway before accepting live payments. BasaBloom does not hold funds or offer escrow, automated payouts or refunds.

Commission defaults to zero. After commercial and legal approval, set COMMISSION_PERCENT=10 and configure ADMIN_ID to invoice providers separately on completed orders. Each order snapshots its fee rate. Staff record externally received fees in Moderation. No automatic deduction occurs.

## Verification and operating limits

Set BLOOM_SHOTS to a private output directory to capture both portals and live matching at 360, 390, 768 and 1440 pixels. Run npm test for the API, payment protocol and restart tests. For browser coverage install Chromium using npx playwright install chromium and set BROWSER_TEST=1 before npm test. BROWSER_PATH can point to a system Chromium. On Linux with Chromium installed, run

```sh
BROWSER_PATH=/usr/bin/chromium npm run test:browser
```

The browser suite covers mobile publishing, editing, timed matching, offline reload and multi-account delivery. Payment tests use signed fixtures with no live transfer. Test SMTP, device push, the payment gateway and supported physical devices with your deployment settings. Before public onboarding, establish support staffing, identity checks, privacy and dispute terms, upload scanning, backups, monitoring and local compliance. Directory feeds use 12 results per page and alerts use 50. The server still computes matches from the catalogue in memory and returns the participant’s order and message history. Before scaling, move filtering and scheduling work into database queries, paginate private histories and introduce a shared event transport and a retry queue for external delivery.

The original upload credited Zuhed Shaikh (2023). The hero portrait is generated brand artwork and does not represent a registered provider. Fonts and interface icons come from the packages listed in package.json.
