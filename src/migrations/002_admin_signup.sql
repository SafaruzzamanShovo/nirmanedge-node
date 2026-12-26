-- Accounts made on the sign-up page wait for an admin's approval.
-- Accounts that already exist are approved.
ALTER TABLE admin_user ADD COLUMN approved boolean NOT NULL DEFAULT true;
ALTER TABLE admin_user ADD COLUMN approved_at timestamptz;
ALTER TABLE admin_user ADD COLUMN signed_up boolean NOT NULL DEFAULT false;
CREATE INDEX admin_user_waiting_idx ON admin_user (approved) WHERE NOT approved;
