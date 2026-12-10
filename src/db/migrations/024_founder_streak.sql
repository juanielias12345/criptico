-- Plus fundador (pago único, Plus para siempre) y protección de racha de Plus (docs/PLUS.md).
CREATE TABLE plus_purchases (
  id          TEXT PRIMARY KEY,                       -- proveedor:id de la orden
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  provider    TEXT NOT NULL,
  product     TEXT NOT NULL,                          -- founder
  status      TEXT NOT NULL,                          -- paid, refunded
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_plus_purchases_user ON plus_purchases(user_id);
-- Días sin jugar que Plus cubrió para que la racha siga viva.
CREATE TABLE streak_shields (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day         TEXT NOT NULL,                          -- AAAA-MM-DD (UTC)
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, day)
);
