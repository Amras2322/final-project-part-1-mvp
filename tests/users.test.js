const request = require('supertest');
const app = require('../src/app');
const {
  resetDatabase, makeUser, makeGame, makeSession, passwordHash, closeDatabase,
} = require('./helpers');
const { User } = require('../src/database/models');

let john;

beforeAll(async () => {
  await resetDatabase();
  john = await makeUser();
  // John logged a play, so tests cannot delete him.
  const game = await makeGame();
  await makeSession(game, john);
});

afterAll(closeDatabase);

describe('GET /api/users', () => {
  test('lists users without password_hash', async () => {
    const res = await request(app).get('/api/users').expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].username).toBe('john');
    expect(res.body[0].password_hash).toBeUndefined();
  });

  test('gets one user by id without password_hash', async () => {
    const res = await request(app).get(`/api/users/${john.id}`).expect(200);
    expect(res.body.display_name).toBe('John');
    expect(res.body.password_hash).toBeUndefined();
  });

  test('returns 404 for a missing user', async () => {
    await request(app).get('/api/users/9999').expect(404);
  });
});

describe('POST /api/users', () => {
  test('creates a user and returns 201 without password_hash', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({
        username: 'alex', display_name: 'Alex', password_hash: await passwordHash(),
      })
      .expect(201);
    expect(res.body.username).toBe('alex');
    expect(res.body.role).toBe('user');
    expect(res.body.password_hash).toBeUndefined();
  });

  test('rejects a duplicate username with 409', async () => {
    await request(app)
      .post('/api/users')
      .send({
        username: 'john', display_name: 'Other John', password_hash: await passwordHash(),
      })
      .expect(409);
  });

  test('rejects missing required fields with 400', async () => {
    const res = await request(app).post('/api/users').send({}).expect(400);
    expect(res.body.error).toMatch(/username/i);
  });

  test('rejects an unknown role with 400', async () => {
    await request(app)
      .post('/api/users')
      .send({
        username: 'badrole',
        display_name: 'Bad',
        password_hash: await passwordHash(),
        role: 'superuser',
      })
      .expect(400);
  });
});

describe('PATCH /api/users/:id', () => {
  test('updates display_name', async () => {
    const res = await request(app)
      .patch(`/api/users/${john.id}`)
      .send({ display_name: 'Johnny' })
      .expect(200);
    expect(res.body.display_name).toBe('Johnny');
    expect(res.body.username).toBe('john');
  });

  test('returns 404 for a missing user', async () => {
    await request(app).patch('/api/users/9999').send({ display_name: 'X' }).expect(404);
  });
});

describe('PUT /api/users/:id', () => {
  test('requires a username and a display name', async () => {
    const res = await request(app)
      .put(`/api/users/${john.id}`)
      .send({ display_name: 'Only Name' })
      .expect(400);
    expect(res.body.error).toMatch(/username is required/i);
  });

  test('replaces the profile and keeps the password hash', async () => {
    const res = await request(app)
      .put(`/api/users/${john.id}`)
      .send({ username: 'john', display_name: 'John' })
      .expect(200);
    expect(res.body.role).toBe('user');
    expect(res.body.password_hash).toBeUndefined();

    // The stored hash survives, so the account still works locally.
    const stored = await User.scope('withPassword').findByPk(john.id);
    expect(stored.password_hash).toBeTruthy();
  });

  test('returns 404 for a missing user', async () => {
    await request(app)
      .put('/api/users/9999')
      .send({ username: 'ghost', display_name: 'Ghost' })
      .expect(404);
  });
});

describe('DELETE /api/users/:id', () => {
  test('returns 409 when the user has recorded plays', async () => {
    await request(app).delete(`/api/users/${john.id}`).expect(409);
  });

  test('deletes a user with no plays and returns 204', async () => {
    const created = await request(app)
      .post('/api/users')
      .send({
        username: 'temp', display_name: 'Temp', password_hash: await passwordHash(),
      })
      .expect(201);
    await request(app).delete(`/api/users/${created.body.id}`).expect(204);
    await request(app).get(`/api/users/${created.body.id}`).expect(404);
  });
});
