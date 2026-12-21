const request = require('supertest');
const app = require('../src/app');
const {
  resetDatabase, makeUser, makeGame, makeSession, makeParticipant,
  tokenFor, auth, closeDatabase,
} = require('./helpers');

let admin;
let owner;
let other;
let adminToken;
let ownerToken;
let otherToken;
let catan;
let azul;
let catanSession;
let azulSession;

beforeAll(async () => {
  await resetDatabase();
  admin = await makeUser({ username: 'admin', display_name: 'Admin', role: 'admin' });
  owner = await makeUser({ username: 'owner', display_name: 'Owner' });
  other = await makeUser({ username: 'other', display_name: 'Other' });
  adminToken = tokenFor(admin);
  ownerToken = tokenFor(owner);
  otherToken = tokenFor(other);

  catan = await makeGame();
  azul = await makeGame({ title: 'Azul', min_players: 2, max_players: 4 });

  catanSession = await makeSession(catan, owner, {
    play_date: '2026-12-01', location: 'Home', notes: 'Close game',
  });
  azulSession = await makeSession(azul, owner, {
    play_date: '2026-11-01', location: 'Cafe', notes: 'Quick one',
  });

  await makeParticipant(catanSession, { user_id: owner.id, score: 10, is_winner: true });
  await makeParticipant(catanSession, { guest_name: 'Riley', score: 8 });
  await makeParticipant(azulSession, { user_id: other.id, score: 70, is_winner: true });
});

afterAll(closeDatabase);

describe('GET /api/plays — public reads', () => {
  test('lists sessions newest first', async () => {
    const res = await request(app).get('/api/plays').expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination.total).toBe(2);
    expect(res.body.data[0].id).toBe(catanSession.id);
  });

  test('includes game, logger, and participants', async () => {
    const res = await request(app).get(`/api/plays/${catanSession.id}`).expect(200);
    expect(res.body.game.title).toBe('Catan');
    expect(res.body.logger.username).toBe('owner');
    expect(res.body.logger.password_hash).toBeUndefined();
    expect(res.body.participants).toHaveLength(2);
  });

  test('filters by game_id', async () => {
    const res = await request(app).get(`/api/plays?game_id=${azul.id}`).expect(200);
    expect(res.body.data).toHaveLength(1);
  });

  test('filters by logged_by', async () => {
    const res = await request(app).get(`/api/plays?logged_by=${owner.id}`).expect(200);
    expect(res.body.data).toHaveLength(2);
  });

  test('filters by player_id', async () => {
    const res = await request(app).get(`/api/plays?player_id=${other.id}`).expect(200);
    expect(res.body.data).toHaveLength(1);
  });

  test('filters by winner', async () => {
    const res = await request(app).get('/api/plays?winner=false').expect(200);
    expect(res.body.data).toHaveLength(0);
  });

  test('filters by exact date', async () => {
    const exact = await request(app).get('/api/plays?date=2026-12-01').expect(200);
    expect(exact.body.data).toHaveLength(1);
  });

  test('paginates with page and limit', async () => {
    const res = await request(app).get('/api/plays?page=2&limit=1').expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toMatchObject({
      page: 2, limit: 1, count: 1, total: 2, totalPages: 2,
    });
  });

  test('filters by date range', async () => {
    const res = await request(app)
      .get('/api/plays?date_from=2026-11-15&date_to=2026-12-15')
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(catanSession.id);
  });

  test('rejects a date filter combined with a range', async () => {
    await request(app)
      .get('/api/plays?date=2026-12-01&date_from=2026-11-01')
      .expect(400);
  });

  test('searches notes and location', async () => {
    const res = await request(app).get('/api/plays?search=cafe').expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(azulSession.id);
  });

  test('rejects invalid pagination', async () => {
    await request(app).get('/api/plays?limit=0').expect(400);
    await request(app).get('/api/plays?page=0').expect(400);
  });

  test('rejects invalid filters', async () => {
    await request(app).get('/api/plays?winner=maybe').expect(400);
    await request(app).get('/api/plays?date=12-01-2026').expect(400);
    await request(app).get('/api/plays?game_id=abc').expect(400);
  });

  test('returns 404 for a missing session', async () => {
    await request(app).get('/api/plays/9999').expect(404);
  });
});

