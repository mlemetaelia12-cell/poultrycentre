BEGIN;
ALTER TABLE sales
  ADD COLUMN sale_date date;

UPDATE sales
SET sale_date = (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date
WHERE sale_date IS NULL;

ALTER TABLE sales
  ALTER COLUMN sale_date SET NOT NULL,
  ALTER COLUMN sale_date SET DEFAULT CURRENT_DATE;

CREATE INDEX sales_sale_date_idx ON sales(sale_date);
COMMIT;
