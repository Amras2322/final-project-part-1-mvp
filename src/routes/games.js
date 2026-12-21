const express = require('express');
const { Op } = require('sequelize');
const { Game, PlaySession } = require('../database/models');
const { authenticate, requireAdmin } = require('../middleware/auth');
const {
  httpError, parseId, parsePagination, paginated,
  parseBooleanFilter, parseSearchTerm, cleanString,
} = require('./helpers');

const router = express.Router();

// GET /api/games — paginated list.
// Filters: ?search= (title or publisher) ?publisher= ?cooperative=true|false
//          ?players=N (games that support exactly N players)
router.get('/', async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const where = {};
  const {
    search, publisher, cooperative, players,
  } = req.query;

  if (search !== undefined) {
    const text = parseSearchTerm(search);
    where[Op.or] = [
      { title: { [Op.like]: `%${text}%` } },
      { publisher: { [Op.like]: `%${text}%` } },
    ];
  }

  if (publisher !== undefined) {
    const name = cleanString(publisher);
    if (!name) throw httpError(400, 'Publisher filter is required');
    where.publisher = name;
  }

  if (cooperative !== undefined) {
    where.is_cooperative = parseBooleanFilter(cooperative, 'cooperative');
  }

  if (players !== undefined) {
    const count = Number(players);
    if (!Number.isInteger(count) || count < 1) {
      throw httpError(400, 'Invalid players filter, use a whole number of 1 or more');
    }
    where.min_players = { [Op.lte]: count };
    where.max_players = { [Op.gte]: count };
  }

  const { count, rows } = await Game.findAndCountAll({
    where,
    order: [['title', 'ASC']],
    limit,
    offset,
  });

  res.json(paginated(rows, count, { page, limit }));
});

// GET /api/games/:id/plays — every session recorded for one game, paginated
router.get('/:id/plays', async (req, res) => {
  const game = await Game.findByPk(parseId(req.params.id));
  if (!game) throw httpError(404, 'Game not found');

  const { page, limit, offset } = parsePagination(req.query);
  const { count, rows } = await PlaySession.findAndCountAll({
    where: { game_id: game.id },
    include: [{ association: 'logger', attributes: ['id', 'username', 'display_name'] }],
    order: [['play_date', 'DESC'], ['id', 'DESC']],
    limit,
    offset,
  });

  res.json(paginated(rows, count, { page, limit }));
});

// GET /api/games/:id — one game
router.get('/:id', async (req, res) => {
  const game = await Game.findByPk(parseId(req.params.id));
  if (!game) throw httpError(404, 'Game not found');
  res.json(game);
});

// POST /api/games — create a game (201). Admin only: the catalogue is managed.
router.post('/', authenticate, requireAdmin, async (req, res) => {
  const {
    title, publisher, min_players, max_players, is_cooperative,
  } = req.body || {};
  const game = await Game.create({
    title, publisher, min_players, max_players, is_cooperative,
  });
  res.status(201).json(game);
});

async function findGameOr404(idValue) {
  const game = await Game.findByPk(parseId(idValue));
  if (!game) throw httpError(404, 'Game not found');
  return game;
}

// PUT /api/games/:id — replace the whole record.
// title and both player counts are required. Omitted optional fields are cleared.
router.put('/:id', authenticate, requireAdmin, async (req, res) => {
  const game = await findGameOr404(req.params.id);
  const {
    title, publisher, min_players, max_players, is_cooperative,
  } = req.body || {};

  if (!title) throw httpError(400, 'Game title is required');
  if (min_players === undefined || max_players === undefined) {
    throw httpError(400, 'min_players and max_players are required');
  }

  await game.update({
    title,
    publisher: publisher ?? null,
    min_players,
    max_players,
    is_cooperative: is_cooperative ?? false,
  });
  res.json(game);
});

// PATCH /api/games/:id — change only the fields in the body.
router.patch('/:id', authenticate, requireAdmin, async (req, res) => {
  const game = await findGameOr404(req.params.id);
  const {
    title, publisher, min_players, max_players, is_cooperative,
  } = req.body || {};
  await game.update({
    title, publisher, min_players, max_players, is_cooperative,
  });
  res.json(game);
});

// DELETE /api/games/:id — admin only. 409 if recorded plays still use this game.
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  const game = await Game.findByPk(id);
  if (!game) throw httpError(404, 'Game not found');
  const playCount = await PlaySession.count({ where: { game_id: id } });
  if (playCount > 0) {
    throw httpError(409, 'Game has recorded play sessions and cannot be deleted');
  }
  await game.destroy();
  res.status(204).end();
});

module.exports = router;