describe('POST /api/plays — signed-in users log their own plays', () => {
  test('returns 401 without a token', async () => {
    await request(app)
      .post('/api/plays')
      .send({ play_date: '2026-12-12', game_id: catan.id })
      .expect(401);
  });

  test('logs the session as the caller', async () => {
    const res = await request(app)
      .post('/api/plays')
      .set(auth(ownerToken))
      .send({ play_date: '2026-12-12', game_id: catan.id, location: 'Home' })
      .expect(201);
    expect(res.body.logged_by).toBe(owner.id);
  });

  test('rejects a client-supplied logged_by', async () => {
    const res = await request(app)
      .post('/api/plays')
      .set(auth(ownerToken))
      .send({ play_date: '2026-12-12', game_id: catan.id, logged_by: other.id })
      .expect(400);
    expect(res.body.error).toMatch(/Unknown field|does not accept/i);
  });

  test('rejects a missing game_id', async () => {
    await request(app)
      .post('/api/plays')
      .set(auth(ownerToken))
      .send({ play_date: '2026-12-12' })
      .expect(400);
  });

  test('rejects an unknown game', async () => {
    await request(app)
      .post('/api/plays')
      .set(auth(ownerToken))
      .send({ play_date: '2026-12-12', game_id: 9999 })
      .expect(400);
  });

  test('rejects an impossible date', async () => {
    await request(app)
      .post('/api/plays')
      .set(auth(ownerToken))
      .send({ play_date: '2026-02-31', game_id: catan.id })
      .expect(400);
  });
});

describe('PATCH /api/plays/:id — owner or admin, partial', () => {
  test('updates one field for the owner', async () => {
    const res = await request(app)
      .patch(`/api/plays/${azulSession.id}`)
      .set(auth(ownerToken))
      .send({ notes: 'Updated note.' })
      .expect(200);
    expect(res.body.notes).toBe('Updated note.');
    expect(res.body.location).toBe('Cafe');
  });

  test('returns 401 without a token', async () => {
    await request(app)
      .patch(`/api/plays/${azulSession.id}`)
      .send({ notes: 'Anonymous' })
      .expect(401);
  });

  test('returns 403 for a non-owner', async () => {
    const res = await request(app)
      .patch(`/api/plays/${azulSession.id}`)
      .set(auth(otherToken))
      .send({ notes: 'Hijacked' })
      .expect(403);
    expect(res.body.error).toMatch(/access/i);
  });

  test('is allowed for an admin', async () => {
    const res = await request(app)
      .patch(`/api/plays/${azulSession.id}`)
      .set(auth(adminToken))
      .send({ notes: 'Admin note.' })
      .expect(200);
    expect(res.body.notes).toBe('Admin note.');
  });

  test('returns 404 for a missing session', async () => {
    await request(app)
      .patch('/api/plays/9999')
      .set(auth(ownerToken))
      .send({ notes: 'Nowhere' })
      .expect(404);
  });
});

describe('PUT /api/plays/:id — owner or admin, replaces', () => {
  test('requires play_date and game_id', async () => {
    const res = await request(app)
      .put(`/api/plays/${azulSession.id}`)
      .set(auth(ownerToken))
      .send({ location: 'Half a body' })
      .expect(400);
    expect(res.body.error).toMatch(/play_date is required/i);
  });

  test('replaces the session and clears omitted fields', async () => {
    const res = await request(app)
      .put(`/api/plays/${azulSession.id}`)
      .set(auth(ownerToken))
      .send({ play_date: '2026-11-01', game_id: azul.id })
      .expect(200);
    expect(res.body.notes).toBeNull();
    expect(res.body.location).toBeNull();
  });

  test('returns 403 for a non-owner', async () => {
    await request(app)
      .put(`/api/plays/${azulSession.id}`)
      .set(auth(otherToken))
      .send({ play_date: '2026-11-01', game_id: azul.id })
      .expect(403);
  });
});

describe('DELETE /api/plays/:id — owner or admin', () => {
  test('returns 401 without a token', async () => {
    await request(app).delete(`/api/plays/${azulSession.id}`).expect(401);
  });

  test('returns 403 for a non-owner', async () => {
    await request(app)
      .delete(`/api/plays/${catanSession.id}`)
      .set(auth(otherToken))
      .expect(403);
  });

  test('removes the session and its participants for the owner', async () => {
    const throwaway = await makeSession(catan, owner, { play_date: '2026-10-01' });
    await makeParticipant(throwaway, { guest_name: 'Temp' });

    await request(app)
      .delete(`/api/plays/${throwaway.id}`)
      .set(auth(ownerToken))
      .expect(204);

    await request(app).get(`/api/plays/${throwaway.id}`).expect(404);
  });
});

describe('participant reads — public', () => {
  test('lists participants for a session', async () => {
    const res = await request(app)
      .get(`/api/plays/${catanSession.id}/participants`)
      .expect(200);
    expect(res.body.data.map((p) => p.guest_name)).toContain('Riley');
  });

  test('gets one participant by id', async () => {
    const list = await request(app)
      .get(`/api/plays/${catanSession.id}/participants`)
      .expect(200);
    const first = list.body.data[0];

    const res = await request(app)
      .get(`/api/plays/${catanSession.id}/participants/${first.id}`)
      .expect(200);
    expect(res.body.id).toBe(first.id);
  });

  test('returns 404 for a participant on the wrong session', async () => {
    const list = await request(app)
      .get(`/api/plays/${catanSession.id}/participants`)
      .expect(200);

    await request(app)
      .get(`/api/plays/${azulSession.id}/participants/${list.body.data[0].id}`)
      .expect(404);
  });

  test('returns 400 for a non-integer participant id', async () => {
    await request(app)
      .get(`/api/plays/${catanSession.id}/participants/abc`)
      .expect(400);
  });
});

