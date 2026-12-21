// Shared helpers for the route files.
// Routes throw errors. The central error handler formats them.
// (Express 5 sends rejected async handlers to error middleware automatically.)

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Route params such as /api/games/:id must be positive integers.
function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw httpError(400, 'Invalid id');
  }
  return id;
}

// Query filters such as ?game_id=2 must be positive integers too.
function parseQueryId(value, name) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw httpError(400, `Invalid ${name} filter`);
  }
  return id;
}

// Reject unknown fields, so a typo becomes a 400 instead of a silent no-op.
// It also blocks fields a client may not set, such as "role" at register.
function rejectUnknownFields(body, allowed) {
  const unknown = Object.keys(body || {}).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw httpError(400, `Unknown field(s): ${unknown.join(', ')}`);
  }
}

// Trimmed string, or undefined. An empty string counts as missing.
function cleanString(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

// Never send password_hash or token_version to a client.
function publicUser(user) {
  const values = user.toJSON ? user.toJSON() : { ...user };
  delete values.password_hash;
  delete values.token_version;
  return values;
}

module.exports = {
  httpError,
  parseId,
  parseQueryId,
  rejectUnknownFields,
  cleanString,
  publicUser,
};
