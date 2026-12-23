CREATE INDEX IF NOT EXISTS feed_kind ON basabloom.listings ((doc->>'kind'), (doc->>'createdAt'));
CREATE INDEX IF NOT EXISTS seller_schedule ON basabloom.orders ((doc->>'sellerID'), (doc->>'status'));
CREATE UNIQUE INDEX IF NOT EXISTS unique_notice ON basabloom.notices ((doc->>'eventKey'));
