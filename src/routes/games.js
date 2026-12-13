const express = require('express');
const { Game, PlaySession } = require('../database/models');
const { sendError, parseId } = require('./helpers');

const router = express.Router();

// GET /api/games — list all games
router.get('/', async (req, res) => {
  try {
    const games = await Game.findAll({ order: [['title', 'ASC']] });
    res.json(games);
  } catch (error) {
    sendError(res, error);
  }
});

// GET /api/games/:id — one game
router.get('/:id', async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    const game = await Game.findByPk(id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    res.json(game);
  } catch (error) {
    sendError(res, error);
  }
});

// POST /api/games — create a game (201)
router.post('/', async (req, res) => {
  try {
    const { title, publisher, min_players, max_players, is_cooperative } = req.body;
    const game = await Game.create({
      title, publisher, min_players, max_players, is_cooperative,
    });
    res.status(201).json(game);
  } catch (error) {
    sendError(res, error);
  }
});

// PUT/PATCH /api/games/:id — update a game
async function updateGame(req, res) {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    const game = await Game.findByPk(id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    const { title, publisher, min_players, max_players, is_cooperative } = req.body;
    await game.update({ title, publisher, min_players, max_players, is_cooperative });
    res.json(game);
  } catch (error) {
    sendError(res, error);
  }
}
router.put('/:id', updateGame);
router.patch('/:id', updateGame);

// DELETE /api/games/:id — 409 if recorded plays still use this game
router.delete('/:id', async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    const game = await Game.findByPk(id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    const playCount = await PlaySession.count({ where: { game_id: id } });
    if (playCount > 0) {
      return res.status(409).json({ error: 'Game has recorded play sessions and cannot be deleted' });
    }
    await game.destroy();
    res.status(204).end();
  } catch (error) {
    sendError(res, error);
  }
});

module.exports = router;
