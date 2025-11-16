import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getOrders } from '../../lib/database';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { OrderStatus, ApiResponse } from '../../types';

/**
 * GET /orders
 * Returns all delivery orders, optionally filtered by status
 * Query parameter: status ("assigned" | "unassigned" | "complete")
 * Role: admin, viewer
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('GET /orders - Event:', JSON.stringify(event));

  try {
    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Check authorization - only admin and viewer can see all orders
    requireRole(userContext, ['admin', 'viewer']);

    const status = event.queryStringParameters?.status as OrderStatus | undefined;

    // Validate status if provided
    if (status && !['assigned', 'unassigned', 'complete'].includes(status)) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Invalid status. Must be one of: assigned, unassigned, complete',
        } as ApiResponse),
      };
    }

    const orders = await getOrders(status);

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
    console.error('Error fetching orders:', error);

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
