BEGIN;
CREATE TABLE discount_approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  requested_data jsonb NOT NULL,
  fingerprint varchar(64) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending',
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decision_note text,
  consumed_sale_id uuid REFERENCES sales(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX discount_approval_requested_status_idx
  ON discount_approval_requests(requested_by, status, created_at);
CREATE INDEX discount_approval_status_created_idx
  ON discount_approval_requests(status, created_at);
COMMIT;
