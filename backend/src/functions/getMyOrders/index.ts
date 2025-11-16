import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getOrdersForAgent, getAgentByCognitoId } from '../../lib/database';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { ApiResponse } from '../../types';

/**
 * GET /my-orders
 * Returns orders assigned to the authenticated driver
 * Role: driver only
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('GET /my-orders - Event:', JSON.stringify(event));

  try {
    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Only drivers can access this endpoint
    requireRole(userContext, ['driver']);

    // Get agent record linked to this Cognito user
    const agent = await getAgentByCognitoId(userContext.userId);

    if (!agent) {
      return {
        statusCode: 404,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Driver profile not found. Please contact administrator.',
        } as ApiResponse),
      };
    }

    // Get orders assigned to this driver
    const orders = await getOrdersForAgent(agent.id);

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: true,
        data: orders,
      } as ApiResponse),
    };
  } catch (error) {
    console.error('Error fetching driver orders:', error);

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
