'use strict';
// Built-in pictures shipped in public/images, with their sizes. Same set as the Django site.

// single: one file in images/people. photo: a normal photo with its background (not a
// cut-out portrait), so it is cropped into a frame instead of standing out of the card.
function image(key, width, height, alt, caption, single = false, photo = false) {
  return {
    key, width, height, alt, caption, single, photo,
    get src() { return single ? `images/people/${key}.webp` : `images/${key}-${width}.webp`; },
    get medium() { return `images/${key}-1024.webp`; },
    get small() { return `images/${key}-640.webp`; },
    get preview() { return PROPOSAL_KEYS.has(key) ? `images/${key}-560.webp` : `images/${key}-640.webp`; },
  };
}

const STUDIES = [
  image('dusk', 1672, 941, 'A concrete gallery at dusk', 'Concrete at dusk'),
  image('court', 1672, 941, 'Light through a brick screen', 'Courtyard light'),
  image('concrete', 1774, 887, 'Concrete fins in sunlight', 'Façade rhythm'),
];

// Linework traced from each built-in study, the same size as its largest file.
const DRAWINGS = Object.fromEntries(STUDIES.map((s) => [s.key, [s.width, s.height]]));

const PROPOSALS = [
  image('p5', 1280, 1600, 'Proposed building seen from the corner', 'Corner view'),
  image('p1', 1395, 1600, 'Proposed building from the front', 'Front elevation'),
  image('p2', 1600, 1573, 'Aerial view of the proposal', 'Aerial view'),
  image('p3', 1600, 900, 'Roof-level view of the proposal', 'Roof level'),
  image('p4', 1600, 900, 'Street view of the proposed entrance', 'Street entrance'),
];
const PROPOSAL_KEYS = new Set(PROPOSALS.map((p) => p.key));

const PORTRAITS = [
  ['nazmul-shakib', 'Md.Nazmul Shakib', 960, 1200],
  ['shariful-badhon', 'Shariful Islam Badhon', 480, 600],
  ['hossain-ridoy', 'Nur Hossain Ridoy', 480, 600],
  ['shakib-hossen', 'Md. Shakib Hossen', 480, 600],
  ['safi-rayhan', 'Gazi Md. Safi Rayhan', 480, 600],
  ['muzahidur-rashid', 'Muzahidur Rashid', 480, 600],
  ['tofayel-ahmed', 'Md Tofayel Ahmed', 480, 600],
  ['shahoriar-kobir', 'Md Shahoriar kobir', 480, 600],
  ['sharifullah-ahmed', 'Sharifullah Ahmed', 538, 818],
].map(([key, name, w, h]) => image(key, w, h, `Portrait of ${name}`, `Portrait, ${name}`, true));

// Supplied by the owner in December 2026: the advisor at his desk (cropped from 1024 x 461).
const PHOTOS = [
  image('sharifullah-ahmed-office', 520, 452, 'Sharifullah Ahmed at his office desk', 'Sharifullah Ahmed, office photo', true, true),
];

const ASSETS = Object.fromEntries([...STUDIES, ...PROPOSALS, ...PORTRAITS, ...PHOTOS].map((a) => [a.key, a]));

module.exports = { ASSETS, DRAWINGS, STUDIES };
