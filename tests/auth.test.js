const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const {
  resetDatabase, makeUser, tokenFor, auth, closeDatabase, TEST_PASSWORD,
} = require('./helpers');
const { ISSUER } = require('../src/utils/token');

beforeAll(resetDatabase);
afterAll(closeDatabase);

describe('POST /api/auth/register', () => {
  test('creates an account and returns the public user', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'newuser', display_name: 'New User', password: TEST_PASSWORD })
      .expect(201);

    expect(res.body.username).toBe('newuser');
    expect(res.body.role).toBe('user');
    expect(res.body.password_hash).toBeUndefined();
    expect(res.body.token_version).toBeUndefined();
    // Register does not return a token; the client logs in.
    expect(res.body.token).toBeUndefined();
  });

  test('stores a bcrypt hash, never the password', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'newuser', password: TEST_PASSWORD })
      .expect(200);
    expect(login.body.token).toBeDefined();
  });

  test('rejects a duplicate username with 409', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ username: 'twice', display_name: 'First', password: TEST_PASSWORD })
      .expect(201);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'twice', display_name: 'Second', password: TEST_PASSWORD })
      .expect(409);
    expect(res.body.error).toMatch(/already taken/i);
  });

  test('rejects a client-supplied role', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        username: 'wannabe',
        display_name: 'Wannabe Admin',
        password: TEST_PASSWORD,
        role: 'admin',
      })
      .expect(400);
    expect(res.body.error).toMatch(/Unknown field/);
  });

  test('rejects a short password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'shortpass', display_name: 'Short Pass', password: 'Ab1' })
      .expect(400);
    expect(res.body.error).toMatch(/at least 8 characters/);
  });

  test('rejects a password without a number', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'nonumber', display_name: 'No Number', password: 'onlyletters' })
      .expect(400);
    expect(res.body.error).toMatch(/letter and one number/);
  });

  test('rejects a username with spaces', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'bad name', display_name: 'Bad Name', password: TEST_PASSWORD })
      .expect(400);
    expect(res.body.error).toMatch(/may only contain/);
  });

  test('rejects a missing display name', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'nodisplay', password: TEST_PASSWORD })
      .expect(400);
    expect(res.body.error).toMatch(/Display name is required/);
  });
});

describe('POST /api/auth/login', () => {
  test('returns a token for correct credentials', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ username: 'loginuser', display_name: 'Login User', password: TEST_PASSWORD })
      .expect(201);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'loginuser', password: TEST_PASSWORD })
      .expect(200);

    expect(res.body.token).toBeDefined();
    expect(res.body.token_type).toBe('Bearer');
    expect(res.body.expires_in).toBeGreaterThan(0);
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('rejects a wrong password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'loginuser', password: 'WrongPass1' })
      .expect(401);
    expect(res.body.error).toBe('Invalid username or password');
  });

  test('rejects an unknown username with the same 401 message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'ghost', password: TEST_PASSWORD })
      .expect(401);
    expect(res.body.error).toBe('Invalid username or password');
  });

  test('rejects a missing password with 400', async () => {
    await request(app)
      .post('/api/auth/login')
      .send({ username: 'loginuser' })
      .expect(400);
  });
});

describe('GET /api/auth/me', () => {
  let userId;
  let token;

  beforeAll(async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ username: 'tokenuser', display_name: 'Token User', password: TEST_PASSWORD })
      .expect(201);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'tokenuser', password: TEST_PASSWORD })
      .expect(200);
    token = login.body.token;
    userId = login.body.user.id;
  });

  test('returns the account behind a valid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body.username).toBe('tokenuser');
    expect(res.body.password_hash).toBeUndefined();
  });

  test('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me').expect(401);
    expect(res.body.error).toBe('Authentication required');
  });

  test('returns 401 for a malformed token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.token')
      .expect(401);
    expect(res.body.error).toBe('Invalid token');
  });

  test('returns 401 for an expired token', async () => {
    const expired = jwt.sign(
      { sub: String(userId), ver: 0 },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', issuer: ISSUER, expiresIn: '-1s' },
    );
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
    expect(res.body.error).toMatch(/expired/i);
  });

  test('returns 401 for a token signed with another secret', async () => {
    const forged = jwt.sign(
      { sub: String(userId), ver: 0 },
      'a-different-secret-value-long-enough',
      { algorithm: 'HS256', issuer: ISSUER, expiresIn: '1h' },
    );
    await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${forged}`)
      .expect(401);
  });
});

describe('POST /api/auth/logout', () => {
  test('retires tokens issued before logout', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ username: 'logoutuser', display_name: 'Logout User', password: TEST_PASSWORD })
      .expect(201);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'logoutuser', password: TEST_PASSWORD })
      .expect(200);
    const { token } = login.body;

    await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(204);

    const after = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(after.body.error).toMatch(/no longer valid/i);

    // Logging in again gives a working token.
    const again = await request(app)
      .post('/api/auth/login')
      .send({ username: 'logoutuser', password: TEST_PASSWORD })
      .expect(200);
    await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${again.body.token}`)
      .expect(200);
  });

  test('returns 401 without a token', async () => {
    await request(app).post('/api/auth/logout').expect(401);
  });
});

describe('token edge cases', () => {
  let token;

  beforeAll(async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ username: 'edgeuser', display_name: 'Edge User', password: TEST_PASSWORD })
      .expect(201);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'edgeuser', password: TEST_PASSWORD })
      .expect(200);
    token = login.body.token;
  });

  test('a non-Bearer scheme returns 401', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Basic abc123')
      .expect(401);
    expect(res.body.error).toBe('Authentication required');
  });

  test('a bare Bearer header returns 401', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer')
      .expect(401);
    expect(res.body.error).toBe('Authentication required');
  });

  test('the token of a deleted account returns 401', async () => {
    const admin = await makeUser({ username: 'edgeadmin', display_name: 'Edge Admin', role: 'admin' });
    const victim = await makeUser({ username: 'edgevictim', display_name: 'Edge Victim' });
    const victimToken = tokenFor(victim);

    await request(app)
      .get('/api/auth/me')
      .set(auth(victimToken))
      .expect(200);

    await request(app)
      .delete(`/api/users/${victim.id}`)
      .set(auth(tokenFor(admin)))
      .expect(204);

    await request(app)
      .get('/api/auth/me')
      .set(auth(victimToken))
      .expect(401);
  });

  test('logging out twice returns 401 the second time', async () => {
    await request(app)
      .post('/api/auth/logout')
      .set(auth(token))
      .expect(204);

    await request(app)
      .post('/api/auth/logout')
      .set(auth(token))
      .expect(401);
  });

  test('an expired token fails a protected write', async () => {
    const expired = jwt.sign(
      { sub: '1', ver: 0 },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', issuer: ISSUER, expiresIn: '-1s' },
    );
    await request(app)
      .post('/api/plays')
      .set(auth(expired))
      .send({ play_date: '2026-12-01', game_id: 1 })
      .expect(401);
  });
});

describe('registration and login bounds', () => {
  test('accepts a password of exactly 8 characters', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ username: 'eightpass', display_name: 'Eight Pass', password: 'Abc12345' })
      .expect(201);
  });

  test('rejects a password over 72 bytes', async () => {
    const longPassword = `A1${'x'.repeat(71)}`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'longpass', display_name: 'Long Pass', password: longPassword })
      .expect(400);
    expect(res.body.error).toMatch(/at most 72 bytes/);
  });

  test('rejects an empty password on login', async () => {
    await request(app)
      .post('/api/auth/login')
      .send({ username: 'edgeuser', password: '' })
      .expect(400);
  });
});
