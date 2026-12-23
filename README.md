# BasaBloom

An installable Zimbabwean freelance marketplace with a React client, Express API and a choice of Supabase PostgreSQL or local SQLite. One account can buy and sell. The live database starts empty. Tests create their own temporary databases.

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

## Marketplace

1. Register and complete Profile. Choose your categories, comma-separated skills, city, optional service suburb, remote preference, availability and matching alerts. Add up to eight portfolio images. Use Workspace to toggle availability.
2. Publish a service with one to three packages. Prices are whole USD. Each package specifies scope, days and revisions. A different account can request a package. Orders retain the agreed terms after edits.
3. Clients can post a custom brief or choose Find someone now. Timed requests close at the specified Harare time. On-site requests match available providers in the same city, prioritising the same suburb. Remote requests require remote availability. Matching uses categories and overlapping skills when supplied. Availability is self-reported. No GPS tracking or calendar sync is used. Keep precise addresses out of public listings.
4. Compare offers on the brief and open an offer to accept. Only one offer can win. Timed delivery deadlines run from the scheduled start. For service orders, the provider accepts. Messages and order notifications update via server-sent events, with periodic refresh as a fallback.
5. Deliver notes, secure links, an image or a PDF up to 5 MB. Only the parties to an order can access its private delivery files. Images are re-encoded. PDFs are downloads and need malware screening before opening. Clients can request revisions, approve and leave one review. Use the order to raise a dispute. Moderators can resume or cancel work and record the reason. They cannot reverse a transfer.
6. Payment records include a CSV export. A client can record payment made directly to a provider, then the provider checks their own account and confirms receipt. These statements do not move money. Paynow is a separate checkout path for configured providers.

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

Run npm test for the API, payment protocol and restart tests. For browser coverage install Chromium using npx playwright install chromium and set BROWSER_TEST=1 before npm test. BROWSER_PATH can point to a system Chromium. On Linux with Chromium installed, run

```sh
BROWSER_PATH=/usr/bin/chromium npm run test:browser
```

The browser suite covers mobile publishing, editing, timed matching, offline reload and multi-account delivery. Payment tests use signed fixtures with no live transfer. Test SMTP, device push, the payment gateway and supported physical devices with your deployment settings. Before public onboarding, establish support staffing, identity checks, privacy and dispute terms, upload scanning, backups, monitoring and local compliance. The API returns the catalogue and current user's history together. Plan pagination, dedicated file storage and delivery queues before large-scale use.

The original upload credited Zuhed Shaikh (2023). The hero portrait is generated brand artwork and does not represent a registered provider. Fonts and interface icons come from the packages listed in package.json.
