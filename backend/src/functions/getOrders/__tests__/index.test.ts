import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../index';
import * as database from '../../../lib/database';
import * as auth from '../../../lib/auth';
import { DeliveryOrder } from '../../../types';

// Mock dependencies
jest.mock('../../../lib/database');
jest.mock('../../../lib/auth');

describe('getOrders Lambda Handler', () => {
  const mockGetUserContext = auth.getUserContext as jest.MockedFunction<
    typeof auth.getUserContext
  >;
  const mockRequireRole = auth.requireRole as jest.MockedFunction<
    typeof auth.requireRole
  >;
  const mockGetOrders = database.getOrders as jest.MockedFunction<
    typeof database.getOrders
  >;

  const mockUserContext = {
    userId: 'user-123',
    email: 'admin@example.com',
    name: 'Admin User',
    roles: ['admin' as const],
  };

  const mockOrders: DeliveryOrder[] = [
    {
      id: 'order-1',
      store_name: 'Store 1',
      pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
      delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
      pickup_time: '2025-10-30T09:30:00Z',
      status: 'unassigned',
      assigned_agent_id: null,
      created_at: '2025-01-11T00:00:00Z',
      updated_at: '2025-01-11T00:00:00Z',
    },
    {
      id: 'order-2',
      store_name: 'Store 2',
      pickup_coordinate: { lat: 43.6420, lng: -79.3720 },
      delivery_coordinate: { lat: 43.6600, lng: -79.3950 },
      pickup_time: '2025-10-30T10:00:00Z',
      status: 'assigned',
      assigned_agent_id: 'agent-1',
      created_at: '2025-01-11T00:00:00Z',
      updated_at: '2025-01-11T01:00:00Z',
    },
  ];

  const createMockEvent = (queryParams?: any): APIGatewayProxyEvent => ({
    body: null,
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'GET',
    isBase64Encoded: false,
    path: '/orders',
    pathParameters: null,
    queryStringParameters: queryParams || null,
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
    mockGetOrders.mockResolvedValue(mockOrders);
  });

  describe('Success Cases', () => {
    it('should get all orders without filter', async () => {
      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetUserContext).toHaveBeenCalledWith(event);
      expect(mockRequireRole).toHaveBeenCalledWith(mockUserContext, ['admin', 'viewer']);
      expect(mockGetOrders).toHaveBeenCalledWith(undefined);

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(mockOrders);
    });

    it('should get orders filtered by status=assigned', async () => {
      const filteredOrders = mockOrders.filter(o => o.status === 'assigned');
      mockGetOrders.mockResolvedValue(filteredOrders);

      const event = createMockEvent({ status: 'assigned' });
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetOrders).toHaveBeenCalledWith('assigned');

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(filteredOrders);
    });

    it('should get orders filtered by status=unassigned', async () => {
      const filteredOrders = mockOrders.filter(o => o.status === 'unassigned');
      mockGetOrders.mockResolvedValue(filteredOrders);

      const event = createMockEvent({ status: 'unassigned' });
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetOrders).toHaveBeenCalledWith('unassigned');

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(filteredOrders);
    });

    it('should get orders filtered by status=complete', async () => {
      mockGetOrders.mockResolvedValue([]);

      const event = createMockEvent({ status: 'complete' });
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetOrders).toHaveBeenCalledWith('complete');

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual([]);
    });

    it('should allow viewer role to get orders', async () => {
      mockGetUserContext.mockReturnValue({
        ...mockUserContext,
        roles: ['viewer'],
      });

      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockRequireRole).toHaveBeenCalledWith(
        expect.objectContaining({ roles: ['viewer'] }),
        ['admin', 'viewer']
      );
    });

    it('should include CORS headers in response', async () => {
      const event = createMockEvent();
      const result = await handler(event);

      expect(result.headers).toEqual({
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
    });
  });

  describe('Validation Errors', () => {
    it('should return 400 for invalid status value', async () => {
      const event = createMockEvent({ status: 'invalid_status' });
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe(
        'Invalid status. Must be one of: assigned, unassigned, complete'
      );
      expect(mockGetOrders).not.toHaveBeenCalled();
    });
  });

  describe('Authorization Errors', () => {
    it('should return 403 when user is not admin or viewer', async () => {
      const error = new Error('Access denied. Required roles: admin or viewer');
      error.name = 'AuthorizationError';
      mockRequireRole.mockImplementation(() => {
        throw error;
      });

      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Forbidden');
      expect(body.message).toBe('Access denied. Required roles: admin or viewer');
    });
  });

  describe('Server Errors', () => {
    it('should return 500 when database query fails', async () => {
      mockGetOrders.mockRejectedValue(new Error('Database connection error'));

      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
      expect(body.message).toBe('Database connection error');
    });

    it('should handle unknown errors gracefully', async () => {
      mockGetOrders.mockRejectedValue('Unknown error');

      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
    });
  });
});
