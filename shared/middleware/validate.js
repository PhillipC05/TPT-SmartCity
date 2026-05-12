/**
 * Request body validation middleware using Joi.
 * Validates req.body (or req.params / req.query) against the provided schema.
 */

const Joi = require('joi');

/**
 * Returns an Express middleware that validates a request property.
 * @param {'body' | 'params' | 'query'} source - Which part of the request to validate.
 * @param {Joi.ObjectSchema} schema - Joi schema to validate against.
 */
function validate(source = 'body', schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const messages = error.details.map(d => d.message).join('; ');
      return res.status(400).json({
        success: false,
        error: `Validation failed: ${messages}`
      });
    }

    // Replace with sanitised / coerced values
    req[source] = value;
    next();
  };
}

module.exports = { validate, Joi };