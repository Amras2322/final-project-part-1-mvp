const request = require('supertest');
const app = require('../src/app');
const {
  resetDatabase, makeUser, makeGame, makeSession, closeDatabase,
} = require('./helpers');

let catan;
let azul;

beforeAll(async () => {
  await resetDatabase();
  const logger = await makeUser();
  catan = await makeGame();
  azul = await makeGame({ title: 'Azul', min_players: 2, max_players: 4 });
  // Catan has a recorded play, so tests cannot delete it.
  await makeSession(catan, logger);
});

afterAll(closeDatabase);

describe('GET /api/games', () => {
  test('lists all games', async () => {
    const res = await request(app).get('/api/games').expect(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((g) => g.title)).toContain('Catan');
  });

  test('gets one game by id', async () => {
    const res = await request(app).get(`/api/games/${catan.id}`).expect(200);
    expect(res.body.title).toBe('Catan');
    expect(res.body.min_players).toBe(3);
  });

  test('returns 404 for a missing game', async () => {
    const res = await request(app).get('/api/games/9999').expect(404);
    expect(res.body.error).toMatch(/not found/i);
  });

  test('returns 400 for an invalid id', async () => {
    await request(app).get('/api/games/abc').expect(400);
  });
});

describe('POST /api/games', () => {
  test('creates a game and returns 201', async () => {
    const res = await request(app)
      .post('/api/games')
      .send({
        title: 'Wingspan', publisher: 'Stonemaier Games', min_players: 1, max_players: 5,
      })
      .expect(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.title).toBe('Wingspan');
    expect(res.body.is_cooperative).toBe(false);
  });

  test('rejects max_players below min_players with 400', async () => {
    const res = await request(app)
      .post('/api/games')
      .send({ title: 'Broken', min_players: 5, max_players: 2 })
      .expect(400);
    expect(res.body.error).toMatch(/maximum players/i);
  });

  test('rejects a non-integer player count with 400', async () => {
    const res = await request(app)
      .post('/api/games')
      .send({ title: 'Fractional', min_players: 2.7, max_players: 4 })
      .expect(400);
    expect(res.body.error).toMatch(/whole number/i);
  });

  test('rejects a non-boolean is_cooperative with 400', async () => {
    const res = await request(app)
      .post('/api/games')
      .send({
        title: 'BadCoop', min_players: 1, max_players: 2, is_cooperative: 'yes',
      })
      .expect(400);
    expect(res.body.error).toMatch(/true or false/i);
  });

  test('rejects a duplicate title with 409', async () => {
    await request(app)
      .post('/api/games')
      .send({ title: 'Catan', min_players: 3, max_players: 4 })
      .expect(409);
  });

  test('rejects missing required fields with 400', async () => {
    const res = await request(app).post('/api/games').send({}).expect(400);
    expect(res.body.error).toMatch(/title/i);
  });
});

describe('PATCH /api/games/:id', () => {
  test('updates one field and keeps the others', async () => {
    const res = await request(app)
      .patch(`/api/games/${azul.id}`)
      .send({ publisher: 'Next Move Games' })
      .expect(200);
    expect(res.body.publisher).toBe('Next Move Games');
    expect(res.body.title).toBe('Azul');
  });

  test('returns 404 for a missing game', async () => {
    await request(app).patch('/api/games/9999').send({ publisher: 'X' }).expect(404);
  });
});

describe('PUT /api/games/:id', () => {
  test('requires a title', async () => {
    const res = await request(app)
      .put(`/api/games/${azul.id}`)
      .send({ publisher: 'Only Publisher' })
      .expect(400);
    expect(res.body.error).toMatch(/title is required/i);
  });

  test('requires both player counts', async () => {
    const res = await request(app)
      .put(`/api/games/${azul.id}`)
      .send({ title: 'Azul' })
      .expect(400);
    expect(res.body.error).toMatch(/min_players and max_players are required/i);
  });

  test('replaces the game and clears omitted fields', async () => {
    const res = await request(app)
      .put(`/api/games/${azul.id}`)
      .send({ title: 'Azul', min_players: 2, max_players: 4 })
      .expect(200);
    expect(res.body.publisher).toBeNull();
    expect(res.body.is_cooperative).toBe(false);
  });

  test('returns 404 for a missing game', async () => {
    await request(app)
      .put('/api/games/9999')
      .send({ title: 'Ghost', min_players: 2, max_players: 4 })
      .expect(404);
  });
});

describe('DELETE /api/games/:id', () => {
  test('returns 409 when plays use the game', async () => {
    const res = await request(app).delete(`/api/games/${catan.id}`).expect(409);
    expect(res.body.error).toMatch(/play sessions/i);
  });

  test('deletes a game with no plays and returns 204', async () => {
    await request(app).delete(`/api/games/${azul.id}`).expect(204);
    await request(app).get(`/api/games/${azul.id}`).expect(404);
  });
});
