import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import {
  getOrderById,
  updateOrder,
  getAvailableAgents,
  withTransaction,
  logAuditEvent,
} from '../../lib/database';
import { findClosestAgent } from '../../lib/distance';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { validateOrderIdRequest, ValidationError } from '../../lib/validation';
import { ApiResponse, AssignOrderRequest } from '../../types';

const snsClient = new SNSClient({ region: process.env.AWS_REGION || 'us-east-1' });
const eventBridgeClient = new EventBridgeClient({ region: process.env.AWS_REGION || 'us-east-1' });

/**
 * POST /assign
 * Assigns an order to the closest available agent
 * Request body: { order_id }
 * Role: admin only
 *
 * Logic:
 * 1. Find available agents whose availability covers the order's pickup time
 * 2. Filter agents with fewer than 3 active orders
 * 3. If multiple agents qualify, assign the closest agent (by distance to pickup location)
 * 4. Update order.status = "assigned" and set assigned_agent_id
 * 5. Send SNS notification (bonus feature)
 * 6. Log event to EventBridge for S3 logging (bonus feature)
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('POST /assign - Event:', JSON.stringify(event));

  try {
    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Check authorization - only admin can assign orders
    requireRole(userContext, ['admin']);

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

    const body: AssignOrderRequest = JSON.parse(event.body);
    validateOrderIdRequest(body);

    // Use transaction to ensure data consistency
    const result = await withTransaction(async (_client) => {
      // Get the order
      const order = await getOrderById(body.order_id);

      if (!order) {
        throw new ValidationError('Order not found');
      }

      if (order.status !== 'unassigned') {
        throw new ValidationError(`Order is already ${order.status}`);
      }

      // Get available agents for this pickup time
      const pickupTime = new Date(order.pickup_time);
      const availableAgents = await getAvailableAgents(pickupTime);

      if (availableAgents.length === 0) {
        throw new ValidationError(
          'No available agents found for the requested pickup time'
        );
      }

      // Find the closest agent to the pickup location
      const closestAgent = findClosestAgent(order.pickup_coordinate, availableAgents);

      if (!closestAgent) {
        throw new ValidationError('Failed to find closest agent');
      }

      // Update the order with the assigned agent
      const updatedOrder = await updateOrder(
        body.order_id,
        'assigned',
        closestAgent.id
      );

      if (!updatedOrder) {
        throw new Error('Failed to update order');
      }

      return {
        order: updatedOrder,
        agent: closestAgent,
      };
    });

    // Log audit event
    await logAuditEvent(
      userContext.userId,
      userContext.email,
      userContext.roles[0],
      'assign_order',
      'order',
      result.order.id,
      {
        agentId: result.agent.id,
        agentName: result.agent.name,
        storeName: result.order.store_name,
      }
    );

    // Send SNS notification (bonus feature)
    if (process.env.SNS_TOPIC_ARN) {
      try {
        await snsClient.send(
          new PublishCommand({
            TopicArn: process.env.SNS_TOPIC_ARN,
            Subject: 'New Order Assignment',
            Message: JSON.stringify({
              orderId: result.order.id,
              storeName: result.order.store_name,
              agentId: result.agent.id,
              agentName: result.agent.name,
              pickupTime: result.order.pickup_time,
              timestamp: new Date().toISOString(),
            }),
          })
        );
        console.log('SNS notification sent successfully');
      } catch (snsError) {
        console.error('Failed to send SNS notification:', snsError);
        // Don't fail the request if SNS fails
      }
    }

    // Log assignment event to EventBridge for S3 logging (bonus feature)
    if (process.env.EVENT_BUS_NAME) {
      try {
        await eventBridgeClient.send(
          new PutEventsCommand({
            Entries: [
              {
                Source: 'delivery.allocation',
                DetailType: 'OrderAssigned',
                Detail: JSON.stringify({
                  orderId: result.order.id,
                  storeName: result.order.store_name,
                  agentId: result.agent.id,
                  agentName: result.agent.name,
                  pickupTime: result.order.pickup_time,
                  pickupCoordinate: result.order.pickup_coordinate,
                  deliveryCoordinate: result.order.delivery_coordinate,
                  timestamp: new Date().toISOString(),
                }),
                EventBusName: process.env.EVENT_BUS_NAME,
              },
            ],
          })
        );
        console.log('EventBridge event sent successfully');
      } catch (eventBridgeError) {
        console.error('Failed to send EventBridge event:', eventBridgeError);
        // Don't fail the request if EventBridge fails
      }
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: true,
        data: result.order,
        message: `Order assigned to agent ${result.agent.name}`,
      } as ApiResponse),
    };
  } catch (error) {
    console.error('Error assigning order:', error);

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
