-- NirmanEdge schema. Generated once from src/models.js, then reviewed. Edit through new migrations.

CREATE TABLE site_settings (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  brand varchar(60) NOT NULL DEFAULT '' CHECK (brand <> ''),
  subtitle varchar(100) NOT NULL DEFAULT '' CHECK (subtitle <> ''),
  meta_description varchar(320) NOT NULL DEFAULT '',
  phones text NOT NULL DEFAULT '',
  whatsapp varchar(200) NOT NULL DEFAULT '' CHECK (whatsapp <> ''),
  email varchar(254) NOT NULL DEFAULT '' CHECK (email <> ''),
  address varchar(250) NOT NULL DEFAULT '' CHECK (address <> ''),
  location varchar(120) NOT NULL DEFAULT '' CHECK (location <> ''),
  headline varchar(90) NOT NULL DEFAULT '' CHECK (headline <> ''),
  emphasis varchar(90) NOT NULL DEFAULT '' CHECK (emphasis <> ''),
  hero_text text NOT NULL DEFAULT '',
  practice_title varchar(180) NOT NULL DEFAULT '' CHECK (practice_title <> ''),
  practice_text text NOT NULL DEFAULT '',
  services_heading varchar(120) NOT NULL DEFAULT '',
  values_heading varchar(120) NOT NULL DEFAULT '',
  team_heading varchar(120) NOT NULL DEFAULT '',
  strengths_heading varchar(120) NOT NULL DEFAULT '',
  articles_heading varchar(120) NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  about_heading varchar(160) NOT NULL DEFAULT '',
  about_text text NOT NULL DEFAULT '',
  services_intro text NOT NULL DEFAULT '',
  team_intro text NOT NULL DEFAULT '',
  why_intro text NOT NULL DEFAULT '',
  process_heading varchar(120) NOT NULL DEFAULT '',
  blog_intro varchar(250) NOT NULL DEFAULT '',
  contact_heading varchar(100) NOT NULL DEFAULT '',
  contact_intro varchar(200) NOT NULL DEFAULT '',
  whatsapp_heading varchar(100) NOT NULL DEFAULT '',
  whatsapp_text varchar(200) NOT NULL DEFAULT '',
  closing_heading varchar(160) NOT NULL DEFAULT '',
  closing_text text NOT NULL DEFAULT '',
  footer_text varchar(160) NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE hero_slide (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  image varchar(255) NOT NULL DEFAULT '',
  image_width integer CHECK (image_width > 0),
  image_height integer CHECK (image_height > 0),
  bundled_image varchar(30) NOT NULL DEFAULT '',
  image_alt varchar(250) NOT NULL DEFAULT '',
  rights_confirmed boolean NOT NULL DEFAULT false,
  image_credit varchar(200) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hero_slide_visible_idx ON hero_slide (is_published, publish_at);

CREATE TABLE core_value (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX core_value_visible_idx ON core_value (is_published, publish_at);

CREATE TABLE process_step (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX process_step_visible_idx ON process_step (is_published, publish_at);

CREATE TABLE strength (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX strength_visible_idx ON strength (is_published, publish_at);

CREATE TABLE service (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  category varchar(12) NOT NULL DEFAULT '' CHECK (category IN ('Design', 'Review', 'Site')),
  brief text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX service_visible_idx ON service (is_published, publish_at);

CREATE TABLE service_image (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  service_id integer NOT NULL REFERENCES service (id) ON DELETE CASCADE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  image varchar(255) NOT NULL DEFAULT '',
  image_width integer CHECK (image_width > 0),
  image_height integer CHECK (image_height > 0),
  bundled_image varchar(30) NOT NULL DEFAULT '',
  image_alt varchar(250) NOT NULL DEFAULT '',
  rights_confirmed boolean NOT NULL DEFAULT false,
  image_credit varchar(200) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX service_image_visible_idx ON service_image (is_published, publish_at);
CREATE INDEX service_image_service_id_idx ON service_image (service_id);

CREATE TABLE project_category (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_category_visible_idx ON project_category (is_published, publish_at);

CREATE TABLE project (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  category_id integer REFERENCES project_category (id) ON DELETE RESTRICT,
  status varchar(12) NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'ongoing', 'completed')),
  location varchar(180) NOT NULL DEFAULT '' CHECK (location <> ''),
  year integer NOT NULL CHECK (year BETWEEN 1000 AND 9999),
  client_name varchar(180) NOT NULL DEFAULT '',
  client_permission boolean NOT NULL DEFAULT false,
  project_type varchar(120) NOT NULL DEFAULT '',
  design_scope text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_permission_requires_name CHECK (NOT client_permission OR client_name <> '')
);
CREATE INDEX project_visible_idx ON project (is_published, publish_at);
CREATE INDEX project_category_id_idx ON project (category_id);

CREATE TABLE project_image (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  project_id integer NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  image varchar(255) NOT NULL DEFAULT '',
  image_width integer CHECK (image_width > 0),
  image_height integer CHECK (image_height > 0),
  bundled_image varchar(30) NOT NULL DEFAULT '',
  image_alt varchar(250) NOT NULL DEFAULT '',
  rights_confirmed boolean NOT NULL DEFAULT false,
  image_credit varchar(200) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_image_visible_idx ON project_image (is_published, publish_at);
CREATE INDEX project_image_project_id_idx ON project_image (project_id);

CREATE TABLE department (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX department_visible_idx ON department (is_published, publish_at);

CREATE TABLE team_member (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  role varchar(150) NOT NULL DEFAULT '' CHECK (role <> ''),
  department_id integer NOT NULL REFERENCES department (id) ON DELETE RESTRICT,
  image varchar(255) NOT NULL DEFAULT '',
  image_width integer CHECK (image_width > 0),
  image_height integer CHECK (image_height > 0),
  bundled_image varchar(30) NOT NULL DEFAULT '',
  image_alt varchar(250) NOT NULL DEFAULT '',
  rights_confirmed boolean NOT NULL DEFAULT false,
  image_credit varchar(200) NOT NULL DEFAULT '',
  cutout boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_member_visible_idx ON team_member (is_published, publish_at);
CREATE INDEX team_member_department_id_idx ON team_member (department_id);

CREATE TABLE advisor (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  role varchar(150) NOT NULL DEFAULT '' CHECK (role <> ''),
  education text NOT NULL DEFAULT '',
  experience text NOT NULL DEFAULT '',
  specialization text NOT NULL DEFAULT '',
  training text NOT NULL DEFAULT '',
  memberships text NOT NULL DEFAULT '',
  image varchar(255) NOT NULL DEFAULT '',
  image_width integer CHECK (image_width > 0),
  image_height integer CHECK (image_height > 0),
  bundled_image varchar(30) NOT NULL DEFAULT '',
  image_alt varchar(250) NOT NULL DEFAULT '',
  rights_confirmed boolean NOT NULL DEFAULT false,
  image_credit varchar(200) NOT NULL DEFAULT '',
  cutout boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX advisor_visible_idx ON advisor (is_published, publish_at);

CREATE TABLE blog_category (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX blog_category_visible_idx ON blog_category (is_published, publish_at);

CREATE TABLE blog_tag (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX blog_tag_visible_idx ON blog_tag (is_published, publish_at);

CREATE TABLE article (
  id serial PRIMARY KEY,
  seed_key varchar(140) UNIQUE,
  title varchar(180) NOT NULL DEFAULT '' CHECK (title <> ''),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug <> ''),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published boolean NOT NULL DEFAULT false,
  publish_at timestamptz NOT NULL DEFAULT now(),
  seo_title varchar(150) NOT NULL DEFAULT '',
  meta_description varchar(320) NOT NULL DEFAULT '',
  category_id integer NOT NULL REFERENCES blog_category (id) ON DELETE RESTRICT,
  body text NOT NULL DEFAULT '',
  image varchar(255) NOT NULL DEFAULT '',
  image_width integer CHECK (image_width > 0),
  image_height integer CHECK (image_height > 0),
  bundled_image varchar(30) NOT NULL DEFAULT '',
  image_alt varchar(250) NOT NULL DEFAULT '',
  rights_confirmed boolean NOT NULL DEFAULT false,
  image_credit varchar(200) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX article_visible_idx ON article (is_published, publish_at);
CREATE INDEX article_category_id_idx ON article (category_id);

CREATE TABLE inquiry (
  id serial PRIMARY KEY,
  name varchar(80) NOT NULL DEFAULT '',
  email varchar(160) NOT NULL DEFAULT '',
  service_id integer REFERENCES service (id) ON DELETE SET NULL,
  message text NOT NULL CHECK (char_length(message) BETWEEN 10 AND 750),
  status varchar(12) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewing', 'closed')),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inquiry_status_idx ON inquiry (status, created_at DESC);
CREATE INDEX inquiry_unread_idx ON inquiry (is_read);
CREATE INDEX inquiry_service_id_idx ON inquiry (service_id);

CREATE TABLE consultation_request (
  id serial PRIMARY KEY,
  name varchar(80) NOT NULL DEFAULT '',
  email varchar(160) NOT NULL DEFAULT '',
  service_id integer REFERENCES service (id) ON DELETE SET NULL,
  message text NOT NULL CHECK (char_length(message) BETWEEN 10 AND 750),
  preferred_date date NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewing', 'closed')),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consultation_request_status_idx ON consultation_request (status, created_at DESC);
CREATE INDEX consultation_request_unread_idx ON consultation_request (is_read);
CREATE INDEX consultation_request_service_id_idx ON consultation_request (service_id);

CREATE TABLE project_service (
  project_id integer NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  service_id integer NOT NULL REFERENCES service (id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, service_id)
);
CREATE INDEX project_service_service_id_idx ON project_service (service_id);
CREATE TABLE article_tag (
  article_id integer NOT NULL REFERENCES article (id) ON DELETE CASCADE,
  tag_id integer NOT NULL REFERENCES blog_tag (id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, tag_id)
);
CREATE INDEX article_tag_tag_id_idx ON article_tag (tag_id);

-- Per-period counters that limit how often one address or email can send the forms.
CREATE TABLE submission_window (
  key varchar(64) PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0)
);
CREATE INDEX submission_window_expires_idx ON submission_window (expires_at);

CREATE TABLE admin_user (
  id serial PRIMARY KEY,
  username varchar(150) NOT NULL UNIQUE CHECK (username <> ''),
  password_hash varchar(255) NOT NULL,
  email varchar(254) NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  last_login timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE login_attempt (
  key varchar(64) PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0
);

CREATE TABLE web_session (
  sid varchar(255) PRIMARY KEY,
  sess text NOT NULL,
  expire timestamptz NOT NULL
);
CREATE INDEX web_session_expire_idx ON web_session (expire);
