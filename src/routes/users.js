const express = require('express');
const { User, PlaySession, PlayParticipant } = require('../database/models');
const { sendError, parseId, publicUser } = require('./helpers');

const router = express.Router();

// GET /api/users — list all users (no password_hash in responses)
router.get('/', async (req, res) => {
  try {
    const users = await User.findAll({ order: [['username', 'ASC']] });
    res.json(users.map(publicUser));
  } catch (error) {
    sendError(res, error);
  }
});

// GET /api/users/:id — one user
router.get('/:id', async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    const user = await User.findByPk(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(publicUser(user));
  } catch (error) {
    sendError(res, error);
  }
});

// POST /api/users — create a user (201)
// Part 1 accepts password_hash directly. Part 2 hashes a plain password on register.
router.post('/', async (req, res) => {
  try {
    const { username, display_name, password_hash, role } = req.body;
    const user = await User.create({ username, display_name, password_hash, role });
    res.status(201).json(publicUser(user));
  } catch (error) {
    sendError(res, error);
  }
});

// PUT/PATCH /api/users/:id — update a user
async function updateUser(req, res) {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    const user = await User.findByPk(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const { username, display_name, password_hash, role } = req.body;
    await user.update({ username, display_name, password_hash, role });
    res.json(publicUser(user));
  } catch (error) {
    sendError(res, error);
  }
}
router.put('/:id', updateUser);
router.patch('/:id', updateUser);

// DELETE /api/users/:id — 409 if the user logged plays or played in any session
router.delete('/:id', async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    const user = await User.findByPk(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const loggedCount = await PlaySession.count({ where: { logged_by: id } });
    const playedCount = await PlayParticipant.count({ where: { user_id: id } });
    if (loggedCount > 0 || playedCount > 0) {
      return res.status(409).json({ error: 'User has recorded play sessions and cannot be deleted' });
    }
    await user.destroy();
    res.status(204).end();
  } catch (error) {
    sendError(res, error);
  }
});

module.exports = router;
