const express = require('express');
const bcrypt = require('bcrypt');
const { User } = require('../database/models');
const { config } = require('../config');
const { signToken, expiresInSeconds } = require('../utils/token');
const { authenticate } = require('../middleware/auth');
const {
  httpError, publicUser, rejectUnknownFields, assertPasswordStrength, cleanString,
} = require('./helpers');

const router = express.Router();

const REGISTER_FIELDS = ['username', 'display_name', 'password'];
const LOGIN_FIELDS = ['username', 'password'];
// POST /api/auth/register — create an account (201).
// Returns the public user only: the client logs in to get a token.
router.post('/register', async (req, res) => {
  const body = req.body || {};
  rejectUnknownFields(body, REGISTER_FIELDS);

  // Role is never accepted from the client. New accounts are always "user".
  const username = cleanString(body.username);
  const displayName = cleanString(body.display_name);
  if (!username) throw httpError(400, 'Username is required');
  if (!displayName) throw httpError(400, 'Display name is required');
  assertPasswordStrength(body.password);

  const existing = await User.findOne({ where: { username } });
  if (existing) throw httpError(409, 'Username is already taken');

  const password_hash = await bcrypt.hash(body.password, config.bcryptRounds);
  const user = await User.create({
    username,
    display_name: displayName,
    password_hash,
    role: 'user',
  });

  res.status(201).json(publicUser(user));
});

// POST /api/auth/login — exchange username and password for a token (200)
router.post('/login', async (req, res) => {
  const body = req.body || {};
  rejectUnknownFields(body, LOGIN_FIELDS);

  const username = cleanString(body.username);
  if (!username || typeof body.password !== 'string' || body.password.length === 0) {
    throw httpError(400, 'Username and password are required');
  }

  const user = await User.scope('withPassword').findOne({ where: { username } });
  // One message for both failure cases, so the response cannot confirm
  // whether a username exists.
  const invalid = httpError(401, 'Invalid username or password');
  if (!user) throw invalid;

  const matches = await bcrypt.compare(body.password, user.password_hash);
  if (!matches) throw invalid;

  res.json({
    user: publicUser(user),
    token: signToken(user),
    token_type: 'Bearer',
    expires_in: expiresInSeconds(user),
  });
});

// GET /api/auth/me — the account behind the token (200)
router.get('/me', authenticate, async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw httpError(404, 'User not found');
  res.json(publicUser(user));
});

// POST /api/auth/logout — retire every token issued before now (204).
// JWTs are stateless, so logout increments token_version for the account.
// The middleware rejects any token carrying an older version.
router.post('/logout', authenticate, async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw httpError(401, 'Invalid token');
  await user.update({ token_version: (user.token_version || 0) + 1 });
  res.status(204).end();
});

module.exports = router;
