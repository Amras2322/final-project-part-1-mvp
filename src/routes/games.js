const express = require('express');
const { Game, PlaySession } = require('../database/models');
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

// POST /api/games — create a game (201)
router.post('/', async (req, res) => {
  const {
    title, publisher, min_players, max_players, is_cooperative,
  } = req.body || {};
  const game = await Game.create({
    title, publisher, min_players, max_players, is_cooperative,
  });
  res.status(201).json(game);
});

// PUT/PATCH /api/games/:id — update a game
async function updateGame(req, res) {
  const game = await Game.findByPk(parseId(req.params.id));
  if (!game) throw httpError(404, 'Game not found');
  const {
    title, publisher, min_players, max_players, is_cooperative,
  } = req.body || {};
  await game.update({
    title, publisher, min_players, max_players, is_cooperative,
  });
  res.json(game);
}
router.put('/:id', updateGame);
router.patch('/:id', updateGame);

// DELETE /api/games/:id — 409 if recorded plays still use this game
router.delete('/:id', async (req, res) => {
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
