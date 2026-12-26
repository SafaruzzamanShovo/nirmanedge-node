'use strict';
// One description per kind of record. The database migration, the admin forms and
// validation all follow these definitions, so a field is declared in one place.

const { ASSETS } = require('./images');

const t = (name, label, help = '', extra = {}) => ({ name, label, help, ...extra });
// A label with optional help, given as [label] or [label, help].
const named = (name, pair, extra) => t(name, pair[0], pair[1] || '', extra);

// Fields every editable record has. Field names match the Django site.
const content = (labels = {}) => [
  named('title', labels.title || ['Title'], { type: 'text', max: 180, required: true, list: true }),
  t('slug', 'Web address name', 'The last part of the page address. It is filled in for you. Keep it the same once the page is public, so old links still work.', { type: 'slug', max: 180 }),
  named('description', labels.description || ['Text'], { type: 'textarea' }),
  named('position', labels.position || ['Order', 'Lower numbers show first.'], { type: 'int', min: 0, list: true }),
  t('is_published', 'Show on website', 'Untick to hide this without deleting it.', { type: 'bool', list: true }),
  t('publish_at', 'Show from', 'Bangladesh time. A future time keeps this hidden until then.', { type: 'datetime' }),
  t('seo_title', 'Title in Google', 'Optional. The page title is used if this is empty.', { type: 'text', max: 150, group: 'Google' }),
  t('meta_description', 'Text in Google', 'Optional. One or two sentences.', { type: 'text', max: 320, group: 'Google' }),
];

const picture = (labels = {}) => [
  named('image', labels.image || ['Upload a photo', 'JPG, PNG or WebP, up to 8 MB.'], { type: 'image', group: 'Photo' }),
  t('bundled_image', 'Or use a built-in picture', 'Used only when no photo is uploaded.', {
    type: 'select', max: 30, group: 'Photo',
    choices: [['', '—'], ...Object.values(ASSETS).map((a) => [a.key, a.caption])],
  }),
  t('image_alt', 'Describe the photo', 'A few words for visitors who cannot see it, and for Google. If you leave this empty, the title is used.', { type: 'text', max: 250, group: 'Photo' }),
  t('rights_confirmed', 'We have permission to use this photo', 'Needed before the photo can show.', { type: 'bool', group: 'Photo' }),
  t('image_credit', 'Photo credit', 'Optional. Shown on the photo.', { type: 'text', max: 200, group: 'Photo' }),
];

const lines = (name, label, help = 'One on each line.') => t(name, label, help, { type: 'textarea' });

// Short lists of names. They have no page of their own and are always in use.
const label = (name, labelText, help, max = 60) => t(name, labelText, help, { type: 'text', max, required: true, list: true });
const slugField = (help) => t('slug', 'Web address name', help, { type: 'slug', max: 180 });
const order = t('position', 'Order', 'Lower numbers show first.', { type: 'int', min: 0, list: true });

