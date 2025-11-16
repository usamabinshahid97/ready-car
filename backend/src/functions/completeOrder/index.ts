import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  getOrderById,
  updateOrder,
  getAgentByCognitoId,
  logAuditEvent,
} from '../../lib/database';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { validateOrderIdRequest, ValidationError } from '../../lib/validation';
import { ApiResponse, CompleteOrderRequest } from '../../types';

/**
 * POST /complete
 * Marks an order as complete
 * Request body: { order_id }
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('POST /complete - Event:', JSON.stringify(event));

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

    const body: CompleteOrderRequest = JSON.parse(event.body);
    validateOrderIdRequest(body);

    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Check authorization - admin or driver only
    requireRole(userContext, ['admin', 'driver']);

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

    // If driver, verify they can only complete their own orders
    if (userContext.roles.includes('driver')) {
      const agent = await getAgentByCognitoId(userContext.userId);

      if (!agent) {
        throw new AuthorizationError('Driver account not linked to an agent');
      }

      if (order.assigned_agent_id !== agent.id) {
        throw new AuthorizationError('You can only complete orders assigned to you');
      }
    }

    if (order.status === 'complete') {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'Order is already complete',
        } as ApiResponse),
      };
    }

    // Update order status to complete
    const updatedOrder = await updateOrder(
      body.order_id,
      'complete',
      order.assigned_agent_id
    );

    if (!updatedOrder) {
      throw new Error('Failed to update order');
    }

    // Log audit event
    await logAuditEvent(
      userContext.userId,
      userContext.email,
      userContext.roles[0],
      'complete_order',
      'order',
      updatedOrder.id,
      {
        storeName: updatedOrder.store_name,
        agentId: updatedOrder.assigned_agent_id,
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
        message: 'Order marked as complete',
      } as ApiResponse),
    };
  } catch (error) {
    console.error('Error completing order:', error);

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
