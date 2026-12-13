const {
  sequelize, User, Game, PlaySession, PlayParticipant,
} = require('../src/database/models');

async function resetDatabase() {
  await sequelize.sync({ force: true });
}

async function makeUser(overrides = {}) {
  return User.create({
    username: 'john',
    display_name: 'John',
    password_hash: 'test-hash',
    ...overrides,
  });
}

async function makeGame(overrides = {}) {
  return Game.create({
    title: 'Catan',
    publisher: 'Catan Studio',
    min_players: 3,
    max_players: 4,
    ...overrides,
  });
}

async function makeSession(game, logger, overrides = {}) {
  return PlaySession.create({
    play_date: '2026-12-01',
    game_id: game.id,
    logged_by: logger.id,
    ...overrides,
  });
}

async function makeParticipant(session, overrides = {}) {
  return PlayParticipant.create({
    session_id: session.id,
    guest_name: 'Jamie',
    ...overrides,
  });
}

async function closeDatabase() {
  await sequelize.close();
}

module.exports = {
  resetDatabase,
  makeUser,
  makeGame,
  makeSession,
  makeParticipant,
  closeDatabase,
};
