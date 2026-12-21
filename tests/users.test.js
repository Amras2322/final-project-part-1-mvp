const request = require('supertest');
const app = require('../src/app');
const {
  resetDatabase, makeUser, makeGame, makeSession, makeParticipant, passwordHash,
  tokenFor, auth, closeDatabase,
} = require('./helpers');
const { User } = require('../src/database/models');

let admin;
let alice;
let bob;
let adminToken;
let aliceToken;
let bobToken;

beforeAll(async () => {
  await resetDatabase();
  admin = await makeUser({ username: 'admin', display_name: 'Admin', role: 'admin' });
  alice = await makeUser({ username: 'alice', display_name: 'Alice' });
  bob = await makeUser({ username: 'bobby', display_name: 'Bobby' });
  adminToken = tokenFor(admin);
  aliceToken = tokenFor(alice);
  bobToken = tokenFor(bob);
});

afterAll(closeDatabase);

describe('GET /api/users — admin only', () => {
  test('returns 401 without a token', async () => {
    await request(app).get('/api/users').expect(401);
  });

  test('returns 403 for a normal user', async () => {
    const res = await request(app)
      .get('/api/users')
      .set(auth(aliceToken))
      .expect(403);
    expect(res.body.error).toMatch(/admin/i);
  });

  test('lists users for an admin without password hashes', async () => {
    const res = await request(app)
      .get('/api/users')
      .set(auth(adminToken))
      .expect(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.pagination.total).toBe(3);
    expect(res.body.data[0].password_hash).toBeUndefined();
    expect(res.body.data[0].token_version).toBeUndefined();
  });
});

describe('GET /api/users — filters and pagination', () => {
  test('filters by role and searches by name', async () => {
    const admins = await request(app)
      .get('/api/users?role=admin')
      .set(auth(adminToken))
      .expect(200);
    expect(admins.body.data).toHaveLength(1);

    const found = await request(app)
      .get('/api/users?search=alice')
      .set(auth(adminToken))
      .expect(200);
    expect(found.body.data[0].username).toBe('alice');
  });

  test('rejects an invalid role filter', async () => {
    await request(app)
      .get('/api/users?role=superuser')
      .set(auth(adminToken))
      .expect(400);
  });

  test('paginates with page and limit', async () => {
    const res = await request(app)
      .get('/api/users?page=2&limit=2')
      .set(auth(adminToken))
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.totalPages).toBe(2);
  });
});

describe('GET /api/users/:id/plays', () => {
  test('lists the sessions a user logged', async () => {
    const game = await makeGame({ title: 'Link Game' });
    const logger = await makeUser({ username: 'linker', display_name: 'Linker' });
    await makeSession(game, logger);

    const res = await request(app).get(`/api/users/${logger.id}/plays`).expect(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0].game.title).toBe('Link Game');
  });

  test('returns 404 for a missing user', async () => {
    await request(app).get('/api/users/9999/plays').expect(404);
  });
});

describe('GET /api/users/:id — self or admin', () => {
  test('a user reads their own record', async () => {
    const res = await request(app)
      .get(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .expect(200);
    expect(res.body.username).toBe('alice');
    expect(res.body.password_hash).toBeUndefined();
  });

  test('a user cannot read another account', async () => {
    await request(app)
      .get(`/api/users/${bob.id}`)
      .set(auth(aliceToken))
      .expect(403);
  });

  test('an admin reads any account', async () => {
    await request(app)
      .get(`/api/users/${bob.id}`)
      .set(auth(adminToken))
      .expect(200);
  });

  test('returns 401 without a token', async () => {
    await request(app).get(`/api/users/${alice.id}`).expect(401);
  });

  test('returns 404 for a missing user', async () => {
    await request(app)
      .get('/api/users/9999')
      .set(auth(adminToken))
      .expect(404);
  });

  test('returns 400 for a bad id', async () => {
    await request(app)
      .get('/api/users/abc')
      .set(auth(adminToken))
      .expect(400);
  });
});

describe('PATCH /api/users/:id', () => {
  test('a user updates their own display name', async () => {
    const res = await request(app)
      .patch(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ display_name: 'Alice Cooper' })
      .expect(200);
    expect(res.body.display_name).toBe('Alice Cooper');
  });

  test('a user cannot update another account', async () => {
    await request(app)
      .patch(`/api/users/${bob.id}`)
      .set(auth(aliceToken))
      .send({ display_name: 'Not Bob' })
      .expect(403);
  });

  test('a user cannot promote themselves', async () => {
    const res = await request(app)
      .patch(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ role: 'admin' })
      .expect(403);
    expect(res.body.error).toMatch(/admin/i);
  });

  test('an admin changes another account role', async () => {
    const res = await request(app)
      .patch(`/api/users/${bob.id}`)
      .set(auth(adminToken))
      .send({ role: 'admin' })
      .expect(200);
    expect(res.body.role).toBe('admin');

    // The role is read from the database on every request, so Bob's existing
    // token now passes an admin check.
    await request(app)
      .get('/api/users')
      .set(auth(bobToken))
      .expect(200);

    await request(app)
      .patch(`/api/users/${bob.id}`)
      .set(auth(adminToken))
      .send({ role: 'user' })
      .expect(200);
  });

  test('an admin cannot change their own role', async () => {
    const res = await request(app)
      .patch(`/api/users/${admin.id}`)
      .set(auth(adminToken))
      .send({ role: 'user' })
      .expect(400);
    expect(res.body.error).toMatch(/own role/i);
  });

  test('a password change retires old tokens', async () => {
    const carol = await makeUser({ username: 'carol', display_name: 'Carol' });
    const carolToken = tokenFor(carol);

    await request(app)
      .patch(`/api/users/${carol.id}`)
      .set(auth(carolToken))
      .send({ password: 'NewPassword9' })
      .expect(200);

    await request(app)
      .get('/api/auth/me')
      .set(auth(carolToken))
      .expect(401);

    // The new password works.
    await request(app)
      .post('/api/auth/login')
      .send({ username: 'carol', password: 'NewPassword9' })
      .expect(200);
  });

  test('rejects a weak password', async () => {
    await request(app)
      .patch(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ password: 'short' })
      .expect(400);
  });

  test('rejects a raw password_hash', async () => {
    const res = await request(app)
      .patch(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ password_hash: await passwordHash() })
      .expect(400);
    expect(res.body.error).toMatch(/Unknown field/);
  });

  test('rejects unknown fields', async () => {
    await request(app)
      .patch(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ displayName: 'Wrong Key' })
      .expect(400);
  });
});

