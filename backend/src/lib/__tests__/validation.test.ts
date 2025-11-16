import {
  ValidationError,
  validateCoordinate,
  validateISOTimestamp,
  validateCreateOrderRequest,
  validateUUID,
  validateOrderIdRequest,
} from '../validation';

describe('Validation', () => {
  describe('validateCoordinate', () => {
    it('should validate a valid coordinate', () => {
      const coord = { lat: 43.6532, lng: -79.3832 };

      expect(() => validateCoordinate(coord, 'test_coord')).not.toThrow();
    });

    it('should throw error for non-object coordinate', () => {
      expect(() => validateCoordinate(null, 'test_coord')).toThrow(
        ValidationError
      );
      expect(() => validateCoordinate('string', 'test_coord')).toThrow(
        ValidationError
      );
    });

    it('should throw error for invalid lat/lng types', () => {
      expect(() =>
        validateCoordinate({ lat: 'invalid', lng: -79.3832 }, 'test_coord')
      ).toThrow(ValidationError);
      expect(() =>
        validateCoordinate({ lat: 43.6532, lng: 'invalid' }, 'test_coord')
      ).toThrow(ValidationError);
    });

    it('should throw error for out-of-range latitude', () => {
      expect(() => validateCoordinate({ lat: 91, lng: -79.3832 }, 'test_coord')).toThrow(
        ValidationError
      );
      expect(() => validateCoordinate({ lat: -91, lng: -79.3832 }, 'test_coord')).toThrow(
        ValidationError
      );
    });

    it('should throw error for out-of-range longitude', () => {
      expect(() => validateCoordinate({ lat: 43.6532, lng: 181 }, 'test_coord')).toThrow(
        ValidationError
      );
      expect(() => validateCoordinate({ lat: 43.6532, lng: -181 }, 'test_coord')).toThrow(
        ValidationError
      );
    });

    it('should accept boundary values', () => {
      expect(() => validateCoordinate({ lat: 90, lng: 180 }, 'test_coord')).not.toThrow();
      expect(() => validateCoordinate({ lat: -90, lng: -180 }, 'test_coord')).not.toThrow();
    });
  });

  describe('validateISOTimestamp', () => {
    it('should validate a valid ISO timestamp', () => {
      expect(() =>
        validateISOTimestamp('2025-10-30T09:30:00Z', 'test_time')
      ).not.toThrow();
      expect(() =>
        validateISOTimestamp('2025-10-30T09:30:00.000Z', 'test_time')
      ).not.toThrow();
    });

    it('should throw error for non-string timestamp', () => {
      expect(() => validateISOTimestamp(123456789, 'test_time')).toThrow(
        ValidationError
      );
      expect(() => validateISOTimestamp(null, 'test_time')).toThrow(
        ValidationError
      );
    });

    it('should throw error for invalid timestamp format', () => {
      expect(() => validateISOTimestamp('invalid-date', 'test_time')).toThrow(
        ValidationError
      );
      expect(() => validateISOTimestamp('2025-13-40', 'test_time')).toThrow(
        ValidationError
      );
    });
  });

  describe('validateCreateOrderRequest', () => {
    const validRequest = {
      store_name: 'Test Store',
      pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
      delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
      pickup_time: '2026-10-30T09:30:00Z', // Future date
    };

    it('should validate a valid create order request', () => {
      expect(() => validateCreateOrderRequest(validRequest)).not.toThrow();
    });

    it('should throw error for non-object body', () => {
      expect(() => validateCreateOrderRequest(null)).toThrow(ValidationError);
      expect(() => validateCreateOrderRequest('string')).toThrow(ValidationError);
    });

    it('should throw error for missing store_name', () => {
      const request = { ...validRequest };
      delete (request as any).store_name;

      expect(() => validateCreateOrderRequest(request)).toThrow(ValidationError);
    });

    it('should throw error for empty store_name', () => {
      const request = { ...validRequest, store_name: '' };

      expect(() => validateCreateOrderRequest(request)).toThrow(ValidationError);
    });

    it('should throw error for invalid coordinates', () => {
      const request1 = {
        ...validRequest,
        pickup_coordinate: { lat: 91, lng: -79.3832 },
      };
      expect(() => validateCreateOrderRequest(request1)).toThrow(ValidationError);

      const request2 = {
        ...validRequest,
        delivery_coordinate: { lat: 43.6629, lng: 181 },
      };
      expect(() => validateCreateOrderRequest(request2)).toThrow(ValidationError);
    });

    it('should throw error for pickup_time in the past', () => {
      const request = {
        ...validRequest,
        pickup_time: '2020-01-01T00:00:00Z',
      };

      expect(() => validateCreateOrderRequest(request)).toThrow(ValidationError);
    });
  });

  describe('validateUUID', () => {
    it('should validate a valid UUID', () => {
      expect(() =>
        validateUUID('123e4567-e89b-12d3-a456-426614174000', 'test_id')
      ).not.toThrow();
    });

    it('should throw error for non-string UUID', () => {
      expect(() => validateUUID(12345, 'test_id')).toThrow(ValidationError);
      expect(() => validateUUID(null, 'test_id')).toThrow(ValidationError);
    });

    it('should throw error for invalid UUID format', () => {
      expect(() => validateUUID('not-a-uuid', 'test_id')).toThrow(ValidationError);
      expect(() => validateUUID('12345678-1234-1234-1234', 'test_id')).toThrow(
        ValidationError
      );
    });

    it('should be case-insensitive', () => {
      expect(() =>
        validateUUID('123E4567-E89B-12D3-A456-426614174000', 'test_id')
      ).not.toThrow();
    });
  });

  describe('validateOrderIdRequest', () => {
    it('should validate a valid order ID request', () => {
      const request = { order_id: '123e4567-e89b-12d3-a456-426614174000' };

      expect(() => validateOrderIdRequest(request)).not.toThrow();
    });

    it('should throw error for non-object body', () => {
      expect(() => validateOrderIdRequest(null)).toThrow(ValidationError);
      expect(() => validateOrderIdRequest('string')).toThrow(ValidationError);
    });

    it('should throw error for invalid order_id', () => {
      const request = { order_id: 'not-a-uuid' };

      expect(() => validateOrderIdRequest(request)).toThrow(ValidationError);
    });

    it('should throw error for missing order_id', () => {
      const request = {};

      expect(() => validateOrderIdRequest(request)).toThrow(ValidationError);
    });
  });
});
