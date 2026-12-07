ALTER TABLE sales ADD COLUMN IF NOT EXISTS sale_date date NOT NULL DEFAULT CURRENT_DATE;
CREATE INDEX IF NOT EXISTS sales_sale_date_idx ON sales (sale_date);
