# Basqo · Find help. Find work.

[Open Basqo on Render](https://basqo-stage.onrender.com/) · [Deployed source](https://github.com/Tendai17/basabloom/tree/f808978be715377e17e53f6181c2d1f9bffbcbfb/basqo) · [Deployment dashboard](https://dashboard.render.com/web/srv-dcnqug3tqb8s73dtkgsg)

**Private staging access** — Enter `basqo` in the browser username field. Use the value of `STAGING_ACCESS_KEY` from [Render → Environment](https://dashboard.render.com/web/srv-dcnqug3tqb8s73dtkgsg/env) as the password. Keep the key private. The free service may take a minute to wake.

The Docker web service runs the app and API from this folder. PostgreSQL uses a separate private Supabase schema named `basqo_stage`. Render controls deployment from the `basqo/marketplace` branch with automatic deployment disabled. No real email or payments. This is a private review build for Zimbabwe. This directory runs independently of the root BasaBloom project. The root Pages app, legacy server, workflows for deployment and data remain separate. Do not redirect Pages or enable commercial use.

## Try on a phone

Open the Render link above. Use test data only. Try Join free with a unique fictional email at example.org and a disposable password of 10+ characters. The staging verification field is prefilled. This simulates email and does not prove ownership. Real recovery mail is disabled for staging.

1. Choose Post a job → Compare proposals. Complete your hiring profile, enter a sample job, preview and publish. In Account → Documents, open the brief and download its PDF.
2. Sign out in Account. Register another test account, choose Account → Offer services, set up the provider and use Find work to propose. For quick jobs set matching areas and skills first, then go available in the provider dashboard. For packages use List a service.
3. Sign back in as the client. Use Inbox to open the proposal and confirm. Alternatively request a package or a custom quote from Explore. The provider confirms a package and the client accepts a quote.
4. Open Agreements. The provider starts work and submits a note. The client can request revisions or approve and review. Direct payment controls only record statements. Do not send money.
5. Installation depends on browser and preview support. See /install. The private link requires the staging access key. It is not a public deployment or a backup.

## Local setup

Use Node 24 LTS and npm as a non-root user. The development runner includes PostgreSQL binaries via a pinned development dependency and needs npm install scripts. Run inside basqo/.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

Open http://localhost:3000. The local database listens on loopback port 55432. Records and a private key persist in .data/preview. Never commit, sync or distribute .data. Build again after editing the client. Use npm start only with a configured external database, never with test verification.

For isolated tests, start another process with TEST_DB=1 PORT=3100 npm run dev after building. Use a clean checkout for fresh data. The tests target localhost:3100 and .data/test on port 55433 exclusively.

```sh
npx playwright install chromium
npm run integration
npm run browser
```

CHROMIUM can specify a system executable. Test traffic stays in the test database. /healthz checks the process. /readyz checks a real accounts query. The Docker build context is basqo/. Use docker build -t basqo . and keep all secrets outside the context. The Cloud build required mounting its network trust bundle during npm install. No certificate or key is added to the image.

## Data and access

```text
accounts ─┬─ sessions / tokens / notices / blocks
          ├─ posts (service, job, private inquiry or booking)
          │    ├─ saved
          │    ├─ offers ── orders ── reviews
          │    └─ messages ── files
          └─ reports / audit / retries
outbox → SMTP
```

| Access | Allowed |
| --- | --- |
| Visitor | Open public posts, public provider profiles, published reviews |
| Signed in | Own dashboard, profiles, verification, support requests and account actions |
| Verified client | Own jobs, package requests, inquiry and proposal decisions, approvals |
| Verified provider | Services, availability, proposals, package confirmation and delivery |
| Participants | Shared thread, private images in local preview, agreement, cancellation and dispute requests |
| Support with MFA | Reports, decisions and aggregate metrics |
| Safety with MFA | Support access plus closing reported listings |
| Finance with MFA | Aggregate metrics only |
| Admin with MFA | Safety permissions and audit view |

Use /api/state for the session-scoped dashboard. /api/events provides invalidation signals and polling handles disconnected clients. POST JSON uses an exact Origin, X-Basqo header and opaque HTTP-only cookie. Reuse an Idempotency-Key UUID on a retried mutation. Types, matching and allowed order transitions are in src/shared.ts. Service/job terms are JSON snapshots. Accepted work has one order per post, immutable terms and separate self-reported payment status. The API currently loads the catalogue as a single response. Add cursor pagination and a shared client/server contract before scaling.

## Deployment configuration

Private Render staging runs with `BASQO_STAGE=private`, `ISOLATED_STAGING=true`, the Render-provided HTTPS origin, and separate session, access and runtime secrets. It only accepts fictional addresses under example.org. Never remove the access gate to enable live use. Only the database readiness and process health endpoints bypass it. The migration generator in db/staging.ts is for a fresh namespace only. Rotate credentials in the database and Render together. For rollback, use the Render dashboard to suspend staging or restore a known compatible staging deployment, preserving the database. Production remains gated by the steps below.

## Staging and rollback runbook

1. Keep main and the existing Render service unchanged during review. Inspect the authoritative writer and auth source, including any previous SQLite instance. No existing deployment has been approved for replacement. The new account system is for isolated evaluation. Do not start a second identity system against active accounts.
2. Before migration, take encrypted PostgreSQL or SQLite backups using the database operator's managed backup facility, include private objects, record checksums, and restore to an isolated database. No live backup or restore has been performed by this build. Restrict access to the backup location and verify row counts and relationships.
3. On a small restored snapshot only, run npx tsx db/legacy-check.ts /secure/path/bloom.sqlite or use LEGACY_READONLY_URL and run without a filename. This read-only inventory computes deterministic candidate IDs, checks selected relationships and reports counts without printing records. It reads the snapshot into memory. It does not write, transfer passwords or certify completeness. Finish a reviewed mapping for users, bcrypt upgrades, sessions, external IDs, order snapshots, payments, timestamps, file checksums and history. Quarantine conflicts and require operator sign-off before any write freeze or session changes.
4. Legacy browser records belong to the original origin. The optional transfer.html file must be served there alongside client/records.js after separate approval. It exports validated documents without private notes. Restore JSON on that origin or import briefs and quotes individually as private drafts in Basqo Documents. This does not automatically recover shared links or service cards on the new origin. Keep the existing reader and PDF support.
5. Use an isolated Supabase staging database, a non-public schema and two dedicated roles. Configure MIGRATION_DB_URL privately for the migration process only. Use a trusted TLS session pooler URI on port 5432 with no query string. Run npm run migrate as schema owner after checking for conflicts. Create a separate non-owner login basqo_runtime without elevated privileges and apply db/grants.sql as owner. Never expose the schema through the Data API. Supply SUPABASE_DB_URL for that restricted login and a trusted DB_CA if required.
6. Use the separate basqo/render.yaml on the review branch only after private access controls are configured. Set the exact HTTPS ORIGIN without a trailing slash, a random SESSION_KEY of at least 32 bytes, trusted SMTP_URL and MAIL_FROM for an isolated test inbox. Keep ISOLATED_STAGING=true only in a verified isolated environment. Restrict network access before sign-ups. Review the free plan's limits and sleep behavior. No spend or production launch is approved. Do not put passwords or connection strings in chat, source or launch commands.
7. Verify HTTPS, readiness, manifest, private access, recovery, expiry, mail retries, alerts and record persistence across restart. Rehearse rollback before cutover. Use only one writer during cutover. Keep the old service and data intact. Roll back by disabling staging traffic and restoring routing to the previous verified writer. If new writes exist, freeze both and reconcile before resuming. Never drop the new schema as a rollback shortcut.

## Staff provisioning

A database operator must confirm identity and choose the minimum role. Enroll a unique random Base32 TOTP secret using a trusted authenticator. Provide STAFF_ID (verified account UUID), STAFF_ROLE (support, safety, finance or admin), STAFF_SECRET, current STAFF_CODE and STAFF_REASON via a protected one-off job with migration credentials. Run npx tsx db/staff.ts and clear those secrets from the job. Existing sessions are revoked. Sign in with the Staff sign-in field and open /staff. The staging database stores the MFA seed under restricted database access. Add managed encryption and audit provisioning access before production.

## Remaining release gates

- No active hosted checkout, escrow, gateway webhooks, refunds or automatic settlement. Fees stay at zero. Paynow requires merchant approval and provider-specific settlement review, callback validation and independent transaction status checks. Zimbabwe was absent from Stripe's supported country list at review. Confirm Connect and payout eligibility separately. Never infer success from a browser return. No gateway sandbox was run. See [Paynow](https://developers.paynow.co.zw/docs/paynow/paynow_api/), [Stripe](https://stripe.com/global) and [Connect](https://docs.stripe.com/connect).
- In-app notices are active. SMTP requires configuration. Device push, digest preferences, device draft synchronization and optional AI are unavailable. Drafts are server-side. Local image attachments are decoded and re-encoded as WebP. External uploads stay disabled pending private buckets, malware scanning and signed access. Public media galleries are incomplete.
- The staff queue supports decisions and listing closure. Full dispute resolution, finance reconciliation, account moderation, category and template tools, retention and complete user exports remain pending. Full automated import, authenticated legacy upgrades, production monitoring and backup exercises are pending.
- Review name, image and domain rights, local languages, privacy, acceptable use, tax, cross-border processing and Zimbabwean consumer obligations with qualified advisers. Verify accessibility and performance on real hardware. Chromium viewport tests do not verify native iOS Safari or Android installation, push or field performance.
