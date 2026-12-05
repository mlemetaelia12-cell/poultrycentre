ALTER TYPE movement_type ADD VALUE IF NOT EXISTS 'transfer_in';
ALTER TYPE movement_type ADD VALUE IF NOT EXISTS 'transfer_out';

CREATE TABLE IF NOT EXISTS branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL UNIQUE,
  location text,
  phone varchar(32),
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid REFERENCES branches(id) ON DELETE CASCADE,
  name varchar(120) NOT NULL UNIQUE,
  store_type varchar(16) NOT NULL DEFAULT 'branch' CHECK (store_type IN ('main', 'branch', 'shop')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS stores_one_main_uq ON stores(store_type) WHERE store_type = 'main';
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_store_id uuid REFERENCES stores(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS stores_branch_idx ON stores(branch_id);

CREATE TABLE IF NOT EXISTS store_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  quantity numeric(14,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(batch_id, store_id)
);
CREATE INDEX IF NOT EXISTS store_stock_store_idx ON store_stock(store_id);

CREATE TABLE IF NOT EXISTS stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference varchar(40) NOT NULL UNIQUE,
  from_store_id uuid NOT NULL REFERENCES stores(id),
  to_store_id uuid NOT NULL REFERENCES stores(id),
  reason text,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_store_id <> to_store_id)
);
CREATE INDEX IF NOT EXISTS stock_transfers_created_idx ON stock_transfers(created_at DESC);

CREATE TABLE IF NOT EXISTS stock_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES batches(id),
  product_id uuid NOT NULL REFERENCES products(id),
  quantity numeric(14,3) NOT NULL CHECK (quantity > 0)
);

ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES stores(id);
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS from_store_id uuid REFERENCES stores(id);
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS to_store_id uuid REFERENCES stores(id);

INSERT INTO stores (id, name, store_type)
VALUES ('00000000-0000-4000-8000-000000000001', 'Main Store', 'main')
ON CONFLICT (store_type) WHERE store_type = 'main' DO NOTHING;

UPDATE users SET default_store_id = '00000000-0000-4000-8000-000000000001' WHERE role IN ('cashier', 'stock_attendant') AND default_store_id IS NULL;

INSERT INTO store_stock (store_id, batch_id, quantity)
SELECT '00000000-0000-4000-8000-000000000001', id, quantity_remaining
FROM batches
WHERE quantity_remaining > 0
ON CONFLICT (batch_id, store_id) DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = now();

ALTER TABLE sales ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES stores(id);
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES stores(id);
ALTER TABLE discount_approval_requests ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES stores(id);
UPDATE sales SET store_id = '00000000-0000-4000-8000-000000000001' WHERE store_id IS NULL;
UPDATE purchases SET store_id = '00000000-0000-4000-8000-000000000001' WHERE store_id IS NULL;
CREATE INDEX IF NOT EXISTS sales_store_date_idx ON sales(store_id, sale_date);
