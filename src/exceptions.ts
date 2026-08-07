/**
 * Exception hierarchy for the Manav SDK.
 *
 * Users catch:
 *   - ManavError          : root — anything from the SDK
 *   - AuthenticationError : bad API key, expired, missing
 *   - RateLimitError      : hit rate limit; .retryAfter has seconds
 *   - NotFoundError       : 404 — resource doesn't exist / no access
 *   - ValidationError     : 4xx from bad payload
 *   - APIError            : 5xx / unexpected server response
 */

export interface ManavErrorOptions {
  statusCode?: number;
  body?: unknown;
  cause?: unknown;
}

export class ManavError extends Error {
  readonly statusCode?: number;
  readonly body?: unknown;

  constructor(message: string, options: ManavErrorOptions = {}) {
    super(message, { cause: options.cause });
    this.name = "ManavError";
    this.statusCode = options.statusCode;
    this.body = options.body;
    // Fix prototype chain for `instanceof` after transpilation.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AuthenticationError extends ManavError {
  constructor(message: string, options: ManavErrorOptions = {}) {
    super(message, options);
    this.name = "AuthenticationError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class RateLimitError extends ManavError {
  readonly retryAfter?: number;

  constructor(
    message: string,
    options: ManavErrorOptions & { retryAfter?: number } = {},
  ) {
    super(message, options);
    this.name = "RateLimitError";
    this.retryAfter = options.retryAfter;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NotFoundError extends ManavError {
  constructor(message: string, options: ManavErrorOptions = {}) {
    super(message, options);
    this.name = "NotFoundError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends ManavError {
  constructor(message: string, options: ManavErrorOptions = {}) {
    super(message, options);
    this.name = "ValidationError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class APIError extends ManavError {
  constructor(message: string, options: ManavErrorOptions = {}) {
    super(message, options);
    this.name = "APIError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
