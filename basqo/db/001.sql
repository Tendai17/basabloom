BEGIN;
CREATE SCHEMA IF NOT EXISTS basqo;
REVOKE ALL ON SCHEMA basqo FROM public;
SET LOCAL search_path=basqo;
CREATE TABLE IF NOT EXISTS accounts(
 id uuid primary key default gen_random_uuid(), email text unique not null, hash text not null, name text not null, verified boolean default false, active boolean default true,
 client jsonb, provider jsonb, available timestamptz, role text check(role in ('support','safety','finance','admin')), mfa text, created timestamptz default now());
CREATE TABLE IF NOT EXISTS sessions(id text primary key, uid uuid references accounts, device text, staff boolean default false, expires timestamptz default now()+interval '14 days');
CREATE TABLE IF NOT EXISTS tokens(id text primary key, uid uuid references accounts, purpose text, expires timestamptz default now()+interval '20 minutes', unique(uid,purpose));
CREATE TABLE IF NOT EXISTS posts(
 id uuid primary key default gen_random_uuid(), owner uuid not null references accounts, kind text check(kind in ('service','standard','quick','inquiry','request')), target uuid references accounts, source uuid references posts,
 terms jsonb not null, status text check(status in ('draft','open','paused','filled','expired','closed')), version int default 1, created timestamptz default now(), expires timestamptz);
CREATE INDEX IF NOT EXISTS catalogue on posts(status,kind,created desc);
CREATE TABLE IF NOT EXISTS offers(id uuid primary key default gen_random_uuid(), post uuid not null references posts, provider uuid not null references accounts, version int not null, scope text, cents integer check(cents>0), delivery text, eta text, expires timestamptz, status text check(status in ('pending','accepted','withdrawn','declined','stale','expired','passed')),created timestamptz default now());
CREATE UNIQUE INDEX IF NOT EXISTS pending on offers(post,provider) where status='pending';
CREATE UNIQUE INDEX IF NOT EXISTS winner on offers(post) where status='accepted';
CREATE TABLE IF NOT EXISTS orders(id uuid primary key default gen_random_uuid(), post uuid unique references posts, offer uuid unique references offers, buyer uuid not null references accounts, provider uuid not null references accounts, terms jsonb not null, status text default 'agreed' check(status in ('agreed','active','delivered','revision requested','redelivered','completed','cancelled','disputed')), payment text default 'unpaid' check(payment in ('unpaid','buyer reported','both confirmed','disputed')), revisions int default 0, cancel_by uuid references accounts, created timestamptz default now());
CREATE INDEX IF NOT EXISTS schedules on orders(provider,status);
CREATE TABLE IF NOT EXISTS messages(id uuid primary key default gen_random_uuid(), post uuid not null references posts, sender uuid references accounts, body text, kind text, created timestamptz default now());
CREATE INDEX IF NOT EXISTS thread on messages(post,created);
CREATE TABLE IF NOT EXISTS files(id uuid primary key default gen_random_uuid(), message uuid references messages unique, data bytea not null);
CREATE TABLE IF NOT EXISTS reviews(order_id uuid references orders,author uuid references accounts, subject uuid references accounts,rating int check(rating between 1 and 5), body text, created timestamptz default now(),primary key(order_id,author));
CREATE TABLE IF NOT EXISTS saved(uid uuid references accounts, post uuid references posts,primary key(uid,post));
CREATE TABLE IF NOT EXISTS blocks(uid uuid references accounts, target uuid references accounts,primary key(uid,target));
CREATE TABLE IF NOT EXISTS notices(id uuid primary key default gen_random_uuid(), uid uuid references accounts, body text, path text, seen boolean default false, created timestamptz default now());
CREATE INDEX IF NOT EXISTS inbox on notices(uid,created desc);
CREATE TABLE IF NOT EXISTS reports(id uuid primary key default gen_random_uuid(),uid uuid references accounts,subject text, body text, decision text,created timestamptz default now());
CREATE TABLE IF NOT EXISTS audit(id bigint generated always as identity primary key, uid uuid references accounts, action text, subject text, reason text, created timestamptz default now());
CREATE TABLE IF NOT EXISTS outbox(id uuid primary key default gen_random_uuid(), email text, payload text, attempts int default 0, due timestamptz default now());
CREATE TABLE IF NOT EXISTS retries(uid uuid references accounts, key uuid, path text,result jsonb,primary key(uid,key));
COMMIT;
