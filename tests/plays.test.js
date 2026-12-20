const request = require('supertest');
const app = require('../src/app');
const {
  resetDatabase, makeUser, makeGame, makeSession, makeParticipant, closeDatabase,
} = require('./helpers');

let john;
let catan;

beforeAll(async () => {
  await resetDatabase();
  john = await makeUser();
  catan = await makeGame();
});

afterAll(closeDatabase);

function postPlay(overrides = {}) {
  return request(app)
    .post('/api/plays')
    .send({
      play_date: '2026-12-01',
      game_id: catan.id,
      logged_by: john.id,
      ...overrides,
    });
}

describe('Play session CRUD', () => {
  let sessionId;

  test('creates a play session and returns 201 with relations', async () => {
    const res = await postPlay({ location: 'Home' }).expect(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.play_date).toBe('2026-12-01');
    expect(res.body.game.title).toBe('Catan');
    expect(res.body.logger.username).toBe('john');
    expect(res.body.participants).toEqual([]);
    sessionId = res.body.id;
  });

  test('rejects an unknown game_id with 400', async () => {
    const res = await postPlay({ game_id: 9999 }).expect(400);
    expect(res.body.error).toMatch(/game_id/i);
  });

  test('rejects an unknown logged_by with 400', async () => {
    await postPlay({ logged_by: 9999 }).expect(400);
  });

  test('rejects a missing play_date with 400', async () => {
    await request(app)
      .post('/api/plays')
      .send({ game_id: catan.id, logged_by: john.id })
      .expect(400);
  });

  test('rejects an invalid play_date with 400', async () => {
    const res = await postPlay({ play_date: '2026-02-31' }).expect(400);
    expect(res.body.error).toMatch(/valid date/i);
  });

  test('gets one session with participants', async () => {
    await makeParticipant({ id: sessionId }, { user_id: john.id, guest_name: null, score: 10, is_winner: true });
    const res = await request(app).get(`/api/plays/${sessionId}`).expect(200);
    expect(res.body.participants).toHaveLength(1);
    expect(res.body.participants[0].is_winner).toBe(true);
  });

  test('returns 404 for a missing session', async () => {
    await request(app).get('/api/plays/9999').expect(404);
  });

  test('updates a session with PATCH', async () => {
    const res = await request(app)
      .patch(`/api/plays/${sessionId}`)
      .send({ notes: 'Close game.' })
      .expect(200);
    expect(res.body.notes).toBe('Close game.');
    expect(res.body.location).toBe('Home');
  });

  test('PUT requires play_date and game_id', async () => {
    const res = await request(app)
      .put(`/api/plays/${sessionId}`)
      .send({ location: 'Nowhere' })
      .expect(400);
    expect(res.body.error).toMatch(/play_date is required/);
  });

  test('PUT replaces the session and clears omitted fields', async () => {
    const res = await request(app)
      .put(`/api/plays/${sessionId}`)
      .send({ play_date: '2026-12-01', game_id: catan.id })
      .expect(200);
    expect(res.body.play_date).toBe('2026-12-01');
    expect(res.body.notes).toBeNull();
    expect(res.body.location).toBeNull();
  });

  test('lists plays with the winner filter', async () => {
    const res = await request(app).get('/api/plays?winner=true').expect(200);
    expect(res.body.map((s) => s.id)).toContain(sessionId);
  });

  test('lists plays with the date filter', async () => {
    const res = await request(app).get('/api/plays?date=2026-12-01').expect(200);
    expect(res.body.map((s) => s.id)).toContain(sessionId);
  });

  test('rejects an invalid winner filter with 400', async () => {
    await request(app).get('/api/plays?winner=maybe').expect(400);
  });

  test('deletes a session with 204, then GET returns 404', async () => {
    await request(app).delete(`/api/plays/${sessionId}`).expect(204);
    await request(app).get(`/api/plays/${sessionId}`).expect(404);
  });
});

