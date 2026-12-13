// Central error-handling middleware. Express recognizes it by the 4 parameters.
// Routes throw errors, or pass them with next(error). Everything lands here,
// and every client response is JSON with an { error: message } shape.
//
// Status mapping:
//   400  malformed JSON, validation failures, bad references, invalid filters
//   404  unknown route, missing record (routes throw these with httpError)
//   409  unique-constraint conflicts (duplicate username, duplicate game title)
//   500  database and unexpected errors (details logged server-side only)

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  // Malformed JSON in the request body (from express.json()).
  if (error.type === 'entity.parse.failed' || (error instanceof SyntaxError && 'body' in error)) {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }

  // Model validation defined in the Sequelize models.
  if (error.name === 'SequelizeValidationError') {
    const messages = error.errors.map((e) => e.message);
    return res.status(400).json({ error: messages.join('; ') });
  }

  // Duplicate unique values conflict with existing records.
  if (error.name === 'SequelizeUniqueConstraintError') {
    // One player per session: say which player already exists.
    if (error.fields && error.fields.includes('session_id')) {
      const message = error.fields.includes('user_id')
        ? 'This user is already a participant in this session'
        : 'This guest name is already a participant in this session';
      return res.status(409).json({ error: message });
    }
    const messages = error.errors.map((e) => e.message);
    return res.status(409).json({ error: messages.join('; ') });
  }

  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(400).json({ error: 'Referenced record does not exist' });
  }

  // Database connection and database failures: log details, hide them from clients.
  if (error.name.startsWith('SequelizeConnection')
    || error.name === 'SequelizeAccessDeniedError'
    || error.name === 'SequelizeDatabaseError') {
    console.error(error);
    return res.status(500).json({ error: 'Database error' });
  }

  // Errors that carry their own HTTP status (404s, 409s, invalid filters).
  if (Number.isInteger(error.status)) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error(error);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = errorHandler;
