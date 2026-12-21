const request = require('supertest');
const app = require('../src/app');
const { resetDatabase, closeDatabase } = require('./helpers');

beforeAll(resetDatabase);
afterAll(closeDatabase);

describe('GET /api/health', () => {
  test('answers without a token and without the database', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('App-level middleware and errors', () => {
  test('returns JSON 404 for an unknown route', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body.error).toMatch(/not found/i);
  });

  test('returns JSON 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/games')
      .set('Content-Type', 'application/json')
      .send('{"title": oops')
      .expect(400);
    expect(res.body.error).toMatch(/malformed json/i);
  });

  test('returns JSON content type on errors, never HTML', async () => {
    const res = await request(app).get('/api/games/9999').expect(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });
});
