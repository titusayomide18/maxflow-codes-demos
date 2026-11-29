-- How I'd store money (PostgreSQL). Amounts in integer kobo, currency next to it.
-- Postgres docs: NUMERIC is "especially recommended for storing monetary amounts";
-- real/double precision are inexact; the money type is locale-sensitive (lc_monetary).
-- https://www.postgresql.org/docs/current/datatype-numeric.html
-- https://www.postgresql.org/docs/current/datatype-money.html

CREATE TABLE orders (
  id           BIGSERIAL PRIMARY KEY,
  reference    TEXT        NOT NULL UNIQUE,
  amount_kobo  BIGINT      NOT NULL CHECK (amount_kobo >= 0),   -- the unit is in the name
  currency     CHAR(3)     NOT NULL DEFAULT 'NGN',
  status       TEXT        NOT NULL DEFAULT 'pending_payment',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rates are not amounts. Use NUMERIC for them, never real/double precision.
CREATE TABLE fee_rules (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT          NOT NULL,
  rate_pct    NUMERIC(6,4)  NOT NULL,   -- e.g. 1.5000 (%)
  cap_kobo    BIGINT                    -- e.g. a fee cap, also in kobo
);

-- What NOT to do:
-- amount       REAL      -- inexact
-- amount       MONEY     -- locale-dependent output, painful across databases
-- amount       NUMERIC   -- fine technically, but "amount" in what unit? Name it.
