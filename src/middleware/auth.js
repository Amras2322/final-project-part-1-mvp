// Authentication middleware.
//
// authenticate requires a valid Bearer token, loads the user, and sets req.user.
// The identity and role come from the verified token plus a fresh database read,
// so a deleted user or a changed role takes effect at once.
const { User } = require('../database/models');
const { verifyToken } = require('../utils/token');
const { httpError } = require('../routes/helpers');

function bearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;
  const [scheme, value] = header.split(' ');
  if (!/^Bearer$/i.test(scheme || '') || !value) return null;
  return value.trim();
}

async function userFromToken(token) {
  let payload;
  try {
    payload = verifyToken(token);
  } catch (error) {
    // Expired and malformed tokens are both a client problem, not a server error.
    throw httpError(401, error.name === 'TokenExpiredError'
      ? 'Token expired, log in again'
      : 'Invalid token');
  }

  const user = await User.findByPk(Number(payload.sub));
  if (!user) throw httpError(401, 'Invalid token');

  // Logout bumps token_version, so any token signed with an older version dies.
  if ((payload.ver || 0) !== (user.token_version || 0)) {
    throw httpError(401, 'Token is no longer valid, log in again');
  }

  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    role: user.role,
  };
}

async function authenticate(req, res, next) {
  const token = bearerToken(req);
  if (!token) throw httpError(401, 'Authentication required');
  req.user = await userFromToken(token);
  next();
}

module.exports = { authenticate };
