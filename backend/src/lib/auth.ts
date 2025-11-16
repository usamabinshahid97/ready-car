import { APIGatewayProxyEvent } from 'aws-lambda';

/**
 * User roles in the system
 */
export type UserRole = 'admin' | 'driver' | 'viewer';

/**
 * User context extracted from Cognito JWT
 */
export interface UserContext {
  userId: string; // Cognito sub
  email: string;
  name: string;
  roles: UserRole[];
  agentId?: string; // Only populated for drivers (custom:agentId attribute)
}

/**
 * Extract user context from API Gateway event (Cognito authorizer)
 */
export function getUserContext(event: APIGatewayProxyEvent): UserContext {
  const claims = event.requestContext.authorizer?.claims;

  if (!claims) {
    throw new Error('No authorization claims found');
  }

  // Extract Cognito groups (roles)
  const cognitoGroups = claims['cognito:groups'];
  const roles: UserRole[] = [];

  if (typeof cognitoGroups === 'string') {
    // Single group
    if (['admin', 'driver', 'viewer'].includes(cognitoGroups)) {
      roles.push(cognitoGroups as UserRole);
    }
  } else if (Array.isArray(cognitoGroups)) {
    // Multiple groups
    cognitoGroups.forEach((group: string) => {
      if (['admin', 'driver', 'viewer'].includes(group)) {
        roles.push(group as UserRole);
      }
    });
  }

  if (roles.length === 0) {
    throw new Error('No valid roles found for user');
  }

  return {
    userId: claims.sub,
    email: claims.email,
    name: claims.name || claims.email,
    roles,
    agentId: claims['custom:agentId'], // Custom attribute linking driver to agent
  };
}

/**
 * Check if user has any of the required roles
 */
export function hasRole(userContext: UserContext, requiredRoles: UserRole[]): boolean {
  return requiredRoles.some(role => userContext.roles.includes(role));
}

/**
 * Check if user is an admin
 */
export function isAdmin(userContext: UserContext): boolean {
  return userContext.roles.includes('admin');
}

/**
 * Check if user is a driver
 */
export function isDriver(userContext: UserContext): boolean {
  return userContext.roles.includes('driver');
}

/**
 * Check if user is a viewer
 */
export function isViewer(userContext: UserContext): boolean {
  return userContext.roles.includes('viewer');
}

/**
 * Check if user has read access (admin or viewer)
 */
export function hasReadAccess(userContext: UserContext): boolean {
  return hasRole(userContext, ['admin', 'viewer']);
}

/**
 * Check if user has write access (admin only)
 */
export function hasWriteAccess(userContext: UserContext): boolean {
  return hasRole(userContext, ['admin']);
}

/**
 * Throw error if user doesn't have required roles
 */
export function requireRole(userContext: UserContext, requiredRoles: UserRole[]): void {
  if (!hasRole(userContext, requiredRoles)) {
    throw new AuthorizationError(
      `Access denied. Required roles: ${requiredRoles.join(' or ')}`
    );
  }
}

/**
 * Custom authorization error
 */
export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthorizationError';
    // Maintains proper stack trace for where error was thrown (ES6)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, AuthorizationError);
    }
    Object.setPrototypeOf(this, AuthorizationError.prototype);
  }
}

/**
 * Permission definitions for each endpoint
 */
export const PERMISSIONS = {
  // Orders
  GET_ALL_ORDERS: ['admin', 'viewer'] as UserRole[],
  GET_MY_ORDERS: ['driver'] as UserRole[],
  CREATE_ORDER: ['admin'] as UserRole[],
  ASSIGN_ORDER: ['admin'] as UserRole[],
  COMPLETE_ORDER: ['admin', 'driver'] as UserRole[],
  RESET_ORDER: ['admin'] as UserRole[],

  // Agents
  GET_ALL_AGENTS: ['admin', 'viewer'] as UserRole[],
  UPDATE_AVAILABILITY: ['admin', 'driver'] as UserRole[],
  UPDATE_LOCATION: ['admin', 'driver'] as UserRole[],
};

/**
 * Log user action to audit trail
 */
export async function logAuditEvent(
  userContext: UserContext,
  action: string,
  resourceType: string,
  resourceId: string,
  details?: any
): Promise<void> {
  // This would insert into audit_logs table
  // Implementation in database.ts
  console.log('Audit log:', {
    userId: userContext.userId,
    email: userContext.email,
    role: userContext.roles[0],
    action,
    resourceType,
    resourceId,
    details,
    timestamp: new Date().toISOString(),
  });
}
