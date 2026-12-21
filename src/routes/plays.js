const express = require('express');
const { Op } = require('sequelize');
const {
  sequelize, User, Game, PlaySession, PlayParticipant,
} = require('../database/models');
const { authenticate, assertCanManage } = require('../middleware/auth');
const {
  httpError, parseId, parseQueryId, rejectUnknownFields,
  parsePagination, paginated, parseBooleanFilter, parseDateFilter, parseSearchTerm,
} = require('./helpers');

const router = express.Router();

const SESSION_FIELDS = ['play_date', 'notes', 'location', 'game_id'];
const PARTICIPANT_FIELDS = ['user_id', 'guest_name', 'score', 'faction', 'is_winner'];

const sessionInclude = [
  { association: 'game' },
  { association: 'logger', attributes: { exclude: ['password_hash'] } },
  { association: 'participants', include: [{ association: 'user', attributes: { exclude: ['password_hash'] } }] },
];

async function findSessionOr404(idValue) {
  const session = await PlaySession.findByPk(parseId(idValue), { include: sessionInclude });
  if (!session) throw httpError(404, 'Play session not found');
  return session;
}

// GET /api/plays — paginated list, newest first.
// Filters: ?game_id= ?logged_by= ?player_id= ?winner=true|false
//          ?date=YYYY-MM-DD ?date_from= ?date_to= ?search= (notes or location)
router.get('/', async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const where = {};
  const {
    game_id, logged_by, player_id, winner, date, date_from, date_to, search,
  } = req.query;

  if (game_id !== undefined) where.game_id = parseQueryId(game_id, 'game_id');
  if (logged_by !== undefined) where.logged_by = parseQueryId(logged_by, 'logged_by');

  // Each filter on session id is collected, then combined so that
  // player_id and winner work together instead of overwriting each other.
  const idFilters = [];

  if (player_id !== undefined) {
    const rows = await PlayParticipant.findAll({
      attributes: ['session_id'],
      where: { user_id: parseQueryId(player_id, 'player_id') },
    });
    idFilters.push({ [Op.in]: [...new Set(rows.map((r) => r.session_id))] });
  }

  if (winner !== undefined) {
    const wantsWinner = parseBooleanFilter(winner, 'winner');
    // Sessions that have at least one winner. winner=false means zero winners.
    const rows = await PlayParticipant.findAll({
      attributes: ['session_id'],
      where: { is_winner: true },
    });
    const winnerSessionIds = [...new Set(rows.map((r) => r.session_id))];
    if (wantsWinner) {
      idFilters.push({ [Op.in]: winnerSessionIds });
    } else if (winnerSessionIds.length > 0) {
      idFilters.push({ [Op.notIn]: winnerSessionIds });
    }
  }

  if (idFilters.length > 0) {
    where.id = { [Op.and]: idFilters };
  }

  if (search !== undefined) {
    const text = parseSearchTerm(search);
    where[Op.or] = [
      { notes: { [Op.like]: `%${text}%` } },
      { location: { [Op.like]: `%${text}%` } },
    ];
  }

  if (date !== undefined) {
    if (date_from !== undefined || date_to !== undefined) {
      throw httpError(400, 'Use either date or date_from/date_to, not both');
    }
    where.play_date = parseDateFilter(date, 'date');
  } else if (date_from !== undefined || date_to !== undefined) {
    const range = {};
    if (date_from !== undefined) range[Op.gte] = parseDateFilter(date_from, 'date_from');
    if (date_to !== undefined) range[Op.lte] = parseDateFilter(date_to, 'date_to');
    where.play_date = range;
  }

  const { count, rows } = await PlaySession.findAndCountAll({
    where,
    include: sessionInclude,
    order: [['play_date', 'DESC'], ['id', 'DESC']],
    limit,
    offset,
    // include + findAndCountAll needs distinct rows for an accurate total.
    distinct: true,
  });

  res.json(paginated(rows, count, { page, limit }));
});

// GET /api/plays/:id — one session with game, logger, and participants
router.get('/:id', async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  res.json(session);
});

// Validate the game reference when a route supplies one.
async function referencesExist({ game_id }) {
  if (game_id !== undefined) {
    const game = await Game.findByPk(game_id);
    if (!game) throw httpError(400, 'game_id does not reference an existing game');
  }
}

// POST /api/plays — create a session (201)
router.post('/', authenticate, async (req, res) => {
  const body = req.body || {};
  rejectUnknownFields(body, SESSION_FIELDS);
  const {
    play_date, notes, location, game_id,
  } = body;
  await referencesExist({ game_id });
  const session = await PlaySession.create({
    play_date, notes, location, game_id, logged_by: req.user.id,
  });
  const created = await PlaySession.findByPk(session.id, { include: sessionInclude });
  res.status(201).json(created);
});

