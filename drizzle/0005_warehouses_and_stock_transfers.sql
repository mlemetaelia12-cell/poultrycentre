BEGIN;

CREATE TYPE location_type AS ENUM ('warehouse', 'shop');

CREATE TABLE warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  code varchar(40) NOT NULL,
  location_type location_type NOT NULL,
  address text,
  active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX warehouses_code_uq ON warehouses(code);
CREATE UNIQUE INDEX warehouses_default_type_uq ON warehouses(location_type) WHERE is_default = true;
CREATE INDEX warehouses_active_type_idx ON warehouses(location_type, active);

INSERT INTO warehouses (name, code, location_type, is_default)
VALUES
  ('Main Warehouse', 'MAIN-WH', 'warehouse', true),
  ('Main Shop', 'MAIN-SHOP', 'shop', true);

ALTER TABLE purchases ADD COLUMN warehouse_id uuid REFERENCES warehouses(id) ON DELETE RESTRICT;
ALTER TABLE batches ADD COLUMN warehouse_id uuid REFERENCES warehouses(id) ON DELETE RESTRICT;
ALTER TABLE sales ADD COLUMN warehouse_id uuid REFERENCES warehouses(id) ON DELETE RESTRICT;

-- Existing stock and historical sales remain available in the original selling location.
UPDATE purchases
SET warehouse_id = (SELECT id FROM warehouses WHERE code = 'MAIN-SHOP')
WHERE warehouse_id IS NULL;

UPDATE batches
SET warehouse_id = (SELECT id FROM warehouses WHERE code = 'MAIN-SHOP')
WHERE warehouse_id IS NULL;

UPDATE sales
SET warehouse_id = (SELECT id FROM warehouses WHERE code = 'MAIN-SHOP')
WHERE warehouse_id IS NULL;

ALTER TABLE purchases ALTER COLUMN warehouse_id SET NOT NULL;
ALTER TABLE batches ALTER COLUMN warehouse_id SET NOT NULL;
ALTER TABLE sales ALTER COLUMN warehouse_id SET NOT NULL;

CREATE INDEX batches_warehouse_expiry_idx ON batches(warehouse_id, expiry_date);
CREATE INDEX purchases_warehouse_created_idx ON purchases(warehouse_id, created_at);
CREATE INDEX sales_warehouse_date_idx ON sales(warehouse_id, sale_date);

ALTER TABLE stock_movements
  ADD COLUMN warehouse_id uuid REFERENCES warehouses(id) ON DELETE RESTRICT;

UPDATE stock_movements AS movement
SET warehouse_id = batch.warehouse_id
FROM batches AS batch
WHERE movement.batch_id = batch.id
  AND movement.warehouse_id IS NULL;

ALTER TYPE movement_type ADD VALUE IF NOT EXISTS 'transfer_in';
ALTER TYPE movement_type ADD VALUE IF NOT EXISTS 'transfer_out';

CREATE TABLE stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_number varchar(40) NOT NULL,
  source_warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  destination_warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'completed',
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX stock_transfers_number_uq ON stock_transfers(transfer_number);
CREATE INDEX stock_transfers_source_created_idx ON stock_transfers(source_warehouse_id, created_at);
CREATE INDEX stock_transfers_destination_created_idx ON stock_transfers(destination_warehouse_id, created_at);

CREATE TABLE stock_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  source_batch_id uuid NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  destination_batch_id uuid NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  batch_number varchar(100) NOT NULL,
  quantity numeric(14,3) NOT NULL,
  unit_cost numeric(14,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_transfer_items_transfer_idx ON stock_transfer_items(transfer_id);
CREATE INDEX stock_transfer_items_source_batch_idx ON stock_transfer_items(source_batch_id);
CREATE INDEX stock_transfer_items_destination_batch_idx ON stock_transfer_items(destination_batch_id);

COMMIT;
