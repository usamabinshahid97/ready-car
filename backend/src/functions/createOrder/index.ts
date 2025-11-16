import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { createOrder, logAuditEvent } from '../../lib/database';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { validateCreateOrderRequest, ValidationError } from '../../lib/validation';
import { ApiResponse, CreateOrderRequest } from '../../types';

/**
 * POST /orders
 * Creates a new delivery order
 * Request body: { pickup_coordinate, delivery_coordinate, pickup_time, store_name }
 * Role: admin only
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('POST /orders - Event:', JSON.stringify(event));

  try {
    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Check authorization - only admin can create orders
    requireRole(userContext, ['admin']);

    // Parse request body
    if (!event.body) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Request body is required',
        } as ApiResponse),
      };
    }

    const body: CreateOrderRequest = JSON.parse(event.body);

    // Validate request
    validateCreateOrderRequest(body);

    // Create order
    const order = await createOrder(
      body.store_name,
      body.pickup_coordinate,
      body.delivery_coordinate,
      body.pickup_time
    );

    // Log audit event
    await logAuditEvent(
      userContext.userId,
      userContext.email,
      userContext.roles[0],
      'create_order',
      'order',
      order.id,
      {
        store_name: body.store_name,
        pickup_time: body.pickup_time,
      }
    );

    return {
      statusCode: 201,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: true,
        data: order,
        message: 'Order created successfully',
      } as ApiResponse),
    };
  } catch (error) {
    console.error('Error creating order:', error);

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

    if (error instanceof ValidationError) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Validation error',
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
