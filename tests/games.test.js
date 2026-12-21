const request = require('supertest');
const app = require('../src/app');
const {
  resetDatabase, makeUser, makeGame, makeSession, tokenFor, auth, closeDatabase,
} = require('./helpers');

let admin;
let player;
let adminToken;
let playerToken;
let catan;
let azul;

beforeAll(async () => {
  await resetDatabase();
  admin = await makeUser({ username: 'admin', display_name: 'Admin', role: 'admin' });
  player = await makeUser({ username: 'player', display_name: 'Player' });
  adminToken = tokenFor(admin);
  playerToken = tokenFor(player);

  catan = await makeGame();
  azul = await makeGame({
    title: 'Azul', publisher: 'Next Move Games', min_players: 2, max_players: 4,
  });
  await makeGame({
    title: 'Pandemic', publisher: 'Z-Man Games', min_players: 2, max_players: 4, is_cooperative: true,
  });
  // Catan has a recorded play, so tests cannot delete it.
  await makeSession(catan, admin);
});

afterAll(closeDatabase);

describe('GET /api/games — public reads', () => {
  test('lists games without a token', async () => {
    const res = await request(app).get('/api/games').expect(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.pagination.total).toBe(3);
    expect(res.body.data.map((g) => g.title)).toContain('Catan');
  });

  test('gets one game by id', async () => {
    const res = await request(app).get(`/api/games/${catan.id}`).expect(200);
    expect(res.body.title).toBe('Catan');
  });

  test('returns 404 for a missing game', async () => {
    await request(app).get('/api/games/9999').expect(404);
  });

  test('returns 400 for a bad id', async () => {
    await request(app).get('/api/games/abc').expect(400);
  });

  test('paginates with page and limit', async () => {
    const res = await request(app).get('/api/games?page=2&limit=2').expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toMatchObject({
      page: 2, limit: 2, count: 1, total: 3, totalPages: 2,
    });
  });

  test('rejects an out-of-range limit and a bad page', async () => {
    await request(app).get('/api/games?limit=500').expect(400);
    await request(app).get('/api/games?page=abc').expect(400);
  });

  test('searches titles and publishers', async () => {
    const byTitle = await request(app).get('/api/games?search=azu').expect(200);
    expect(byTitle.body.data).toHaveLength(1);
    expect(byTitle.body.data[0].title).toBe('Azul');

    const byPublisher = await request(app).get('/api/games?search=z-man').expect(200);
    expect(byPublisher.body.data[0].title).toBe('Pandemic');
  });

  test('filters by cooperative flag and player count', async () => {
    const coop = await request(app).get('/api/games?cooperative=true').expect(200);
    expect(coop.body.data.map((g) => g.title)).toEqual(['Pandemic']);

    const five = await request(app).get('/api/games?players=5').expect(200);
    expect(five.body.data).toHaveLength(0);
  });

  test('rejects an invalid cooperative filter', async () => {
    await request(app).get('/api/games?cooperative=maybe').expect(400);
  });

  test('lists the plays recorded for one game', async () => {
    const res = await request(app).get(`/api/games/${catan.id}/plays`).expect(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0].game_id).toBe(catan.id);
  });

  test('returns 404 for the plays of a missing game', async () => {
    await request(app).get('/api/games/9999/plays').expect(404);
  });
});

describe('POST /api/games — admin only', () => {
  const valid = {
    title: 'Wingspan', publisher: 'Stonemaier Games', min_players: 1, max_players: 5,
  };

  test('returns 401 without a token', async () => {
    await request(app).post('/api/games').send(valid).expect(401);
  });

  test('returns 403 for a normal user', async () => {
    const res = await request(app)
      .post('/api/games')
      .set(auth(playerToken))
      .send(valid)
      .expect(403);
    expect(res.body.error).toMatch(/admin/i);
  });

  test('creates a game as an admin', async () => {
    const res = await request(app)
      .post('/api/games')
      .set(auth(adminToken))
      .send(valid)
      .expect(201);
    expect(res.body.title).toBe('Wingspan');
  });

  test('rejects a missing title', async () => {
    await request(app)
      .post('/api/games')
      .set(auth(adminToken))
      .send({ ...valid, title: '' })
      .expect(400);
  });

  test('rejects max_players below min_players', async () => {
    await request(app)
      .post('/api/games')
      .set(auth(adminToken))
      .send({ ...valid, title: 'Broken', min_players: 4, max_players: 2 })
      .expect(400);
  });

  test('rejects a duplicate title with 409', async () => {
    await request(app)
      .post('/api/games')
      .set(auth(adminToken))
      .send(valid)
      .expect(409);
  });
});

