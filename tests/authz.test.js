// Authorization matrix. Each case names the caller and the permission it needs,
// so a regression points at one rule.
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
let game;
let session;

beforeAll(async () => {
  await resetDatabase();
  admin = await makeUser({ username: 'admin', display_name: 'Admin', role: 'admin' });
  owner = await makeUser({ username: 'owner', display_name: 'Owner' });
  other = await makeUser({ username: 'other', display_name: 'Other' });
  adminToken = tokenFor(admin);
  ownerToken = tokenFor(owner);
  otherToken = tokenFor(other);

  game = await makeGame();
  session = await makeSession(game, owner);
  await makeParticipant(session, { guest_name: 'Jamie' });
});

afterAll(closeDatabase);

describe('no token: 401 on every write', () => {
  test('game create', async () => {
    await request(app)
      .post('/api/games')
      .send({ title: 'No Token', min_players: 1, max_players: 2 })
      .expect(401);
  });

  test('play create', async () => {
    await request(app)
      .post('/api/plays')
      .send({ play_date: '2026-12-01', game_id: game.id })
      .expect(401);
  });

  test('participant create', async () => {
    await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .send({ guest_name: 'No Token' })
      .expect(401);
  });

  test('user list', async () => {
    await request(app).get('/api/users').expect(401);
  });

  test('user read', async () => {
    await request(app).get(`/api/users/${owner.id}`).expect(401);
  });
});

describe('wrong role: 403 for a normal user', () => {
  test('game create', async () => {
    const res = await request(app)
      .post('/api/games')
      .set(auth(ownerToken))
      .send({ title: 'Player Game', min_players: 1, max_players: 2 })
      .expect(403);
    expect(res.body.error).toBe('Requires role: admin');
  });

  test('game delete', async () => {
    await request(app)
      .delete(`/api/games/${game.id}`)
      .set(auth(ownerToken))
      .expect(403);
  });

  test('user list', async () => {
    await request(app)
      .get('/api/users')
      .set(auth(ownerToken))
      .expect(403);
  });

  test('user delete', async () => {
    await request(app)
      .delete(`/api/users/${other.id}`)
      .set(auth(ownerToken))
      .expect(403);
  });
});

describe('wrong owner: 403 for another signed-in user', () => {
  test('session update', async () => {
    const res = await request(app)
      .patch(`/api/plays/${session.id}`)
      .set(auth(otherToken))
      .send({ notes: 'Not mine' })
      .expect(403);
    expect(res.body.error).toBe('You do not have access to this resource');
  });

  test('session delete', async () => {
    await request(app)
      .delete(`/api/plays/${session.id}`)
      .set(auth(otherToken))
      .expect(403);
  });

  test('participant create', async () => {
    await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .set(auth(otherToken))
      .send({ guest_name: 'Gatecrasher' })
      .expect(403);
  });

  test('other user reads', async () => {
    await request(app)
      .get(`/api/users/${owner.id}`)
      .set(auth(otherToken))
      .expect(403);
  });

  test('other user role change', async () => {
    await request(app)
      .patch(`/api/users/${other.id}`)
      .set(auth(ownerToken))
      .send({ role: 'admin' })
      .expect(403);
  });
});

describe('owner: allowed', () => {
  test('session update', async () => {
    await request(app)
      .patch(`/api/plays/${session.id}`)
      .set(auth(ownerToken))
      .send({ notes: 'Mine' })
      .expect(200);
  });

  test('participant create', async () => {
    await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .set(auth(ownerToken))
      .send({ guest_name: 'Riley' })
      .expect(201);
  });

  test('own account read and update', async () => {
    await request(app)
      .get(`/api/users/${owner.id}`)
      .set(auth(ownerToken))
      .expect(200);
    await request(app)
      .patch(`/api/users/${owner.id}`)
      .set(auth(ownerToken))
      .send({ display_name: 'Owner Two' })
      .expect(200);
  });
});

describe('admin: allowed everywhere', () => {
  test('session update on someone else', async () => {
    await request(app)
      .patch(`/api/plays/${session.id}`)
      .set(auth(adminToken))
      .send({ notes: 'Admin edit' })
      .expect(200);
  });

  test('session delete on someone else', async () => {
    const spare = await makeSession(game, owner, { play_date: '2026-11-01' });
    await request(app)
      .delete(`/api/plays/${spare.id}`)
      .set(auth(adminToken))
      .expect(204);
  });

  test('participant create on someone else', async () => {
    await request(app)
      .post(`/api/plays/${session.id}/participants`)
      .set(auth(adminToken))
      .send({ guest_name: 'Admin Guest' })
      .expect(201);
  });

  test('game create and delete', async () => {
    const created = await request(app)
      .post('/api/games')
      .set(auth(adminToken))
      .send({ title: 'Admin Game', min_players: 1, max_players: 2 })
      .expect(201);
    await request(app)
      .delete(`/api/games/${created.body.id}`)
      .set(auth(adminToken))
      .expect(204);
  });

  test('user list and delete', async () => {
    await request(app).get('/api/users').set(auth(adminToken)).expect(200);
    const spare = await makeUser({ username: 'spare', display_name: 'Spare' });
    await request(app)
      .delete(`/api/users/${spare.id}`)
      .set(auth(adminToken))
      .expect(204);
  });
});
