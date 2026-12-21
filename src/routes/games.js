const express = require('express');
const { Game, PlaySession } = require('../database/models');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { httpError, parseId } = require('./helpers');

const router = express.Router();

// GET /api/games — list all games
router.get('/', async (req, res) => {
  const games = await Game.findAll({ order: [['title', 'ASC']] });
  res.json(games);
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
