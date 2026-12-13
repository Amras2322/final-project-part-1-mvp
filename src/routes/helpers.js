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

// Never send password_hash to a client.
function publicUser(user) {
  const values = user.toJSON();
  delete values.password_hash;
  return values;
}

module.exports = {
  httpError, parseId, parseQueryId, publicUser,
};
