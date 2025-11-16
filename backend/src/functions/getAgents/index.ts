import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAgentsWithOrderCount } from '../../lib/database';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { ApiResponse } from '../../types';

/**
 * GET /agents
 * Returns all delivery agents with their current status and active order count
 * Role: admin, viewer
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('GET /agents - Event:', JSON.stringify(event));

  try {
    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Check authorization - only admin and viewer can see all agents
    requireRole(userContext, ['admin', 'viewer']);

    const agents = await getAgentsWithOrderCount();

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: true,
        data: agents,
      } as ApiResponse),
    };
  } catch (error) {
    console.error('Error fetching agents:', error);

    if (error instanceof AuthorizationError) {
      return {
        statusCode: 403,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Forbidden',
          message: error.message,
        } as ApiResponse),
      };
    }

    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: false,
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      } as ApiResponse),
    };
  }
};
