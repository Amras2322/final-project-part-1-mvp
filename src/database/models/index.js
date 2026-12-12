const sequelize = require('../index');
const User = require('./User');
const Game = require('./Game');
const PlaySession = require('./PlaySession');
const PlayParticipant = require('./PlayParticipant');

// User logs many play sessions.
User.hasMany(PlaySession, {
  foreignKey: 'logged_by',
  as: 'loggedSessions',
  onDelete: 'RESTRICT',
});
PlaySession.belongsTo(User, {
  foreignKey: 'logged_by',
  as: 'logger',
});

// User joins many play sessions as a participant.
User.hasMany(PlayParticipant, {
  foreignKey: 'user_id',
  as: 'participations',
  onDelete: 'RESTRICT',
});
PlayParticipant.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

// Game appears in many play sessions.
Game.hasMany(PlaySession, {
  foreignKey: 'game_id',
  as: 'plays',
  onDelete: 'RESTRICT',
});
PlaySession.belongsTo(Game, {
  foreignKey: 'game_id',
  as: 'game',
});

// Play session has many participants. Delete the session deletes its participants.
PlaySession.hasMany(PlayParticipant, {
  foreignKey: 'session_id',
  as: 'participants',
  onDelete: 'CASCADE',
});
PlayParticipant.belongsTo(PlaySession, {
  foreignKey: 'session_id',
  as: 'session',
});

module.exports = {
  sequelize,
  User,
  Game,
  PlaySession,
  PlayParticipant,
};
