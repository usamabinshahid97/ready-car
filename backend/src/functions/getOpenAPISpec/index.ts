import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import * as fs from 'fs';
import * as path from 'path';

/**
 * GET /openapi.yaml
 * Returns the OpenAPI specification file
 * No authentication required - public documentation
 */
export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('GET /openapi.yaml - Serving OpenAPI specification');

  try {
    // Read the openapi.yaml file from the deployment package
    const openapiPath = path.join(__dirname, 'openapi.yaml');

    if (!fs.existsSync(openapiPath)) {
      console.error('openapi.yaml not found at:', openapiPath);
      return {
        statusCode: 404,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'NotFoundError',
          message: 'OpenAPI specification not found',
        }),
      };
    }

    const openapiContent = fs.readFileSync(openapiPath, 'utf-8');

    // Determine content type based on request
    const acceptHeader = event.headers?.Accept || event.headers?.accept || '';
    const isJsonRequested = acceptHeader.includes('application/json');

    return {
      statusCode: 200,
      headers: {
        'Content-Type': isJsonRequested ? 'application/json' : 'application/x-yaml',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
      },
      body: openapiContent,
    };
  } catch (error) {
    console.error('Error serving OpenAPI spec:', error);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: false,
        error: 'InternalServerError',
        message: 'Failed to serve OpenAPI specification',
      }),
    };
  }
};
