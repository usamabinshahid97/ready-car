/**
 * Validation error class
 */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Validate coordinate object
 */
export function validateCoordinate(coord: any, fieldName: string): void {
  if (!coord || typeof coord !== 'object') {
    throw new ValidationError(`${fieldName} must be an object`);
  }

  if (typeof coord.lat !== 'number' || typeof coord.lng !== 'number') {
    throw new ValidationError(`${fieldName} must have numeric lat and lng properties`);
  }

  if (coord.lat < -90 || coord.lat > 90) {
    throw new ValidationError(`${fieldName}.lat must be between -90 and 90`);
  }

  if (coord.lng < -180 || coord.lng > 180) {
    throw new ValidationError(`${fieldName}.lng must be between -180 and 180`);
  }
}

/**
 * Validate ISO timestamp string
 */
export function validateISOTimestamp(timestamp: any, fieldName: string): void {
  if (typeof timestamp !== 'string') {
    throw new ValidationError(`${fieldName} must be a string`);
  }

  const date = new Date(timestamp);
  if (isNaN(date.getTime())) {
    throw new ValidationError(`${fieldName} must be a valid ISO timestamp`);
  }
}

/**
 * Validate create order request
 */
export function validateCreateOrderRequest(body: any): void {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be an object');
  }

  const { pickup_coordinate, delivery_coordinate, pickup_time, store_name } = body;

  if (!store_name || typeof store_name !== 'string' || store_name.trim() === '') {
    throw new ValidationError('store_name must be a non-empty string');
  }

  validateCoordinate(pickup_coordinate, 'pickup_coordinate');
  validateCoordinate(delivery_coordinate, 'delivery_coordinate');
  validateISOTimestamp(pickup_time, 'pickup_time');

  // Validate that pickup_time is not in the past
  const pickupDate = new Date(pickup_time);
  const now = new Date();
  if (pickupDate < now) {
    throw new ValidationError('pickup_time cannot be in the past');
  }
}

/**
 * Validate UUID string
 */
export function validateUUID(id: any, fieldName: string): void {
  if (typeof id !== 'string') {
    throw new ValidationError(`${fieldName} must be a string`);
  }

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    throw new ValidationError(`${fieldName} must be a valid UUID`);
  }
}

/**
 * Validate order ID in request
 */
export function validateOrderIdRequest(body: any): void {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be an object');
  }

  validateUUID(body.order_id, 'order_id');
}
