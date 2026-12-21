// Token creation and verification. One place, so the payload shape and the
// algorithm stay consistent between login and the auth middleware.
const jwt = require('jsonwebtoken');
const { config, assertAuthConfig } = require('../config');

const ALGORITHM = 'HS256';
const ISSUER = 'board-game-tracker';

function signToken(user) {
  assertAuthConfig();
  return jwt.sign(
    {
      sub: String(user.id),
      username: user.username,
      role: user.role,
      // Logout bumps the stored version, which retires every older token.
      ver: user.token_version || 0,
    },
    config.jwtSecret,
    {
      algorithm: ALGORITHM,
      expiresIn: config.jwtExpiresIn,
      issuer: ISSUER,
    },
  );
}

// Returns the payload, or throws. The algorithm is pinned, so a token that
// claims "none" or another algorithm is rejected.
function verifyToken(token) {
  assertAuthConfig();
  return jwt.verify(token, config.jwtSecret, {
    algorithms: [ALGORITHM],
    issuer: ISSUER,
  });
}

// Seconds until expiry, for the login response.
function expiresInSeconds(user) {
  const decoded = jwt.decode(signToken(user));
  return decoded.exp - decoded.iat;
}

module.exports = {
  signToken,
  verifyToken,
  expiresInSeconds,
  ALGORITHM,
  ISSUER,
};
