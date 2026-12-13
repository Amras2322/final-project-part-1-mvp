// Shared helpers for the route files.
// Step 5/6 move the error format into centralized middleware.
// For Step 4, each route catches its own errors and calls sendError.

function sendError(res, error) {
  if (error.name === 'SequelizeValidationError'
    || error.name === 'SequelizeUniqueConstraintError') {
    const messages = error.errors.map((e) => e.message);
    return res.status(400).json({ error: messages.join('; ') });
  }
  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(400).json({ error: 'Referenced record does not exist' });
  }
  console.error(error);
  return res.status(500).json({ error: 'Internal server error' });
}

function parseId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: 'Invalid id' });
    return null;
  }
  return id;
}

// Never send password_hash to a client.
function publicUser(user) {
  const values = user.toJSON();
  delete values.password_hash;
  return values;
}

module.exports = { sendError, parseId, publicUser };
