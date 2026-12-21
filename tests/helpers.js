const bcrypt = require('bcrypt');
const {
  sequelize, User, Game, PlaySession, PlayParticipant,
} = require('../src/database/models');
const { signToken } = require('../src/utils/token');

// The password every test account has. Hashing is slow on purpose,
// so compute it once and reuse the hash.
const TEST_PASSWORD = 'Password123';
let cachedHash;

async function passwordHash() {
  if (!cachedHash) cachedHash = await bcrypt.hash(TEST_PASSWORD, 10);
  return cachedHash;
}

// A signed token for a stored user, without going through the login route.
function tokenFor(user) {
  return signToken(user);
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

async function resetDatabase() {
  await sequelize.sync({ force: true });
}

async function makeUser(overrides = {}) {
  return User.create({
    username: 'john',
    display_name: 'John',
    password_hash: await passwordHash(),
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
  // A row names either a user or a guest, never both.
  const identity = overrides.user_id !== undefined ? {} : { guest_name: 'Jamie' };
  return PlayParticipant.create({
    session_id: session.id,
    ...identity,
    ...overrides,
  });
}

async function closeDatabase() {
  await sequelize.close();
}

module.exports = {
  TEST_PASSWORD,
  passwordHash,
  tokenFor,
  auth,
  resetDatabase,
  makeUser,
  makeGame,
  makeSession,
  makeParticipant,
  closeDatabase,
};
