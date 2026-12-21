const express = require('express');
const bcrypt = require('bcrypt');
const { config } = require('../config');
const {
  User, PlaySession, PlayParticipant,
} = require('../database/models');
const { authenticate, requireAdmin } = require('../middleware/auth');
const {
  httpError,
  parseId,
  rejectUnknownFields,
  assertPasswordStrength,
  publicUser,
} = require('./helpers');

const router = express.Router();

// password_hash is gone from this list: clients send a plain password,
// and the server hashes it. No client ever supplies a hash.
const WRITE_FIELDS = ['username', 'display_name', 'password', 'role'];

async function findUserOr404(idValue) {
  const user = await User.findByPk(parseId(idValue));
  if (!user) throw httpError(404, 'User not found');
  return user;
}

function assertCanRead(req, id) {
  if (req.user.role !== 'admin' && req.user.id !== id) {
    throw httpError(403, 'You do not have access to this resource');
  }
}

// Only an admin may change a role, and never their own.
function assertRoleChangeAllowed(req, targetId, role) {
  if (role === undefined) return;
  if (req.user.role !== 'admin') {
    throw httpError(403, 'Only an admin can change a role');
  }
  if (Number(targetId) === Number(req.user.id)) {
    throw httpError(400, 'You cannot change your own role');
  }
  if (!['user', 'admin'].includes(role)) {
    throw httpError(400, 'Role must be user or admin');
  }
}

// GET /api/users — admin only (200)
router.get('/', authenticate, requireAdmin, async (req, res) => {
  const users = await User.findAll({ order: [['username', 'ASC']] });
  res.json(users.map(publicUser));
});

// GET /api/users/:id — the account itself, or any account for an admin (200)
router.get('/:id', authenticate, async (req, res) => {
  const id = parseId(req.params.id);
  assertCanRead(req, id);
  const user = await findUserOr404(id);
  res.json(publicUser(user));
});

// PUT /api/users/:id — replace the profile.
// username and display_name are required. password is optional and is hashed.
router.put('/:id', authenticate, async (req, res) => {
  const id = parseId(req.params.id);
  assertCanRead(req, id);

  const body = req.body || {};
  rejectUnknownFields(body, WRITE_FIELDS);
  assertRoleChangeAllowed(req, id, body.role);

  const username = body.username;
  const displayName = body.display_name;
  if (!username) throw httpError(400, 'Username is required');
  if (!displayName) throw httpError(400, 'Display name is required');

  const user = await findUserOr404(id);
  const changes = { username, display_name: displayName };

  if (body.password !== undefined) {
    assertPasswordStrength(body.password);
    changes.password_hash = await bcrypt.hash(body.password, config.bcryptRounds);
    // A password change retires tokens issued before it.
    changes.token_version = (user.token_version || 0) + 1;
  }
  if (body.role !== undefined) changes.role = body.role;

  await user.update(changes);
  res.json(publicUser(user));
});

// PATCH /api/users/:id — change only the fields in the body.
router.patch('/:id', authenticate, async (req, res) => {
  const id = parseId(req.params.id);
  assertCanRead(req, id);

  const body = req.body || {};
  rejectUnknownFields(body, WRITE_FIELDS);
  assertRoleChangeAllowed(req, id, body.role);

  const user = await findUserOr404(id);
  const changes = {};

  if (body.username !== undefined) changes.username = body.username;
  if (body.display_name !== undefined) changes.display_name = body.display_name;
  if (body.password !== undefined) {
    assertPasswordStrength(body.password);
    changes.password_hash = await bcrypt.hash(body.password, config.bcryptRounds);
    changes.token_version = (user.token_version || 0) + 1;
  }
  if (body.role !== undefined) changes.role = body.role;

  await user.update(changes);
  res.json(publicUser(user));
});

// DELETE /api/users/:id — admin only. 409 while sessions or participations exist.
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  const user = await findUserOr404(id);

  const loggedCount = await PlaySession.count({ where: { logged_by: id } });
  const playedCount = await PlayParticipant.count({ where: { user_id: id } });
  if (loggedCount > 0 || playedCount > 0) {
    throw httpError(409, 'User has recorded play sessions and cannot be deleted');
  }

  await user.destroy();
  res.status(204).end();
});

module.exports = router;