const MODELS = {
  site_settings: {
    title: 'Contact details and texts', singular: 'site settings', singleton: true,
    fields: [
      t('title', 'Full company name', '', { type: 'text', max: 180, required: true, group: 'Company name and Google' }),
      t('brand', 'Short name', 'Shown beside the logo.', { type: 'text', max: 60, required: true, group: 'Company name and Google' }),
      t('subtitle', 'Line under the name', '', { type: 'text', max: 100, required: true, group: 'Company name and Google' }),
      t('meta_description', 'Text in Google', 'Optional. One or two sentences.', { type: 'text', max: 320, group: 'Company name and Google' }),
      t('phones', 'Phone numbers', 'One number on each line. The first is the main number.', { type: 'textarea', required: true, phones: true, group: 'Phone, WhatsApp and address' }),
      t('whatsapp', 'WhatsApp link', 'https://wa.me/ and then the number with 880 and no + or spaces, such as https://wa.me/8801712345678. All WhatsApp buttons use it.', { type: 'text', max: 200, required: true, pattern: '^https://wa\\.me/\\d+$', patternMessage: 'Use https://wa.me/ followed by digits only.', group: 'Phone, WhatsApp and address' }),
      t('email', 'Email', '', { type: 'email', max: 254, required: true, group: 'Phone, WhatsApp and address' }),
      t('address', 'Office address', '', { type: 'text', max: 250, required: true, group: 'Phone, WhatsApp and address' }),
      t('location', 'City and country', 'Shown above the big headline.', { type: 'text', max: 120, required: true, group: 'Homepage, top' }),
      t('headline', 'Big headline, first line', '', { type: 'text', max: 90, required: true, group: 'Homepage, top' }),
      t('emphasis', 'Big headline, second line', 'The blue dot is added for you.', { type: 'text', max: 90, required: true, group: 'Homepage, top' }),
      t('hero_text', 'Text under the headline', '', { type: 'textarea', group: 'Homepage, top' }),
      t('practice_title', 'Heading on the night photo', '', { type: 'text', max: 180, required: true, group: 'Homepage, top' }),
      t('practice_text', 'Text on the night photo', '', { type: 'textarea', required: true, group: 'Homepage, top' }),
      t('services_heading', 'Heading above the services', '', { type: 'text', max: 120, group: 'Homepage, section headings' }),
      t('values_heading', 'Heading above the principles', '', { type: 'text', max: 120, group: 'Homepage, section headings' }),
      t('team_heading', 'Heading above the team', '', { type: 'text', max: 120, group: 'Homepage, section headings' }),
      t('strengths_heading', 'Heading above the client reasons', 'Also the Why us page title.', { type: 'text', max: 120, group: 'Homepage, section headings' }),
      t('articles_heading', 'Heading above the blog articles', '', { type: 'text', max: 120, group: 'Homepage, section headings' }),
      t('description', 'Company in one sentence', 'Shown at the top of the About page.', { type: 'textarea', group: 'About page' }),
      t('about_heading', 'About page heading', '', { type: 'text', max: 160, group: 'About page' }),
      t('about_text', 'About page text', 'Leave an empty line between paragraphs.', { type: 'textarea', group: 'About page' }),
      t('services_intro', 'Services page introduction', '', { type: 'textarea', group: 'Other pages' }),
      t('team_intro', 'Team page introduction', '', { type: 'textarea', group: 'Other pages' }),
      t('why_intro', 'Why us page introduction', '', { type: 'textarea', group: 'Other pages' }),
      t('process_heading', 'Heading above the process steps', 'On the Why us page.', { type: 'text', max: 120, group: 'Other pages' }),
      t('blog_intro', 'Blog page introduction', '', { type: 'text', max: 250, group: 'Other pages' }),
      t('contact_heading', 'Contact page title', '', { type: 'text', max: 100, group: 'Contact page' }),
      t('contact_intro', 'Contact page introduction', 'Also used on the consultation page.', { type: 'text', max: 200, group: 'Contact page' }),
      t('whatsapp_heading', 'WhatsApp box heading', 'On the contact and consultation pages.', { type: 'text', max: 100, group: 'Contact page' }),
      t('whatsapp_text', 'WhatsApp box text', '', { type: 'text', max: 200, group: 'Contact page' }),
      t('closing_heading', 'Heading at the bottom of every page', '', { type: 'text', max: 160, group: 'Bottom of every page' }),
      t('closing_text', 'Text at the bottom of every page', '', { type: 'textarea', group: 'Bottom of every page' }),
      t('footer_text', 'Line under the logo in the footer', '', { type: 'text', max: 160, group: 'Bottom of every page' }),
    ],
  },
  hero_slide: {
    title: 'Homepage pictures', singular: 'homepage picture', imageRequired: true,
    fields: [...content({ title: ['Name of the picture', 'Shown as its caption.'], position: ['Order', 'The first picture leads the homepage.'] }), ...picture()],
  },
  core_value: { title: 'Principles', singular: 'principle', fields: content({ title: ['Principle'] }) },
  process_step: { title: 'How a project takes shape', singular: 'step', fields: content({ title: ['Step'] }) },
  strength: { title: 'Client reasons', singular: 'reason', fields: content({ title: ['Reason'] }) },
  service: {
    title: 'Services', singular: 'service', page: (r) => `/services/${r.slug}`,
    fields: [
      ...content({ title: ['Service name'], description: ['Short description'] }),
      t('group_id', 'Group', 'Used by the buttons on the Services page. Edit the groups under Service groups.', { type: 'fk', ref: 'service_group', required: true, list: true, onDelete: 'restrict' }),
      t('brief', 'What the client should prepare', '', { type: 'textarea', required: true }),
    ],
    children: { model: 'service_image', key: 'service_id', label: 'Photos' },
  },
  service_image: {
    title: 'Service photos', singular: 'service photo', imageRequired: true,
    fields: [
      t('service_id', 'Service', '', { type: 'fk', ref: 'service', required: true, list: true, onDelete: 'cascade' }),
      ...content({ title: ['Caption'] }), ...picture(),
    ],
  },
  service_group: {
    title: 'Service groups', singular: 'service group', protectedBy: [['service', 'group_id', 'services']],
    fields: [
      label('title', 'Group name', 'Shown above the service name on its page, such as Design.'),
      slugField('Filled in for you.'),
      label('button_label', 'Button on the Services page', 'Such as Planning a building.', 80),
      t('description', 'Text shown when the button is chosen', '', { type: 'textarea' }),
      order,
    ],
  },
  project_stage: {
    title: 'Project stages', singular: 'project stage', protectedBy: [['project', 'stage_id', 'projects']],
    fields: [
      label('title', 'Stage name', 'Such as Proposed, Ongoing or Completed.'),
      slugField('Used in the filter on the Projects page. Filled in for you.'),
      label('button_label', 'Button under each project', 'Such as View proposal or View project.', 80),
      order,
    ],
  },
  project_category: { title: 'Building types', singular: 'building type', fields: content(), protectedBy: [['project', 'category_id', 'projects']] },
  project: {
    title: 'Projects', singular: 'project', page: (r) => `/project/${r.slug}`,
    fields: [
      ...content({ title: ['Project name'], description: ['Short description'] }),
      t('category_id', 'Type of building', '', { type: 'fk', ref: 'project_category', onDelete: 'restrict', list: true }),
      t('stage_id', 'Stage', 'Edit the stages under Project stages.', { type: 'fk', ref: 'project_stage', required: true, list: true, onDelete: 'restrict' }),
      t('location', 'Location', '', { type: 'text', max: 180, required: true }),
      t('year', 'Year', '', { type: 'int', min: 1000, maxValue: 9999, required: true, list: true }),
      t('client_name', 'Client name', 'Stays private unless the next box is ticked.', { type: 'text', max: 180 }),
      t('client_permission', 'The client agreed to show their name', '', { type: 'bool' }),
      t('project_type', 'More about the type', 'Optional.', { type: 'text', max: 120 }),
      t('design_scope', 'What we designed', 'Optional.', { type: 'textarea' }),
      t('services', 'Services used', 'Optional.', { type: 'm2m', ref: 'service', through: 'project_service', own: 'project_id', other: 'service_id' }),
    ],
    children: { model: 'project_image', key: 'project_id', label: 'Photos', bulk: true },
  },
  project_image: {
    title: 'Project photos', singular: 'project photo', imageRequired: true,
    fields: [
      t('project_id', 'Project', '', { type: 'fk', ref: 'project', required: true, list: true, onDelete: 'cascade' }),
      ...content({ title: ['Caption', 'Such as Front view or Roof garden.'] }), ...picture(),
    ],
  },
  department: { title: 'Departments', singular: 'department', fields: content({ title: ['Department name'] }), protectedBy: [['team_member', 'department_id', 'team members']] },
  team_member: {
    title: 'Team members', singular: 'team member', person: true,
    fields: [
      ...content({ title: ['Full name'], description: ['Qualification', 'Such as B.Sc. in Civil Engineering, BUET.'] }),
      t('role', 'Job title', '', { type: 'text', max: 150, required: true, list: true }),
      t('department_id', 'Department', '', { type: 'fk', ref: 'department', required: true, list: true, onDelete: 'restrict' }),
      ...picture({ image: ['Upload a photo', 'Best with a plain white or see-through background and the face in the middle.'] }),
      t('cutout', 'Photo has a plain white or see-through background', 'Tick this so the photo blends into the light blue tile like the others.', { type: 'bool', group: 'Photo' }),
    ],
  },
  advisor: {
    title: 'Advisors', singular: 'advisor', person: true, page: () => '/advisor',
    fields: [
      ...content({ title: ['Full name'], description: ['Short introduction'] }),
      t('role', 'Job title', '', { type: 'text', max: 150, required: true, list: true }),
      lines('education', 'Education'),
      lines('experience', 'Project experience', 'One on each line. The homepage shows these.'),
      lines('specialization', 'Specialization'),
      lines('training', 'Training'),
      lines('memberships', 'Memberships'),
      ...picture({ image: ['Upload a photo', 'A PNG with the background removed rises out of the card. Other photos show as a normal picture.'] }),
      t('cutout', 'Photo has a see-through background', 'Tick this for a PNG with the background removed.', { type: 'bool', group: 'Photo' }),
    ],
  },
  blog_category: { title: 'Blog categories', singular: 'blog category', fields: content(), protectedBy: [['article', 'category_id', 'articles']] },
  blog_tag: { title: 'Tags', singular: 'tag', fields: content() },
  article: {
    title: 'Articles', singular: 'article', page: (r) => `/blog/${r.slug}`,
    fields: [
      ...content({ description: ['Short summary'] }),
      t('category_id', 'Category', '', { type: 'fk', ref: 'blog_category', required: true, list: true, onDelete: 'restrict' }),
      t('body', 'Article', 'Write a heading on one line and its paragraph on the next line. Leave an empty line before the next heading.', { type: 'textarea', required: true, rows: 16 }),
      t('tags', 'Tags', 'Optional.', { type: 'm2m', ref: 'blog_tag', through: 'article_tag', own: 'article_id', other: 'tag_id' }),
      ...picture(),
    ],
  },
};

