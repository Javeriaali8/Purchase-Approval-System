const mongoose = require('mongoose');

// Middleware to check database connection
const checkDBConnection = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database connection not available. Please check your MongoDB connection.',
      error: 'DATABASE_CONNECTION_ERROR'
    });
  }
  next();
};

module.exports = { checkDBConnection };