describe('PATCH /api/games/:id — admin only, partial', () => {
  test('returns 403 for a normal user', async () => {
    await request(app)
      .patch(`/api/games/${azul.id}`)
      .set(auth(playerToken))
      .send({ publisher: 'Hijack' })
      .expect(403);
  });

  test('changes one field and keeps the others', async () => {
    const res = await request(app)
      .patch(`/api/games/${azul.id}`)
      .set(auth(adminToken))
      .send({ publisher: 'Updated Publisher' })
      .expect(200);
    expect(res.body.publisher).toBe('Updated Publisher');
    expect(res.body.title).toBe('Azul');
  });

  test('returns 404 for a missing game', async () => {
    await request(app)
      .patch('/api/games/9999')
      .set(auth(adminToken))
      .send({ publisher: 'X' })
      .expect(404);
  });
});

describe('PUT /api/games/:id — admin only, replaces', () => {
  test('requires a title', async () => {
    const res = await request(app)
      .put(`/api/games/${azul.id}`)
      .set(auth(adminToken))
      .send({ publisher: 'Only Publisher' })
      .expect(400);
    expect(res.body.error).toMatch(/title is required/i);
  });

  test('requires both player counts', async () => {
    const res = await request(app)
      .put(`/api/games/${azul.id}`)
      .set(auth(adminToken))
      .send({ title: 'Azul' })
      .expect(400);
    expect(res.body.error).toMatch(/min_players and max_players are required/i);
  });

  test('replaces the game and clears omitted fields', async () => {
    const res = await request(app)
      .put(`/api/games/${azul.id}`)
      .set(auth(adminToken))
      .send({ title: 'Azul', min_players: 2, max_players: 4 })
      .expect(200);
    expect(res.body.publisher).toBeNull();
  });

  test('returns 403 for a normal user', async () => {
    await request(app)
      .put(`/api/games/${azul.id}`)
      .set(auth(playerToken))
      .send({ title: 'Azul', min_players: 2, max_players: 4 })
      .expect(403);
  });
});

describe('DELETE /api/games/:id — admin only', () => {
  test('returns 401 without a token', async () => {
    await request(app).delete(`/api/games/${azul.id}`).expect(401);
  });

  test('returns 403 for a normal user', async () => {
    await request(app)
      .delete(`/api/games/${azul.id}`)
      .set(auth(playerToken))
      .expect(403);
  });

  test('returns 409 when plays reference the game', async () => {
    const res = await request(app)
      .delete(`/api/games/${catan.id}`)
      .set(auth(adminToken))
      .expect(409);
    expect(res.body.error).toMatch(/recorded play sessions/i);
  });

  test('deletes a game with no plays', async () => {
    const spare = await makeGame({ title: 'Spare Game' });
    await request(app)
      .delete(`/api/games/${spare.id}`)
      .set(auth(adminToken))
      .expect(204);
    await request(app).get(`/api/games/${spare.id}`).expect(404);
  });
});

describe('query edge cases', () => {
  test('rejects an empty search term', async () => {
    const res = await request(app).get('/api/games?search=').expect(400);
    expect(res.body.error).toMatch(/Search text is required/);
  });

  test('rejects an empty publisher filter', async () => {
    await request(app).get('/api/games?publisher=').expect(400);
  });

  test('rejects a non-numeric players filter', async () => {
    await request(app).get('/api/games?players=abc').expect(400);
  });

  test('a page past the end returns no rows but keeps the total', async () => {
    const res = await request(app).get('/api/games?page=99').expect(200);
    expect(res.body.data).toEqual([]);
    // Four games exist by now: three from setup and one created above.
    expect(res.body.pagination.total).toBe(4);
  });

  test('rejects a non-boolean is_cooperative on PATCH', async () => {
    const res = await request(app)
      .patch(`/api/games/${azul.id}`)
      .set(auth(adminToken))
      .send({ is_cooperative: 'yes' })
      .expect(400);
    expect(res.body.error).toMatch(/true or false/i);
  });
});
