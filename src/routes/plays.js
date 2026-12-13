const express = require('express');
const { Op } = require('sequelize');
const {
  sequelize, User, Game, PlaySession, PlayParticipant,
} = require('../database/models');
const { sendError, parseId } = require('./helpers');

const router = express.Router();

const sessionInclude = [
  { association: 'game' },
  { association: 'logger', attributes: { exclude: ['password_hash'] } },
  { association: 'participants', include: [{ association: 'user', attributes: { exclude: ['password_hash'] } }] },
];

async function findSessionOr404(req, res) {
  const id = parseId(req, res);
  if (id === null) return null;
  const session = await PlaySession.findByPk(id, { include: sessionInclude });
  if (!session) {
    res.status(404).json({ error: 'Play session not found' });
    return null;
  }
  return session;
}

// GET /api/plays — list sessions, newest first.
// Optional filters: ?game_id= ?logged_by= ?player_id= ?winner=true|false ?date=YYYY-MM-DD
router.get('/', async (req, res) => {
  try {
    const where = {};
    const { game_id, logged_by, player_id, winner, date } = req.query;

    if (game_id !== undefined) where.game_id = Number(game_id);
    if (logged_by !== undefined) where.logged_by = Number(logged_by);

    if (player_id !== undefined) {
      const rows = await PlayParticipant.findAll({
        attributes: ['session_id'],
        where: { user_id: Number(player_id) },
      });
      where.id = { [Op.in]: [...new Set(rows.map((r) => r.session_id))] };
    }

    if (winner !== undefined) {
      const rows = await PlayParticipant.findAll({
        attributes: ['session_id'],
        where: { is_winner: winner === 'true' },
      });
      const winnerSessionIds = [...new Set(rows.map((r) => r.session_id))];
      if (winner === 'true') {
        where.id = { [Op.in]: winnerSessionIds };
      } else {
        where.id = { [Op.notIn]: winnerSessionIds };
      }
    }

    if (date !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: 'Invalid date filter, use YYYY-MM-DD' });
      }
      where.play_date = date;
    }

    const plays = await PlaySession.findAll({
      where,
      include: sessionInclude,
      order: [['play_date', 'DESC']],
    });
    res.json(plays);
  } catch (error) {
    sendError(res, error);
  }
});

// GET /api/plays/:id — one session with game, logger, and participants
router.get('/:id', async (req, res) => {
  try {
    const session = await findSessionOr404(req, res);
    if (!session) return;
    res.json(session);
  } catch (error) {
    sendError(res, error);
  }
});

// Validate game_id / logged_by references when a route supplies them.
async function referencesExist(res, { game_id, logged_by }) {
  if (game_id !== undefined) {
    const game = await Game.findByPk(game_id);
    if (!game) {
      res.status(400).json({ error: 'game_id does not reference an existing game' });
      return false;
    }
  }
  if (logged_by !== undefined) {
    const user = await User.findByPk(logged_by);
    if (!user) {
      res.status(400).json({ error: 'logged_by does not reference an existing user' });
      return false;
    }
  }
  return true;
}

// POST /api/plays — create a session (201)
router.post('/', async (req, res) => {
  try {
    const {
      play_date, notes, location, game_id, logged_by,
    } = req.body;
    if (!(await referencesExist(res, { game_id, logged_by }))) return;
    const session = await PlaySession.create({
      play_date, notes, location, game_id, logged_by,
    });
    const created = await PlaySession.findByPk(session.id, { include: sessionInclude });
    res.status(201).json(created);
  } catch (error) {
    sendError(res, error);
  }
});

// PUT/PATCH /api/plays/:id — update a session
async function updatePlay(req, res) {
  try {
    const session = await findSessionOr404(req, res);
    if (!session) return;
    const {
      play_date, notes, location, game_id, logged_by,
    } = req.body;
    if (!(await referencesExist(res, { game_id, logged_by }))) return;
    await session.update({
      play_date, notes, location, game_id, logged_by,
    });
    const updated = await PlaySession.findByPk(session.id, { include: sessionInclude });
    res.json(updated);
  } catch (error) {
    sendError(res, error);
  }
}
router.put('/:id', updatePlay);
router.patch('/:id', updatePlay);

// DELETE /api/plays/:id — remove session and its participant rows (204)
router.delete('/:id', async (req, res) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const session = await PlaySession.findByPk(id);
    if (!session) return res.status(404).json({ error: 'Play session not found' });
    await sequelize.transaction(async (t) => {
      await PlayParticipant.destroy({ where: { session_id: id }, transaction: t });
      await session.destroy({ transaction: t });
    });
    res.status(204).end();
  } catch (error) {
    sendError(res, error);
  }
});

// --- Nested participants: /api/plays/:id/participants ---

async function findParticipantOr404(req, res, sessionId) {
  const participantId = Number(req.params.participantId);
  if (!Number.isInteger(participantId) || participantId < 1) {
    res.status(400).json({ error: 'Invalid participant id' });
    return null;
  }
  const participant = await PlayParticipant.findOne({
    where: { id: participantId, session_id: sessionId },
  });
  if (!participant) {
    res.status(404).json({ error: 'Participant not found' });
    return null;
  }
  return participant;
}

// GET /api/plays/:id/participants — list one session's participants
router.get('/:id/participants', async (req, res) => {
  try {
    const session = await findSessionOr404(req, res);
    if (!session) return;
    res.json(session.participants);
  } catch (error) {
    sendError(res, error);
  }
});

// POST /api/plays/:id/participants — add a user or a guest to a session (201)
router.post('/:id/participants', async (req, res) => {
  try {
    const session = await findSessionOr404(req, res);
    if (!session) return;
    const {
      user_id, guest_name, score, faction, is_winner,
    } = req.body;
    if (user_id !== undefined && user_id !== null) {
      const user = await User.findByPk(user_id);
      if (!user) return res.status(400).json({ error: 'user_id does not reference an existing user' });
    }
    const participant = await PlayParticipant.create({
      session_id: session.id, user_id, guest_name, score, faction, is_winner,
    });
    res.status(201).json(participant);
  } catch (error) {
    sendError(res, error);
  }
});

// PATCH /api/plays/:id/participants/:participantId — update one participant
router.patch('/:id/participants/:participantId', async (req, res) => {
  try {
    const session = await findSessionOr404(req, res);
    if (!session) return;
    const participant = await findParticipantOr404(req, res, session.id);
    if (!participant) return;
    const {
      user_id, guest_name, score, faction, is_winner,
    } = req.body;
    if (user_id !== undefined && user_id !== null) {
      const user = await User.findByPk(user_id);
      if (!user) return res.status(400).json({ error: 'user_id does not reference an existing user' });
    }
    await participant.update({
      user_id, guest_name, score, faction, is_winner,
    });
    res.json(participant);
  } catch (error) {
    sendError(res, error);
  }
});

// DELETE /api/plays/:id/participants/:participantId — remove one participant (204)
router.delete('/:id/participants/:participantId', async (req, res) => {
  try {
    const session = await findSessionOr404(req, res);
    if (!session) return;
    const participant = await findParticipantOr404(req, res, session.id);
    if (!participant) return;
    await participant.destroy();
    res.status(204).end();
  } catch (error) {
    sendError(res, error);
  }
});

module.exports = router;
