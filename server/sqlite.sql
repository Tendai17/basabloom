PRAGMA busy_timeout=5000;
PRAGMA journal_mode=WAL;
PRAGMA synchronous=FULL;
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, owner TEXT NOT NULL, privateOrder TEXT, mime TEXT NOT NULL, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY, user TEXT NOT NULL, end INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
CREATE TABLE IF NOT EXISTS tokens(user TEXT, type TEXT, digest TEXT UNIQUE, expires INTEGER, PRIMARY KEY(user,type));
CREATE TABLE IF NOT EXISTS devices(endpoint TEXT PRIMARY KEY, user TEXT NOT NULL, keys TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)));
CREATE TABLE IF NOT EXISTS listings(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)));
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)));
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)));
CREATE TABLE IF NOT EXISTS notices(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)));
CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)));

CREATE UNIQUE INDEX IF NOT EXISTS email ON users(doc->>'email');
CREATE UNIQUE INDEX IF NOT EXISTS receipt ON orders(doc->>'receipt');
CREATE INDEX IF NOT EXISTS buyer ON orders(doc->>'buyerID');
CREATE INDEX IF NOT EXISTS seller ON orders(doc->>'sellerID');
CREATE INDEX IF NOT EXISTS brief ON orders(doc->>'gigID');
CREATE INDEX IF NOT EXISTS inbox ON notices(doc->>'user',doc->>'createdAt');
CREATE INDEX IF NOT EXISTS sender ON messages(doc->>'userID');
CREATE INDEX IF NOT EXISTS recipient ON messages(doc->>'to');
CREATE INDEX IF NOT EXISTS feed_kind ON listings(doc->>'kind', doc->>'createdAt');
CREATE INDEX IF NOT EXISTS seller_schedule ON orders(doc->>'sellerID', doc->>'status');
CREATE UNIQUE INDEX IF NOT EXISTS unique_notice ON notices(doc->>'eventKey');
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_offer ON orders(doc->>'gigID',doc->>'sellerID') WHERE doc->>'kind'='request' AND doc->>'status'='Pending';