describe('PUT /api/users/:id', () => {
  test('requires a username and a display name', async () => {
    const res = await request(app)
      .put(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ display_name: 'Only Name' })
      .expect(400);
    expect(res.body.error).toMatch(/username is required/i);
  });

  test('replaces the profile and keeps the stored password hash', async () => {
    const res = await request(app)
      .put(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ username: 'alice', display_name: 'Alice A.' })
      .expect(200);
    expect(res.body.display_name).toBe('Alice A.');

    const stored = await User.scope('withPassword').findByPk(alice.id);
    expect(stored.password_hash).toBeTruthy();
  });
});

describe('DELETE /api/users/:id — admin only', () => {
  test('returns 403 for a normal user', async () => {
    await request(app)
      .delete(`/api/users/${bob.id}`)
      .set(auth(aliceToken))
      .expect(403);
  });

  test('returns 409 when the user logged a session', async () => {
    const game = await makeGame();
    const logger = await makeUser({ username: 'logger', display_name: 'Logger' });
    await makeSession(game, logger);

    const res = await request(app)
      .delete(`/api/users/${logger.id}`)
      .set(auth(adminToken))
      .expect(409);
    expect(res.body.error).toMatch(/recorded play sessions/i);
  });

  test('deletes a user with no history', async () => {
    const spare = await makeUser({ username: 'spare', display_name: 'Spare' });
    await request(app)
      .delete(`/api/users/${spare.id}`)
      .set(auth(adminToken))
      .expect(204);
    await request(app)
      .get(`/api/users/${spare.id}`)
      .set(auth(adminToken))
      .expect(404);
  });

  test('returns 404 for a missing user', async () => {
    await request(app)
      .delete('/api/users/9999')
      .set(auth(adminToken))
      .expect(404);
  });
});

describe('POST /api/users is gone', () => {
  test('returns 404: registration owns account creation', async () => {
    await request(app)
      .post('/api/users')
      .set(auth(adminToken))
      .send({ username: 'ghost', display_name: 'Ghost', password: 'Password123' })
      .expect(404);
  });
});

describe('role changes through PUT', () => {
  test('an admin changes another role with PUT', async () => {
    const res = await request(app)
      .put(`/api/users/${bob.id}`)
      .set(auth(adminToken))
      .send({ username: 'bobby', display_name: 'Bobby', role: 'admin' })
      .expect(200);
    expect(res.body.role).toBe('admin');

    await request(app)
      .put(`/api/users/${bob.id}`)
      .set(auth(adminToken))
      .send({ username: 'bobby', display_name: 'Bobby', role: 'user' })
      .expect(200);
  });

  test('an admin cannot change their own role with PUT', async () => {
    await request(app)
      .put(`/api/users/${admin.id}`)
      .set(auth(adminToken))
      .send({ username: 'admin', display_name: 'Admin', role: 'user' })
      .expect(400);
  });

  test('a normal user cannot change a role with PUT', async () => {
    await request(app)
      .put(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ username: 'alice', display_name: 'Alice A.', role: 'admin' })
      .expect(403);
  });
});

describe('account edge cases', () => {
  test('rejects a duplicate username on PATCH with 409', async () => {
    await request(app)
      .patch(`/api/users/${alice.id}`)
      .set(auth(aliceToken))
      .send({ username: 'bobby' })
      .expect(409);
  });

  test('rejects an invalid role value', async () => {
    const res = await request(app)
      .patch(`/api/users/${bob.id}`)
      .set(auth(adminToken))
      .send({ role: 'superuser' })
      .expect(400);
    expect(res.body.error).toMatch(/user or admin/);
  });

  test('refuses to delete a user who only played', async () => {
    const game = await makeGame({ title: 'Only Played Game' });
    const logger = await makeUser({ username: 'onlylogger', display_name: 'Only Logger' });
    const player = await makeUser({ username: 'onlyplayer', display_name: 'Only Player' });
    const session = await makeSession(game, logger);
    await makeParticipant(session, { user_id: player.id, guest_name: null });

    const res = await request(app)
      .delete(`/api/users/${player.id}`)
      .set(auth(adminToken))
      .expect(409);
    expect(res.body.error).toMatch(/recorded play sessions/i);
  });
});
