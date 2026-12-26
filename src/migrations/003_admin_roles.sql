-- Two roles. Owners manage everything, including staff accounts and the contact
-- details and page texts. Editors manage content and messages.
ALTER TABLE admin_user ADD COLUMN role varchar(10) NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor'));
-- Accounts made before roles existed by an admin or from the settings become owners;
-- accounts from the sign-up page stay editors.
UPDATE admin_user SET role = 'owner' WHERE NOT signed_up;
