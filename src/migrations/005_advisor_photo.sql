-- The advisor's office photo replaces the cut-out portrait, unless the owner has already
-- uploaded or chosen another picture.
UPDATE advisor
   SET bundled_image = 'sharifullah-ahmed-office',
       image_alt = CASE WHEN image_alt IN ('', 'Portrait of Sharifullah Ahmed') THEN 'Sharifullah Ahmed at his office desk' ELSE image_alt END,
       updated_at = now()
 WHERE bundled_image = 'sharifullah-ahmed' AND image = '';
