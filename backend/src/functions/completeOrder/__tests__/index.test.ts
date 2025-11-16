import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../index';
import * as database from '../../../lib/database';
import * as auth from '../../../lib/auth';
import { DeliveryOrder, DeliveryAgent } from '../../../types';

// Mock dependencies
jest.mock('../../../lib/database');
jest.mock('../../../lib/auth');

describe('completeOrder Lambda Handler', () => {
  const mockGetUserContext = auth.getUserContext as jest.MockedFunction<
    typeof auth.getUserContext
  >;
  const mockRequireRole = auth.requireRole as jest.MockedFunction<
    typeof auth.requireRole
  >;
  const mockGetOrderById = database.getOrderById as jest.MockedFunction<
    typeof database.getOrderById
  >;
  const mockGetAgentByCognitoId = database.getAgentByCognitoId as jest.MockedFunction<
    typeof database.getAgentByCognitoId
  >;
  const mockUpdateOrder = database.updateOrder as jest.MockedFunction<
    typeof database.updateOrder
  >;
  const mockLogAuditEvent = database.logAuditEvent as jest.MockedFunction<
    typeof database.logAuditEvent
  >;

  const mockAdminUserContext = {
    userId: 'admin-123',
    email: 'admin@example.com',
    name: 'Admin User',
    roles: ['admin' as const],
  };

  const mockDriverUserContext = {
    userId: 'driver-123',
    email: 'driver@example.com',
    name: 'Driver User',
    roles: ['driver' as const],
    agentId: 'agent-1',
  };

  const mockAgent: DeliveryAgent = {
    id: 'agent-1',
    name: 'Test Agent',
    email: 'agent@example.com',
    current_location: { lat: 43.6532, lng: -79.3832 },
    availability_schedule: [{ start: '08:00', end: '16:00' }],
    is_available: true,
    created_at: '2025-01-11T00:00:00Z',
    updated_at: '2025-01-11T00:00:00Z',
  };

  const mockOrder: DeliveryOrder = {
    id: 'order-123',
    store_name: 'Test Store',
    pickup_coordinate: { lat: 43.6532, lng: -79.3832 },
    delivery_coordinate: { lat: 43.6629, lng: -79.3957 },
    pickup_time: '2025-10-30T09:30:00Z',
    status: 'assigned',
    assigned_agent_id: 'agent-1',
    created_at: '2025-01-11T00:00:00Z',
    updated_at: '2025-01-11T01:00:00Z',
  };

  const mockCompletedOrder: DeliveryOrder = {
    ...mockOrder,
    status: 'complete',
    updated_at: '2025-01-11T02:00:00Z',
  };

  const createMockEvent = (
    body?: any,
    userContext: any = mockAdminUserContext
  ): APIGatewayProxyEvent => ({
    body: body ? JSON.stringify(body) : null,
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'POST',
    isBase64Encoded: false,
    path: '/complete',
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {
      authorizer: {
        claims: {
          sub: userContext.userId,
          email: userContext.email,
          name: userContext.name,
          'cognito:groups': userContext.roles[0],
          'custom:agentId': userContext.agentId,
        },
      },
    } as any,
    resource: '',
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUserContext.mockReturnValue(mockAdminUserContext);
    mockRequireRole.mockImplementation(() => {});
    mockGetOrderById.mockResolvedValue(mockOrder);
    mockGetAgentByCognitoId.mockResolvedValue(mockAgent);
    mockUpdateOrder.mockResolvedValue(mockCompletedOrder);
    mockLogAuditEvent.mockResolvedValue(undefined);
  });

  describe('Success Cases - Admin', () => {
    it('should complete order successfully as admin', async () => {
      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetUserContext).toHaveBeenCalledWith(event);
      expect(mockRequireRole).toHaveBeenCalledWith(mockAdminUserContext, [
        'admin',
        'driver',
      ]);
      expect(mockGetOrderById).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174000');
      expect(mockUpdateOrder).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174000', 'complete', 'agent-1');
      expect(mockLogAuditEvent).toHaveBeenCalled();

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(mockCompletedOrder);
      expect(body.message).toBe('Order marked as complete');
    });

    it('should allow admin to complete any order', async () => {
      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetAgentByCognitoId).not.toHaveBeenCalled(); // Admin doesn't need agent check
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

  describe('Success Cases - Driver', () => {
    beforeEach(() => {
      mockGetUserContext.mockReturnValue(mockDriverUserContext);
    });

    it('should complete order successfully as driver for own order', async () => {
      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody, mockDriverUserContext);
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetAgentByCognitoId).toHaveBeenCalledWith('driver-123');
      expect(mockUpdateOrder).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174000', 'complete', 'agent-1');

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(mockCompletedOrder);
    });

    it('should verify driver can only complete their own orders', async () => {
      mockGetAgentByCognitoId.mockResolvedValue(mockAgent);

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody, mockDriverUserContext);
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetAgentByCognitoId).toHaveBeenCalledWith('driver-123');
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

    it('should return 404 when order not found', async () => {
      mockGetOrderById.mockResolvedValue(null);

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174999' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(404);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Order not found');
    });

    it('should return 400 when order is already complete', async () => {
      mockGetOrderById.mockResolvedValue(mockCompletedOrder);

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Order is already complete');
    });
  });

  describe('Authorization Errors', () => {
    it('should return 403 when user is not admin or driver', async () => {
      const error = new Error('Access denied. Required roles: admin or driver');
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
      expect(body.message).toBe('Access denied. Required roles: admin or driver');
    });

    it('should return 403 when driver tries to complete another drivers order', async () => {
      mockGetUserContext.mockReturnValue(mockDriverUserContext);

      const error = new Error('You can only complete orders assigned to you');
      error.name = 'AuthorizationError';
      mockGetAgentByCognitoId.mockResolvedValue(mockAgent);
      // Order assigned to different agent
      mockGetOrderById.mockResolvedValue({
        ...mockOrder,
        assigned_agent_id: 'agent-2',
      });

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody, mockDriverUserContext);
      const result = await handler(event);

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Forbidden');
      expect(body.message).toBe('You can only complete orders assigned to you');
    });

    it('should return 403 when driver account not linked to agent', async () => {
      mockGetUserContext.mockReturnValue(mockDriverUserContext);
      const error = new Error('Driver account not linked to an agent');
      error.name = 'AuthorizationError';
      mockGetAgentByCognitoId.mockResolvedValue(null);

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody, mockDriverUserContext);
      const result = await handler(event);

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Forbidden');
      expect(body.message).toBe('Driver account not linked to an agent');
    });
  });

  describe('Server Errors', () => {
    it('should return 500 when database update fails', async () => {
      mockUpdateOrder.mockRejectedValue(new Error('Database connection error'));

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
      expect(body.message).toBe('Database connection error');
    });

    it('should handle unknown errors gracefully', async () => {
      mockUpdateOrder.mockRejectedValue('Unknown error');

      const requestBody = { order_id: '123e4567-e89b-12d3-a456-426614174000' };
      const event = createMockEvent(requestBody);
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
    });

    it('should handle update failure gracefully', async () => {
      mockUpdateOrder.mockResolvedValue(null);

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