describe('participant writes — owner or admin', () => {
  let guest;

  test('returns 401 without a token', async () => {
    await request(app)
      .post(`/api/plays/${catanSession.id}/participants`)
      .send({ guest_name: 'Nobody' })
      .expect(401);
  });

  test('adds a guest for the session owner', async () => {
    const res = await request(app)
      .post(`/api/plays/${catanSession.id}/participants`)
      .set(auth(ownerToken))
      .send({ guest_name: 'Jamie', score: 11, is_winner: true })
      .expect(201);
    expect(res.body.guest_name).toBe('Jamie');
    guest = res.body;
  });

  test('returns 403 for a non-owner', async () => {
    await request(app)
      .post(`/api/plays/${catanSession.id}/participants`)
      .set(auth(otherToken))
      .send({ guest_name: 'Gatecrasher' })
      .expect(403);
  });

  test('rejects the same guest name twice with 409', async () => {
    await request(app)
      .post(`/api/plays/${catanSession.id}/participants`)
      .set(auth(ownerToken))
      .send({ guest_name: 'Jamie' })
      .expect(409);
  });

  test('rejects a participant with no player', async () => {
    const res = await request(app)
      .post(`/api/plays/${catanSession.id}/participants`)
      .set(auth(ownerToken))
      .send({ score: 5 })
      .expect(400);
    expect(res.body.error).toMatch(/user_id or a guest_name/i);
  });

  test('rejects a participant that is both a user and a guest', async () => {
    await request(app)
      .post(`/api/plays/${catanSession.id}/participants`)
      .set(auth(ownerToken))
      .send({ user_id: other.id, guest_name: 'Both' })
      .expect(400);
  });

  test('PUT replaces the participant and clears omitted fields', async () => {
    const res = await request(app)
      .put(`/api/plays/${catanSession.id}/participants/${guest.id}`)
      .set(auth(ownerToken))
      .send({ guest_name: 'Jamie', score: 15 })
      .expect(200);
    expect(res.body.score).toBe(15);
    expect(res.body.faction).toBeNull();
    expect(res.body.is_winner).toBe(false);
  });

  test('PUT returns 403 for a non-owner', async () => {
    await request(app)
      .put(`/api/plays/${catanSession.id}/participants/${guest.id}`)
      .set(auth(otherToken))
      .send({ guest_name: 'Stolen' })
      .expect(403);
  });

  test('PUT is allowed for an admin', async () => {
    await request(app)
      .put(`/api/plays/${catanSession.id}/participants/${guest.id}`)
      .set(auth(adminToken))
      .send({ guest_name: 'Jamie', is_winner: true })
      .expect(200);
  });

  test('PATCH updates one field for the owner', async () => {
    const res = await request(app)
      .patch(`/api/plays/${catanSession.id}/participants/${guest.id}`)
      .set(auth(ownerToken))
      .send({ score: 3 })
      .expect(200);
    expect(res.body.score).toBe(3);
    expect(res.body.guest_name).toBe('Jamie');
  });

  test('DELETE removes a participant for the owner', async () => {
    await request(app)
      .delete(`/api/plays/${catanSession.id}/participants/${guest.id}`)
      .set(auth(ownerToken))
      .expect(204);

    await request(app)
      .get(`/api/plays/${catanSession.id}/participants/${guest.id}`)
      .expect(404);
  });

  test('DELETE returns 403 for a non-owner', async () => {
    const list = await request(app)
      .get(`/api/plays/${catanSession.id}/participants`)
      .expect(200);

    await request(app)
      .delete(`/api/plays/${catanSession.id}/participants/${list.body.data[0].id}`)
      .set(auth(otherToken))
      .expect(403);
  });
});

describe('write-path errors', () => {
  test('PATCH rejects an impossible play_date', async () => {
    const res = await request(app)
      .patch(`/api/plays/${azulSession.id}`)
      .set(auth(ownerToken))
      .send({ play_date: '2026-02-31' })
      .expect(400);
    expect(res.body.error).toMatch(/valid date/i);
  });

  test('PATCH rejects an unknown game_id', async () => {
    await request(app)
      .patch(`/api/plays/${azulSession.id}`)
      .set(auth(ownerToken))
      .send({ game_id: 9999 })
      .expect(400);
  });

  test('rejects an empty search term', async () => {
    const res = await request(app).get('/api/plays?search=').expect(400);
    expect(res.body.error).toMatch(/Search text is required/);
  });

  test('participant PUT rejects both a user and a guest', async () => {
    const extra = await makeParticipant(azulSession, { guest_name: 'Both Test' });

    await request(app)
      .put(`/api/plays/${azulSession.id}/participants/${extra.id}`)
      .set(auth(ownerToken))
      .send({ user_id: other.id, guest_name: 'Both Test' })
      .expect(400);
  });
});
