// Public school suggestions for the school picker. Read-only, no sign-in:
// guests choose a school before they have an account.
const express = require('express');
const directory = require('../services/schoolDirectory');

const router = express.Router();

// The directory only changes with a deploy, so browsers and Vercel's edge may
// keep answers for a day.
const cacheForADay = (res) => res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');

router.get('/search', (req, res) => {
  const { q = '', region = '', district = '', level = '', limit } = req.query;
  if (typeof q !== 'string' || q.length > 120) {
    return res.status(400).json({ success: false, message: 'Type up to 120 characters.' });
  }
  cacheForADay(res);
  return res.json({
    success: true,
    data: {
      schools: directory.searchSchools({ q, region, district, levelGroup: level, limit }),
      attribution: directory.attribution,
    },
  });
});

router.get('/regions', (req, res) => {
  cacheForADay(res);
  res.json({ success: true, data: { regions: directory.regions, total: directory.total } });
});

router.get('/:id', (req, res) => {
  const school = directory.getSchool(req.params.id);
  if (!school) return res.status(404).json({ success: false, message: 'School not found.' });
  cacheForADay(res);
  return res.json({ success: true, data: { school } });
});

module.exports = router;
