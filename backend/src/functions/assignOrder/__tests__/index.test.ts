import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../index';
import * as database from '../../../lib/database';
import * as distance from '../../../lib/distance';
import * as auth from '../../../lib/auth';
import { DeliveryOrder, AgentWithOrderCount } from '../../../types';

// Mock dependencies
jest.mock('../../../lib/database');
jest.mock('../../../lib/distance');
jest.mock('../../../lib/auth');

// Mock AWS SDK clients
jest.mock('@aws-sdk/client-sns', () => ({
  SNSClient: jest.fn(() => ({
    send: jest.fn(),
  })),
  PublishCommand: jest.fn(),
}));

jest.mock('@aws-sdk/client-eventbridge', () => ({
  EventBridgeClient: jest.fn(() => ({
    send: jest.fn(),
  })),
  PutEventsCommand: jest.fn(),
}));

describe('assignOrder Lambda Handler', () => {
  const mockGetUserContext = auth.getUserContext as jest.MockedFunction<
    typeof auth.getUserContext
  >;
  const mockRequireRole = auth.requireRole as jest.MockedFunction<
    typeof auth.requireRole
  >;
  const mockWithTransaction = database.withTransaction as jest.MockedFunction<
    typeof database.withTransaction
  >;
  const mockGetOrderById = database.getOrderById as jest.MockedFunction<
    typeof database.getOrderById
  >;
  const mockGetAvailableAgents = database.getAvailableAgents as jest.MockedFunction<
    typeof database.getAvailableAgents
  >;
  const mockUpdateOrder = database.updateOrder as jest.MockedFunction<
    typeof database.updateOrder
  >;
  const mockLogAuditEvent = database.logAuditEvent as jest.MockedFunction<
    typeof database.logAuditEvent
  >;
  const mockFindClosestAgent = distance.findClosestAgent as jest.MockedFunction<
    typeof distance.findClosestAgent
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

  const mockAgents: AgentWithOrderCount[] = [
    {
      id: 'agent-1',
      name: 'Agent One',
      email: 'agent1@example.com',
      current_location: { lat: 43.6420, lng: -79.3720 },
      availability_schedule: [{ start: '08:00', end: '16:00' }],
      is_available: true,
      active_order_count: 1,
      created_at: '2025-01-11T00:00:00Z',
      updated_at: '2025-01-11T00:00:00Z',
    },
    {
      id: 'agent-2',
      name: 'Agent Two',
      email: 'agent2@example.com',
      current_location: { lat: 43.6890, lng: -79.3500 },
      availability_schedule: [{ start: '08:00', end: '16:00' }],
      is_available: true,
      active_order_count: 0,
      created_at: '2025-01-11T00:00:00Z',
      updated_at: '2025-01-11T00:00:00Z',
    },
  ];

  const mockAssignedOrder: DeliveryOrder = {
    ...mockOrder,
    status: 'assigned',
    assigned_agent_id: 'agent-1',
    updated_at: '2025-01-11T01:00:00Z',
  };

  const createMockEvent = (body?: any): APIGatewayProxyEvent => ({
    body: body ? JSON.stringify(body) : null,
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'POST',
    isBase64Encoded: false,
    path: '/assign',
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
    mockFindClosestAgent.mockReturnValue(mockAgents[0]);
    mockLogAuditEvent.mockResolvedValue(undefined);

    // Mock withTransaction to execute callback immediately
    mockWithTransaction.mockImplementation(async (callback) => {
      mockGetOrderById.mockResolvedValue(mockOrder);
      mockGetAvailableAgents.mockResolvedValue(mockAgents);
      mockUpdateOrder.mockResolvedValue(mockAssignedOrder);

      return callback(null as any);
    });
  });

  describe('Success Cases', () => {
    it('should assign order to closest available agent', async () => {
      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetUserContext).toHaveBeenCalledWith(event);
      expect(mockRequireRole).toHaveBeenCalledWith(mockUserContext, ['admin']);
      expect(mockWithTransaction).toHaveBeenCalled();
      expect(mockFindClosestAgent).toHaveBeenCalledWith(
        mockOrder.pickup_coordinate,
        mockAgents
      );
      expect(mockLogAuditEvent).toHaveBeenCalled();

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(mockAssignedOrder);
      expect(body.message).toContain('Agent One');
    });

    it('should include CORS headers in response', async () => {
      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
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

    it('should return 400 when order_id is missing', async () => {
      const requestBody = {};
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Validation error');
    });

    it('should return 400 when order not found', async () => {
      mockWithTransaction.mockImplementation(async (callback) => {
        mockGetOrderById.mockResolvedValue(null);
        return callback(null as any);
      });

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174999' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('Order not found');
    });

    it('should return 400 when order is already assigned', async () => {
      mockWithTransaction.mockImplementation(async (callback) => {
        mockGetOrderById.mockResolvedValue({
          ...mockOrder,
          status: 'assigned',
          assigned_agent_id: 'agent-1',
        });
        return callback(null as any);
      });

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('Order is already assigned');
    });

    it('should return 400 when order is already complete', async () => {
      mockWithTransaction.mockImplementation(async (callback) => {
        mockGetOrderById.mockResolvedValue({
          ...mockOrder,
          status: 'complete',
        });
        return callback(null as any);
      });

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('Order is already complete');
    });

    it('should return 400 when no available agents found', async () => {
      mockWithTransaction.mockImplementation(async (callback) => {
        mockGetOrderById.mockResolvedValue(mockOrder);
        mockGetAvailableAgents.mockResolvedValue([]);
        return callback(null as any);
      });

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('No available agents found for the requested pickup time');
    });

    it('should return 400 when findClosestAgent returns null', async () => {
      mockFindClosestAgent.mockReturnValue(null);

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('Failed to find closest agent');
    });
  });

  describe('Authorization Errors', () => {
    it('should return 403 when user is not admin', async () => {
      const error = new Error('Access denied. Required roles: admin');
      error.name = 'AuthorizationError';
      mockRequireRole.mockImplementation(() => {
        throw error;
      });

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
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
    it('should return 500 when database transaction fails', async () => {
      mockWithTransaction.mockRejectedValue(new Error('Database transaction error'));

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
      expect(body.message).toBe('Database transaction error');
    });

    it('should handle unknown errors gracefully', async () => {
      mockWithTransaction.mockRejectedValue('Unknown error');

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
    });

    it('should handle update failure gracefully', async () => {
      mockWithTransaction.mockImplementation(async (callback) => {
        mockGetOrderById.mockResolvedValue(mockOrder);
        mockGetAvailableAgents.mockResolvedValue(mockAgents);
        mockUpdateOrder.mockResolvedValue(null);
        return callback(null as any);
      });

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
      expect(body.message).toBe('Failed to update order');
    });
  });
});
