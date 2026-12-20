const express = require('express');
const { User, PlaySession, PlayParticipant } = require('../database/models');
const { httpError, parseId, publicUser } = require('./helpers');

const router = express.Router();

// GET /api/users — list all users (no password_hash in responses)
router.get('/', async (req, res) => {
  const users = await User.findAll({ order: [['username', 'ASC']] });
  res.json(users.map(publicUser));
});

// GET /api/users/:id — one user
router.get('/:id', async (req, res) => {
  const user = await User.findByPk(parseId(req.params.id));
  if (!user) throw httpError(404, 'User not found');
  res.json(publicUser(user));
});

// POST /api/users — create a user (201)
// Part 1 accepts password_hash directly. Part 2 hashes a plain password on register.
router.post('/', async (req, res) => {
  const { username, display_name, password_hash, role } = req.body || {};
  const user = await User.create({
    username, display_name, password_hash, role,
  });
  res.status(201).json(publicUser(user));
});

async function findUserOr404(idValue) {
  const user = await User.findByPk(parseId(idValue));
  if (!user) throw httpError(404, 'User not found');
  return user;
}

// PUT /api/users/:id — replace the whole record.
// username and display_name are required. An omitted role becomes "user".
// password_hash is kept when omitted: it is a credential with no plaintext form,
// so Part 2 replaces it with a hashed "password" field on register.
router.put('/:id', async (req, res) => {
  const user = await findUserOr404(req.params.id);
  const { username, display_name, password_hash, role } = req.body || {};

  if (!username) throw httpError(400, 'Username is required');
  if (!display_name) throw httpError(400, 'Display name is required');

  await user.update({
    username,
    display_name,
    password_hash: password_hash ?? user.password_hash,
    role: role ?? 'user',
  });
  res.json(publicUser(user));
});

// PATCH /api/users/:id — change only the fields in the body.
router.patch('/:id', async (req, res) => {
  const user = await findUserOr404(req.params.id);
  const { username, display_name, password_hash, role } = req.body || {};
  await user.update({
    username, display_name, password_hash, role,
  });
  res.json(publicUser(user));
});

// DELETE /api/users/:id — 409 if the user logged plays or played in any session
router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const user = await User.findByPk(id);
  if (!user) throw httpError(404, 'User not found');
  const loggedCount = await PlaySession.count({ where: { logged_by: id } });
  const playedCount = await PlayParticipant.count({ where: { user_id: id } });
  if (loggedCount > 0 || playedCount > 0) {
    throw httpError(409, 'User has recorded play sessions and cannot be deleted');
  }
  await user.destroy();
  res.status(204).end();
});

module.exports = router;
