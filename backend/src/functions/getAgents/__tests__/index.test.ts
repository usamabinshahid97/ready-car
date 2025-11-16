import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../index';
import * as database from '../../../lib/database';
import * as auth from '../../../lib/auth';
import { AgentWithOrderCount } from '../../../types';

// Mock dependencies
jest.mock('../../../lib/database');
jest.mock('../../../lib/auth');

describe('getAgents Lambda Handler', () => {
  const mockGetUserContext = auth.getUserContext as jest.MockedFunction<
    typeof auth.getUserContext
  >;
  const mockRequireRole = auth.requireRole as jest.MockedFunction<
    typeof auth.requireRole
  >;
  const mockGetAgentsWithOrderCount = database.getAgentsWithOrderCount as jest.MockedFunction<
    typeof database.getAgentsWithOrderCount
  >;

  const mockUserContext = {
    userId: 'user-123',
    email: 'admin@example.com',
    name: 'Admin User',
    roles: ['admin' as const],
  };

  const mockAgents: AgentWithOrderCount[] = [
    {
      id: 'agent-1',
      name: 'Agent One',
      email: 'agent1@example.com',
      current_location: { lat: 43.6532, lng: -79.3832 },
      availability_schedule: [{ start: '08:00', end: '16:00' }],
      is_available: true,
      active_order_count: 2,
      created_at: '2025-01-11T00:00:00Z',
      updated_at: '2025-01-11T00:00:00Z',
    },
    {
      id: 'agent-2',
      name: 'Agent Two',
      email: 'agent2@example.com',
      current_location: { lat: 43.6420, lng: -79.3720 },
      availability_schedule: [{ start: '09:00', end: '17:00' }],
      is_available: true,
      active_order_count: 1,
      created_at: '2025-01-11T00:00:00Z',
      updated_at: '2025-01-11T00:00:00Z',
    },
    {
      id: 'agent-3',
      name: 'Agent Three',
      email: 'agent3@example.com',
      current_location: { lat: 43.6600, lng: -79.3950 },
      availability_schedule: [{ start: '10:00', end: '18:00' }],
      is_available: false,
      active_order_count: 0,
      created_at: '2025-01-11T00:00:00Z',
      updated_at: '2025-01-11T00:00:00Z',
    },
  ];

  const createMockEvent = (): APIGatewayProxyEvent => ({
    body: null,
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'GET',
    isBase64Encoded: false,
    path: '/agents',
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
    mockGetAgentsWithOrderCount.mockResolvedValue(mockAgents);
  });

  describe('Success Cases', () => {
    it('should get all agents with order counts', async () => {
      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockGetUserContext).toHaveBeenCalledWith(event);
      expect(mockRequireRole).toHaveBeenCalledWith(mockUserContext, ['admin', 'viewer']);
      expect(mockGetAgentsWithOrderCount).toHaveBeenCalled();

      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual(mockAgents);
      expect(body.data.length).toBe(3);
      expect(body.data[0].active_order_count).toBe(2);
      expect(body.data[1].active_order_count).toBe(1);
      expect(body.data[2].active_order_count).toBe(0);
    });

    it('should return empty array when no agents exist', async () => {
      mockGetAgentsWithOrderCount.mockResolvedValue([]);

      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data).toEqual([]);
    });

    it('should allow viewer role to get agents', async () => {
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

    it('should return agents with complete data structure', async () => {
      const event = createMockEvent();
      const result = await handler(event);

      const body = JSON.parse(result.body);
      const agent = body.data[0];

      expect(agent).toHaveProperty('id');
      expect(agent).toHaveProperty('name');
      expect(agent).toHaveProperty('email');
      expect(agent).toHaveProperty('current_location');
      expect(agent.current_location).toHaveProperty('lat');
      expect(agent.current_location).toHaveProperty('lng');
      expect(agent).toHaveProperty('availability_schedule');
      expect(Array.isArray(agent.availability_schedule)).toBe(true);
      expect(agent).toHaveProperty('is_available');
      expect(agent).toHaveProperty('active_order_count');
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

    it('should not allow driver role to get all agents', async () => {
      mockGetUserContext.mockReturnValue({
        ...mockUserContext,
        roles: ['driver'],
      });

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
    });
  });

  describe('Server Errors', () => {
    it('should return 500 when database query fails', async () => {
      mockGetAgentsWithOrderCount.mockRejectedValue(
        new Error('Database connection error')
      );

      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
      expect(body.message).toBe('Database connection error');
    });

    it('should handle unknown errors gracefully', async () => {
      mockGetAgentsWithOrderCount.mockRejectedValue('Unknown error');

      const event = createMockEvent();
      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.error).toBe('Internal server error');
    });
  });
});
