// Central error-handling middleware. Express recognizes it by the 4 parameters.
// Anything a route passes to next(error) lands here.
// JSON body parsing errors land here too: they occur before any route runs.
//
// I'll expand on this more later, God willing. Routes use it now as the safety net
// for errors they don't catch themselves.

function errorHandler(error, req, res, next) {
  // Malformed JSON in the request body (from express.json()).
  if (error.type === 'entity.parse.failed' || (error instanceof SyntaxError && 'body' in error)) {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }

  // Sequelize validation and unique-constraint errors.
  if (error.name === 'SequelizeValidationError'
    || error.name === 'SequelizeUniqueConstraintError') {
    const messages = error.errors.map((e) => e.message);
    return res.status(400).json({ error: messages.join('; ') });
  }

  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(400).json({ error: 'Referenced record does not exist' });
  }

  // Errors that carry their own HTTP status (for example the 404 handler).
  if (Number.isInteger(error.status)) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error(error);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = errorHandler;
