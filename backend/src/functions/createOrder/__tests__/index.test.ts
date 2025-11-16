import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../index';
import * as database from '../../../lib/database';
import * as auth from '../../../lib/auth';
import { DeliveryOrder } from '../../../types';

// Mock dependencies
jest.mock('../../../lib/database');
jest.mock('../../../lib/auth');

describe('createOrder Lambda Handler', () => {
  const mockGetUserContext = auth.getUserContext as jest.MockedFunction<
    typeof auth.getUserContext
  >;
  const mockRequireRole = auth.requireRole as jest.MockedFunction<
    typeof auth.requireRole
  >;
  const mockCreateOrder = database.createOrder as jest.MockedFunction<
    typeof database.createOrder
  >;
  const mockLogAuditEvent = database.logAuditEvent as jest.MockedFunction<
    typeof database.logAuditEvent
  >;

  const mockUserContext = {
    userId: 'user-123',
    email: 'admin@example.com',
    name: 'Admin User',
    roles: ['admin' as const],
  };

  const mockOrder: DeliveryOrder = {
    id: 'order-123',
    store_name: 'Test Store',
    pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
    delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
    pickup_time: '2025-10-30T09:30:00Z',
    status: 'unassigned',
    assigned_agent_id: null,
    created_at: '2025-01-11T00:00:00Z',
    updated_at: '2025-01-11T00:00:00Z',
  };

  const createMockEvent = (body?: any): APIGatewayProxyEvent => ({
    body: body ? JSON.stringify(body) : null,
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'POST',
    isBase64Encoded: false,
    path: '/orders',
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {
      authorizer: {
        claims: {
          sub: 'user-123',
          email: 'admin@example.com',
          name: 'Admin User',
          'cognito:groups': 'admin',
        },
      },
    } as any,
    resource: '',
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUserContext.mockReturnValue(mockUserContext);
    mockRequireRole.mockImplementation(() => {});
    mockCreateOrder.mockResolvedValue(mockOrder);
    mockLogAuditEvent.mockResolvedValue(undefined);
  });

  describe('Success Cases', () => {
    it('should create order successfully with valid request', async () => {
      const requestBody = {
        store_name: 'Test Store',
        pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2026-10-30T09:30:00Z',
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(201);
      expect(mockGetUserContext).toHaveBeenCalledWith(event);
      expect(mockRequireRole).toHaveBeenCalledWith(mockUserContext, ['admin']);
      expect(mockCreateOrder).toHaveBeenCalledWith(
        'Test Store',
        { lat: 43.6532, lng: -79.3832 },
        { lat: 43.6629, lng: -79.3957 },
        '2026-10-30T09:30:00Z'
      );
      expect(mockLogAuditEvent).toHaveBeenCalled();

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(mockOrder);
      expect(body.message).toBe('Order created successfully');
    });

    it('should include CORS headers in response', async () => {
      const requestBody = {
        store_name: 'Test Store',
        pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2026-10-30T09:30:00Z',
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.headers).toEqual({
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
    });
  });

  describe('Validation Errors', () => {
    it('should return 400 when request body is missing', async () => {
      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Request body is required');
    });

    it('should return 400 when store_name is missing', async () => {
      const requestBody = {
        pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2025-10-30T09:30:00Z',
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Validation error');
    });

    it('should return 400 for invalid coordinates', async () => {
      const requestBody = {
        store_name: 'Test Store',
        pickup_coordinate: { lat: 91, lng: -79.3832 }, // Invalid latitude
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2026-10-30T09:30:00Z',
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Validation error');
    });

    it('should return 400 for past pickup_time', async () => {
      const requestBody = {
        store_name: 'Test Store',
        pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2020-01-01T00:00:00Z', // Past date
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Validation error');
    });
  });

  describe('Authorization Errors', () => {
    it('should return 403 when user is not admin', async () => {
      const error = new Error('Access denied. Required roles: admin');
      error.name = 'AuthorizationError';
      mockRequireRole.mockImplementation(() => {
        throw error;
      });

      const requestBody = {
        store_name: 'Test Store',
        pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2026-10-30T09:30:00Z',
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Forbidden');
      expect(body.message).toBe('Access denied. Required roles: admin');
    });
  });

  describe('Server Errors', () => {
    it('should return 500 when database create fails', async () => {
      mockCreateOrder.mockRejectedValue(new Error('Database connection error'));

      const requestBody = {
        store_name: 'Test Store',
        pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2026-10-30T09:30:00Z',
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
      expect(body.message).toBe('Database connection error');
    });

    it('should handle unknown errors gracefully', async () => {
      mockCreateOrder.mockRejectedValue('Unknown error');

      const requestBody = {
        store_name: 'Test Store',
        pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
        delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
        pickup_time: '2026-10-30T09:30:00Z',
      };

      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
    });
  });
});