// PUT /api/plays/:id — replace the whole session.
// play_date and game_id are required. Omitted notes and location are cleared.
router.put('/:id', authenticate, async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  assertCanManage(req, session);
  const body = req.body || {};
  rejectUnknownFields(body, SESSION_FIELDS);
  const {
    play_date, notes, location, game_id,
  } = body;

  if (!play_date) throw httpError(400, 'play_date is required');
  if (game_id === undefined) throw httpError(400, 'game_id is required');

  await referencesExist({ game_id });
  await session.update({
    play_date,
    notes: notes ?? null,
    location: location ?? null,
    game_id,
  });
  const updated = await PlaySession.findByPk(session.id, { include: sessionInclude });
  res.json(updated);
});

// PATCH /api/plays/:id — change only the fields in the body.
router.patch('/:id', authenticate, async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  assertCanManage(req, session);
  const body = req.body || {};
  rejectUnknownFields(body, SESSION_FIELDS);
  const {
    play_date, notes, location, game_id,
  } = body;
  await referencesExist({ game_id });
  await session.update({
    play_date, notes, location, game_id,
  });
  const updated = await PlaySession.findByPk(session.id, { include: sessionInclude });
  res.json(updated);
});

// DELETE /api/plays/:id — remove session and its participant rows (204)
router.delete('/:id', authenticate, async (req, res) => {
  const id = parseId(req.params.id);
  const session = await PlaySession.findByPk(id);
  if (!session) throw httpError(404, 'Play session not found');
  assertCanManage(req, session);
  await sequelize.transaction(async (t) => {
    await PlayParticipant.destroy({ where: { session_id: id }, transaction: t });
    await session.destroy({ transaction: t });
  });
  res.status(204).end();
});

// --- Nested participants: /api/plays/:id/participants ---

async function findParticipantOr404(sessionId, participantIdValue) {
  const participant = await PlayParticipant.findOne({
    where: { id: parseId(participantIdValue), session_id: sessionId },
  });
  if (!participant) throw httpError(404, 'Participant not found');
  return participant;
}

async function assertUserExists(userId) {
  if (userId !== undefined && userId !== null) {
    const user = await User.findByPk(userId);
    if (!user) throw httpError(400, 'user_id does not reference an existing user');
  }
}

// GET /api/plays/:id/participants — paginated participants of one session
router.get('/:id/participants', async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  const { page, limit, offset } = parsePagination(req.query);

  const { count, rows } = await PlayParticipant.findAndCountAll({
    where: { session_id: session.id },
    include: [{ association: 'user', attributes: ['id', 'username', 'display_name'] }],
    order: [['id', 'ASC']],
    limit,
    offset,
  });

  res.json(paginated(rows, count, { page, limit }));
});

// GET /api/plays/:id/participants/:participantId — single participant
router.get('/:id/participants/:participantId', async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  const participant = await findParticipantOr404(session.id, req.params.participantId);
  res.json(participant);
});

// POST /api/plays/:id/participants — add a user or a guest to a session (201)
router.post('/:id/participants', authenticate, async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  assertCanManage(req, session);
  const body = req.body || {};
  rejectUnknownFields(body, PARTICIPANT_FIELDS);
  const {
    user_id, guest_name, score, faction, is_winner,
  } = body;
  await assertUserExists(user_id);
  const participant = await PlayParticipant.create({
    session_id: session.id,
    user_id: user_id ?? null,
    guest_name: guest_name ?? null,
    score: score ?? null,
    faction: faction ?? null,
    is_winner: is_winner ?? false,
  });
  res.status(201).json(participant);
});

// PUT /api/plays/:id/participants/:participantId — replace one participant.
// The body must name the player. Omitted score, faction, and is_winner are cleared.
router.put('/:id/participants/:participantId', authenticate, async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  assertCanManage(req, session);
  const participant = await findParticipantOr404(session.id, req.params.participantId);
  const body = req.body || {};
  rejectUnknownFields(body, PARTICIPANT_FIELDS);
  const {
    user_id, guest_name, score, faction, is_winner,
  } = body;

  // A full replace must name the player.
  if (user_id === undefined && guest_name === undefined) {
    throw httpError(400, 'A participant needs user_id or guest_name');
  }
  await assertUserExists(user_id);

  await participant.update({
    user_id: user_id ?? null,
    guest_name: guest_name ?? null,
    score: score ?? null,
    faction: faction ?? null,
    is_winner: is_winner ?? false,
  });
  res.json(participant);
});

// PATCH /api/plays/:id/participants/:participantId — change only the fields in the body.
router.patch('/:id/participants/:participantId', authenticate, async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  assertCanManage(req, session);
  const participant = await findParticipantOr404(session.id, req.params.participantId);
  const body = req.body || {};
  rejectUnknownFields(body, PARTICIPANT_FIELDS);
  const {
    user_id, guest_name, score, faction, is_winner,
  } = body;
  await assertUserExists(user_id);
  await participant.update({
    user_id, guest_name, score, faction, is_winner,
  });
  res.json(participant);
});

// DELETE /api/plays/:id/participants/:participantId — remove one participant (204)
router.delete('/:id/participants/:participantId', authenticate, async (req, res) => {
  const session = await findSessionOr404(req.params.id);
  assertCanManage(req, session);
  const participant = await findParticipantOr404(session.id, req.params.participantId);
  await participant.destroy();
  res.status(204).end();
});

module.exports = router;
