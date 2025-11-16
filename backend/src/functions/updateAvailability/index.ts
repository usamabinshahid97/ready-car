import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  updateAgentAvailability,
  getAgentByCognitoId,
  logAuditEvent,
} from '../../lib/database';
import { getUserContext, requireRole, AuthorizationError } from '../../lib/auth';
import { ValidationError } from '../../lib/validation';
import { ApiResponse } from '../../types';

interface UpdateAvailabilityRequest {
  is_available: boolean;
}

/**
 * PUT /availability
 * Updates driver's availability status
 * Role: driver (own status), admin (any driver)
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('PUT /availability - Event:', JSON.stringify(event));

  try {
    // Get user context from Cognito JWT
    const userContext = getUserContext(event);

    // Only drivers and admins can access this endpoint
    requireRole(userContext, ['driver', 'admin']);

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

    const body: UpdateAvailabilityRequest = JSON.parse(event.body);

    if (typeof body.is_available !== 'boolean') {
      throw new ValidationError('is_available must be a boolean');
    }

    // Get agent record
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
          error: 'Driver profile not found',
        } as ApiResponse),
      };
    }

    // Update availability
    const updatedAgent = await updateAgentAvailability(agent.id, body.is_available);

    // Log audit event
    await logAuditEvent(
      userContext.userId,
      userContext.email,
      userContext.roles[0],
      'update_availability',
      'agent',
      agent.id,
      { is_available: body.is_available }
    );

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: true,
        data: updatedAgent,
        message: `Availability updated to ${body.is_available ? 'available' : 'unavailable'}`,
      } as ApiResponse),
    };
  } catch (error) {
    console.error('Error updating availability:', error);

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
