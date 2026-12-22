-- Run only inside the migration transaction. An existing schema stops the import.
CREATE SCHEMA basabloom;
REVOKE ALL ON SCHEMA basabloom FROM PUBLIC;
CREATE TABLE basabloom.files (
  id text PRIMARY KEY, owner text NOT NULL, "privateOrder" text, mime text NOT NULL, data bytea NOT NULL
);
CREATE TABLE basabloom.sessions (sid text PRIMARY KEY, "user" text NOT NULL, "end" bigint NOT NULL);
CREATE INDEX sessions_user ON basabloom.sessions ("user");
CREATE TABLE basabloom.tokens (
  "user" text, type text, digest text UNIQUE, expires bigint, PRIMARY KEY ("user",type)
);
CREATE TABLE basabloom.devices (endpoint text PRIMARY KEY, "user" text NOT NULL, keys text NOT NULL);

CREATE TABLE basabloom.users (
  id text PRIMARY KEY, doc jsonb NOT NULL CHECK (doc->>'_id' = id),
  rowid bigint GENERATED ALWAYS AS IDENTITY
);
CREATE TABLE basabloom.listings (LIKE basabloom.users INCLUDING ALL);
CREATE TABLE basabloom.orders (LIKE basabloom.users INCLUDING ALL);
CREATE TABLE basabloom.messages (LIKE basabloom.users INCLUDING ALL);
CREATE TABLE basabloom.notices (LIKE basabloom.users INCLUDING ALL);
CREATE TABLE basabloom.reports (LIKE basabloom.users INCLUDING ALL);
CREATE TABLE basabloom.audit (LIKE basabloom.users INCLUDING ALL);
CREATE UNIQUE INDEX email ON basabloom.users ((doc->>'email'));
CREATE UNIQUE INDEX receipt ON basabloom.orders ((doc->>'receipt'));
CREATE UNIQUE INDEX one_pending_offer ON basabloom.orders ((doc->>'gigID'),(doc->>'sellerID'))
  WHERE doc->>'kind'='request' AND doc->>'status'='Pending';
CREATE INDEX buyer ON basabloom.orders ((doc->>'buyerID'));
CREATE INDEX seller ON basabloom.orders ((doc->>'sellerID'));
CREATE INDEX brief ON basabloom.orders ((doc->>'gigID'));
CREATE INDEX inbox ON basabloom.notices ((doc->>'user'),rowid);
CREATE INDEX sender ON basabloom.messages ((doc->>'userID'));
CREATE INDEX recipient ON basabloom.messages ((doc->>'to'));
REVOKE ALL ON ALL TABLES IN SCHEMA basabloom FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA basabloom FROM PUBLIC;
