import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getOrderById, updateOrder, logAuditEvent } from '../../lib/database';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { validateOrderIdRequest, ValidationError } from '../../lib/validation';
import { ApiResponse, ResetOrderRequest } from '../../types';

/**
 * POST /reset
 * Resets an order back to unassigned status
 * Request body: { order_id }
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('POST /reset - Event:', JSON.stringify(event));

  try {
    // Parse and validate request body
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

    const body: ResetOrderRequest = JSON.parse(event.body);
    validateOrderIdRequest(body);

    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Check authorization - only admin can reset orders
    requireRole(userContext, ['admin']);

    // Get the order
    const order = await getOrderById(body.order_id);

    if (!order) {
      return {
        statusCode: 404,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Order not found',
        } as ApiResponse),
      };
    }

    if (order.status === 'unassigned') {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Order is already unassigned',
        } as ApiResponse),
      };
    }

    // Reset order to unassigned and clear assigned agent
    const updatedOrder = await updateOrder(body.order_id, 'unassigned', null);

    if (!updatedOrder) {
      throw new Error('Failed to update order');
    }

    // Log audit event
    await logAuditEvent(
      userContext.userId,
      userContext.email,
      userContext.roles[0],
      'reset_order',
      'order',
      updatedOrder.id,
      {
        storeName: updatedOrder.store_name,
        previousStatus: order.status,
        previousAgentId: order.assigned_agent_id,
      }
    );

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: true,
        data: updatedOrder,
        message: 'Order reset to unassigned',
      } as ApiResponse),
    };
  } catch (error) {
    console.error('Error resetting order:', error);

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
