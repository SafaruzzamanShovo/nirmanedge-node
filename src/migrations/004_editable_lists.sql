-- Service groups and project stages become lists staff can rename, add to and delete.
-- Fixed page wording can be changed; an empty table means the original wording.

CREATE TABLE service_group (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(60) NOT NULL CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  button_label varchar(80) NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO service_group (seed_key, title, slug, button_label, description, position) VALUES
  ('design', 'Design', 'design', 'Planning a building', 'Plan the layout, frame, interiors and building services.', 0),
  ('review', 'Review', 'review', 'Reviewing a design', 'Check existing work or prepare drawings for submission.', 1),
  ('site', 'Site', 'site', 'Assessing a site', 'Survey a plot, investigate soil conditions or manage work on site.', 2);

ALTER TABLE service ADD COLUMN group_id integer REFERENCES service_group (id) ON DELETE RESTRICT;
UPDATE service SET group_id = (SELECT g.id FROM service_group g WHERE g.title = service.category);
UPDATE service SET group_id = (SELECT id FROM service_group WHERE seed_key = 'design') WHERE group_id IS NULL;
ALTER TABLE service ALTER COLUMN group_id SET NOT NULL;
ALTER TABLE service DROP COLUMN category;
CREATE INDEX service_group_id_idx ON service (group_id);

CREATE TABLE project_stage (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(60) NOT NULL CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  button_label varchar(80) NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO project_stage (seed_key, title, slug, button_label, position) VALUES
  ('proposed', 'Proposed', 'proposed', 'View proposal', 0),
  ('ongoing', 'Ongoing', 'ongoing', 'View project', 1),
  ('completed', 'Completed', 'completed', 'View project', 2);

ALTER TABLE project ADD COLUMN stage_id integer REFERENCES project_stage (id) ON DELETE RESTRICT;
UPDATE project SET stage_id = (SELECT s.id FROM project_stage s WHERE s.slug = project.status);
UPDATE project SET stage_id = (SELECT id FROM project_stage WHERE seed_key = 'proposed') WHERE stage_id IS NULL;
ALTER TABLE project ALTER COLUMN stage_id SET NOT NULL;
ALTER TABLE project DROP COLUMN status;
CREATE INDEX project_stage_id_idx ON project (stage_id);

CREATE TABLE site_text (
  key varchar(80) PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