// Messages from the website. Staff read and file them but never write them.
const STATUS = [['new', 'New'], ['reviewing', 'Reviewing'], ['closed', 'Closed']];
const submission = (extra = []) => [
  t('name', 'Name', '', { type: 'text', max: 80, readonly: true, list: true }),
  t('email', 'Email', '', { type: 'email', max: 160, readonly: true, list: true }),
  t('service_id', 'Service', '', { type: 'fk', ref: 'service', readonly: true, onDelete: 'set null' }),
  t('message', 'Message', '', { type: 'textarea', readonly: true }),
  ...extra,
  t('status', 'Status', '', { type: 'select', max: 12, choices: STATUS, list: true, default: 'new' }),
  t('is_read', 'Read', '', { type: 'bool', list: true }),
];
const INBOX = {
  inquiry: { title: 'Messages', singular: 'message', inbox: true, fields: submission() },
  consultation_request: {
    title: 'Consultations', singular: 'consultation request', inbox: true,
    fields: submission([t('preferred_date', 'Preferred date', '', { type: 'date', readonly: true, list: true })]),
  },
};

Object.assign(MODELS, INBOX);
for (const [key, model] of Object.entries(MODELS)) {
  model.key = key;
  model.content = !model.inbox;
  model.illustrated = model.fields.some((f) => f.name === 'image');
  model.byName = Object.fromEntries(model.fields.map((f) => [f.name, f]));
}

// The admin menu, in the order and groups of the Django admin.
const MENU = [
  ['Inbox', ['inquiry', 'consultation_request']],
  ['Portfolio', ['project', 'project_image', 'project_category', 'project_stage']],
  ['Practice', ['service', 'service_image', 'service_group', 'team_member', 'department', 'advisor']],
  ['Website', ['site_settings', 'hero_slide', 'core_value', 'process_step', 'strength']],
  ['Blog', ['article', 'blog_category', 'blog_tag']],
];

module.exports = { MODELS, MENU, STATUS };
