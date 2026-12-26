'use strict';
// The contact and consultation forms. Markup and messages match the Django forms, so the
// existing styles and script keep working.

const { esc } = require('./render');

const REQUIRED = 'This field is required.';
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

// Today's calendar date in Bangladesh, as YYYY-MM-DD.
function todayInDhaka(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const FIELDS = [
  { name: 'name', words: 'field_name', label: 'Your name', required: true, max: 80, kind: 'text', autocomplete: 'name' },
  { name: 'email', words: 'field_email', label: 'Email address', required: true, max: 160, kind: 'email', autocomplete: 'email' },
  { name: 'service', words: 'field_service', label: 'Service', required: false, kind: 'select' },
  { name: 'message', words: 'field_message', helpWords: 'field_message_help', label: 'Project brief', required: true, max: 750, min: 10, kind: 'textarea', help: '10–750 characters. Leave out private records and documents.' },
  { name: 'preferred_date', words: 'field_date', helpWords: 'field_date_help', label: 'Preferred date', required: true, kind: 'date', help: 'Bangladesh time. Dates are subject to confirmation.', consultationOnly: true },
];

// Check posted values. Returns { data, errors, nonField }.
function validate(body, services, consultation) {
  const fields = FIELDS.filter((f) => consultation || !f.consultationOnly);
  const data = {};
  const errors = {};
  for (const field of fields) {
    const raw = typeof body[field.name] === 'string' ? body[field.name] : '';
    const value = raw.trim();
    data[field.name] = value;
    if (!value) {
      if (field.required) errors[field.name] = REQUIRED;
      continue;
    }
    if (field.max && value.length > field.max) {
      errors[field.name] = `Ensure this value has at most ${field.max} characters (it has ${value.length}).`;
    } else if (field.min && value.length < field.min) {
      errors[field.name] = `Ensure this value has at least ${field.min} characters (it has ${value.length}).`;
    } else if (field.kind === 'email' && !EMAIL.test(value)) {
      errors[field.name] = 'Enter a valid email address.';
    } else if (field.kind === 'select' && !services.some((s) => s.slug === value)) {
      errors[field.name] = 'Select a valid choice. That choice is not one of the available choices.';
    } else if (field.kind === 'date') {
      if (!validDate(value)) errors[field.name] = 'Enter a valid date.';
      else if (value < todayInDhaka()) errors[field.name] = 'Choose today or a later date.';
    }
  }
  const nonField = [];
  const honeypot = typeof body.website === 'string' && body.website.trim();
  if (honeypot || (data.message || '').toLowerCase().split('://').length - 1 > 3) {
    nonField.push('Please remove links and try again.');
  }
  return { data, errors, nonField };
}

function widget(field, value, error, services, w = {}) {
  const id = `id_${field.name}`;
  const described = [field.help ? `${id}_helptext` : '', error ? `${id}_error` : ''].filter(Boolean).join(' ');
  const aria = `${error ? ' aria-invalid="true"' : ''}${described ? ` aria-describedby="${described}"` : ''}`;
  const required = field.required ? ' required' : '';
  if (field.kind === 'select') {
    const options = [['', w.field_service_empty || 'General enquiry'], ...services.map((s) => [s.slug, s.title])]
      .map(([key, label]) => `  <option value="${esc(key)}"${key === (value || '') ? ' selected' : ''}>${esc(label)}</option>`)
      .join('\n\n');
    return `<select name="${field.name}"${aria} id="${id}">\n${options}\n\n</select>`;
  }
  if (field.kind === 'textarea') {
    return `<textarea name="${field.name}" cols="40" rows="5" minlength="${field.min}" maxlength="${field.max}"${required}${aria} id="${id}">\n${esc(value)}</textarea>`;
  }
  const valueAttr = value ? ` value="${esc(value)}"` : '';
  const extra = field.kind === 'date' ? '' : ` autocomplete="${field.autocomplete}" maxlength="${field.max}"`;
  return `<input type="${field.kind}" name="${field.name}"${valueAttr}${extra}${required}${aria} id="${id}">`;
}

// Everything the contact template needs to draw the form.
function present({ data = {}, errors = {}, nonField = [] }, services, consultation, w = {}) {
  const fields = FIELDS.filter((f) => consultation || !f.consultationOnly).map((field) => {
    const error = errors[field.name];
    const help = (field.helpWords && w[field.helpWords]) || field.help || '';
    return {
      name: field.name,
      label: w[field.words] || field.label,
      required: field.required,
      help,
      id: `id_${field.name}`,
      error: error || '',
      widget: widget({ ...field, help }, data[field.name] || '', error, services, w),
      errorList: error ? `<ul class="errorlist" id="id_${field.name}_error"><li>${esc(error)}</li></ul>` : '',
    };
  });
  return {
    fields,
    hasErrors: nonField.length > 0 || Object.keys(errors).length > 0,
    nonField: nonField.length ? `<ul class="errorlist nonfield">${nonField.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : '',
    service: data.service || '',
  };
}

module.exports = { validate, present, todayInDhaka };
