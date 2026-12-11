ALTER TABLE tickets ADD COLUMN owner_uid TEXT;
ALTER TABLE ticket_replies ADD COLUMN author TEXT NOT NULL DEFAULT 'support'
  CHECK (author IN ('support', 'customer'));
ALTER TABLE ticket_replies ADD COLUMN request_id TEXT;
CREATE UNIQUE INDEX ticket_reply_request ON ticket_replies(ticket_id, request_id) WHERE request_id IS NOT NULL;
CREATE INDEX tickets_unclaimed_email ON tickets(email COLLATE NOCASE) WHERE owner_uid IS NULL;
CREATE INDEX tickets_by_account ON tickets(owner_uid, created_at DESC, ticket_id DESC);
