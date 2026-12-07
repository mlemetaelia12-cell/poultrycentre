ALTER TABLE notifications ADD COLUMN IF NOT EXISTS recipient_user_id uuid REFERENCES users(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS discount_approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cashier_id uuid NOT NULL REFERENCES users(id),
  approver_id uuid REFERENCES users(id),
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'consumed', 'cancelled')),
  subtotal numeric(14,2) NOT NULL,
  discount numeric(14,2) NOT NULL,
  reason text NOT NULL,
  fingerprint varchar(64) NOT NULL,
  order_summary jsonb NOT NULL,
  sale_payload jsonb NOT NULL,
  decision_note text,
  decided_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS discount_approval_cashier_created_idx ON discount_approval_requests (cashier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS discount_approval_status_created_idx ON discount_approval_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_recipient_created_idx ON notifications (recipient_user_id, created_at DESC);