describe('Nested participants', () => {
  let session;
  let guest;

  beforeAll(async () => {
    session = await makeSession(catan, john);
  });

  test('adds a guest participant and returns 201', async () => {
    const res = await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ guest_name: 'Jamie', score: 11, is_winner: true })
      .expect(201);
    expect(res.body.guest_name).toBe('Jamie');
    expect(res.body.user_id).toBeNull();
    guest = res.body;
  });

  test('rejects a participant with no user and no guest name', async () => {
    const res = await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ score: 3 })
      .expect(400);
    expect(res.body.error).toMatch(/user_id or a guest_name/i);
  });

  test('rejects a participant that is both a user and a guest', async () => {
    const res = await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ user_id: john.id, guest_name: 'Both' })
      .expect(400);
    expect(res.body.error).toMatch(/not both/i);
  });

  test('rejects the same guest name twice in one session', async () => {
    const res = await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ guest_name: 'Jamie' })
      .expect(409);
    expect(res.body.error).toMatch(/already a participant/i);
  });

  test('rejects the same user twice in one session', async () => {
    await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ user_id: john.id })
      .expect(201);
    const res = await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ user_id: john.id })
      .expect(409);
    expect(res.body.error).toMatch(/already a participant/i);
  });

  test('rejects an unknown user_id with 400', async () => {
    await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ user_id: 9999 })
      .expect(400);
  });

  test('rejects a non-integer score with 400', async () => {
    const res = await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ guest_name: 'X', score: 'abc' })
      .expect(400);
    expect(res.body.error).toMatch(/whole number/i);
  });

  test('rejects a non-boolean is_winner with 400', async () => {
    const res = await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ guest_name: 'BoolGuest', is_winner: 'yes' })
      .expect(400);
    expect(res.body.error).toMatch(/true or false/i);
  });

  test('lists participants for a session', async () => {
    const res = await request(app).get(`/api/plays/${session.id}/participants`).expect(200);
    expect(res.body.map((p) => p.guest_name)).toContain('Jamie');
  });

  test('returns 404 for participants of a missing session', async () => {
    await request(app).get('/api/plays/9999/participants').expect(404);
  });

  test('updates a participant score with PATCH', async () => {
    const res = await request(app)
      .patch(`/api/plays/${session.id}/participants/${guest.id}`)
      .send({ score: 12 })
      .expect(200);
    expect(res.body.score).toBe(12);
    expect(res.body.guest_name).toBe('Jamie');
  });

  test('returns 404 for a participant on the wrong session', async () => {
    const other = await makeSession(catan, john, { play_date: '2026-12-02' });
    await request(app)
      .patch(`/api/plays/${other.id}/participants/${guest.id}`)
      .send({ score: 1 })
      .expect(404);
  });

  test('gets one participant by id', async () => {
    const res = await request(app)
      .get(`/api/plays/${session.id}/participants/${guest.id}`)
      .expect(200);
    expect(res.body.id).toBe(guest.id);
    expect(res.body.guest_name).toBe('Jamie');
  });

  test('returns 404 for a participant on the wrong session', async () => {
    const other = await makeSession(catan, john, { play_date: '2026-12-02' });
    await request(app)
      .get(`/api/plays/${other.id}/participants/${guest.id}`)
      .expect(404);
  });

  test('returns 400 for a non-integer participant id', async () => {
    const res = await request(app)
      .get(`/api/plays/${session.id}/participants/abc`)
      .expect(400);
    expect(res.body.error).toMatch(/invalid id/i);
  });

  test('PUT replaces the participant and clears omitted fields', async () => {
    const res = await request(app)
      .put(`/api/plays/${session.id}/participants/${guest.id}`)
      .send({ guest_name: 'Jamie', score: 15 })
      .expect(200);
    expect(res.body.score).toBe(15);
    expect(res.body.faction).toBeNull();
    expect(res.body.is_winner).toBe(false);
  });

  test('PUT rejects a body that names no player', async () => {
    const res = await request(app)
      .put(`/api/plays/${session.id}/participants/${guest.id}`)
      .send({ score: 4 })
      .expect(400);
    expect(res.body.error).toMatch(/user_id or guest_name/i);
  });

  test('PUT rejects a participant that is both a user and a guest', async () => {
    await request(app)
      .put(`/api/plays/${session.id}/participants/${guest.id}`)
      .send({ user_id: john.id, guest_name: 'Both' })
      .expect(400);
  });

  test('PUT returns 404 for a participant on the wrong session', async () => {
    const other = await makeSession(catan, john, { play_date: '2026-12-03' });
    await request(app)
      .put(`/api/plays/${other.id}/participants/${guest.id}`)
      .send({ guest_name: 'Jamie' })
      .expect(404);
  });

  test('deletes a participant with 204', async () => {
    await request(app).delete(`/api/plays/${session.id}/participants/${guest.id}`).expect(204);
    const res = await request(app).get(`/api/plays/${session.id}/participants`).expect(200);
    expect(res.body.map((p) => p.id)).not.toContain(guest.id);
  });
});

describe('Winner filter', () => {
  test('winner=false returns only sessions with zero winners', async () => {
    const withWinner = await makeSession(catan, john, { play_date: '2026-11-01' });
    await makeParticipant(withWinner, { guest_name: 'Alpha', is_winner: true });
    const noWinner = await makeSession(catan, john, { play_date: '2026-11-02' });
    await makeParticipant(noWinner, { guest_name: 'Beta', is_winner: false });

    const losers = await request(app).get('/api/plays?winner=false').expect(200);
    const losingIds = losers.body.map((s) => s.id);
    expect(losingIds).toContain(noWinner.id);
    expect(losingIds).not.toContain(withWinner.id);

    const winners = await request(app).get('/api/plays?winner=true').expect(200);
    expect(winners.body.map((s) => s.id)).toContain(withWinner.id);
  });

  test('winner filter combines with the player filter', async () => {
    const both = await makeSession(catan, john, { play_date: '2026-11-03' });
    await makeParticipant(both, { user_id: john.id, guest_name: null, is_winner: true });
    const other = await makeSession(catan, john, { play_date: '2026-11-04' });
    await makeParticipant(other, { guest_name: 'Gamma', is_winner: true });

    const res = await request(app)
      .get(`/api/plays?winner=true&player_id=${john.id}`)
      .expect(200);
    const ids = res.body.map((s) => s.id);
    expect(ids).toContain(both.id);
    expect(ids).not.toContain(other.id);
  });
});
