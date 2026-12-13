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

// PUT/PATCH /api/users/:id — update a user
async function updateUser(req, res) {
  const user = await User.findByPk(parseId(req.params.id));
  if (!user) throw httpError(404, 'User not found');
  const { username, display_name, password_hash, role } = req.body || {};
  await user.update({
    username, display_name, password_hash, role,
  });
  res.json(publicUser(user));
}
router.put('/:id', updateUser);
router.patch('/:id', updateUser);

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
