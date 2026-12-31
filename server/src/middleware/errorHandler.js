function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error('[server error]', err);
  }

  // Friendly MySQL error messages
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ message: 'A record with this unique value already exists.' });
  }
  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({
      message: 'This record cannot be deleted because it is linked to existing orders, sales, or payments.',
    });
  }

  return res.status(status).json({
    message: status >= 500 ? 'Something went wrong on the server. Please try again.' : err.message,
  });
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

module.exports = { errorHandler, asyncHandler, HttpError };
