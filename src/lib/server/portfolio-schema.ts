export const portfolioSchema = `
  CREATE TABLE IF NOT EXISTS model_portfolios (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    city TEXT NOT NULL,
    specialty TEXT NOT NULL,
    description TEXT NOT NULL,
    published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
    version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS model_portfolios_public ON model_portfolios(updated_at DESC,id) WHERE published=1;
  CREATE TABLE IF NOT EXISTS model_portfolio_photos (
    id TEXT PRIMARY KEY,
    portfolio_id TEXT NOT NULL REFERENCES model_portfolios(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 2),
    jpeg BLOB NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS model_portfolio_photo_order ON model_portfolio_photos(portfolio_id,position);
`;
