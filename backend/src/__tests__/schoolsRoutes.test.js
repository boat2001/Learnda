const express = require('express');
const request = require('supertest');
const schoolsRoutes = require('../routes/schools');
const directory = require('../services/schoolDirectory');

const app = express();
app.use('/api/schools', schoolsRoutes);

describe('school directory', () => {
  it('finds well-known schools by partial name', async () => {
    const response = await request(app).get('/api/schools/search').query({ q: 'mfantsip' });
    expect(response.status).toBe(200);
    expect(response.body.data.schools[0].name).toMatch(/Mfantsipim/);
    expect(response.body.data.schools[0].region).toBe('Central');
    expect(response.headers['cache-control']).toMatch(/max-age/);
  });

  it('treats M/A, MA, apostrophes and full words alike', () => {
    expect(directory.searchSchools({ q: 'presbyterian osu' }).map((s) => s.name).join()).toMatch(/Presby/);
    expect(directory.searchSchools({ q: 'st johns' }).length).toBeGreaterThan(0);
  });

  it('filters by region and ranks the learner stage first', () => {
    const results = directory.searchSchools({ q: 'senior high', region: 'Volta', levelGroup: 'SHS' });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((school) => school.region === 'Volta')).toBe(true);
    expect(results[0].levels).toContain('SHS');
  });

  it('never exposes internal fields', () => {
    const [school] = directory.searchSchools({ q: 'academy' });
    expect(Object.keys(school).sort()).toEqual(['district', 'id', 'levels', 'name', 'ownership', 'region', 'town']);
  });

  it('needs two characters and rejects overlong queries', async () => {
    expect(directory.searchSchools({ q: 'a' })).toEqual([]);
    const response = await request(app).get('/api/schools/search').query({ q: 'x'.repeat(121) });
    expect(response.status).toBe(400);
  });

  it('lists regions with their districts', async () => {
    const response = await request(app).get('/api/schools/regions');
    expect(response.body.data.regions).toHaveLength(16);
    expect(response.body.data.total).toBe(directory.total);
  });
});
