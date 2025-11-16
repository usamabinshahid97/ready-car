import { Pool, PoolClient } from 'pg';
import {
  DeliveryOrder,
  DeliveryAgent,
  OrderRow,
  AgentRow,
  OrderStatus,
  AgentWithOrderCount,
  Coordinate,
} from '../types';

/**
 * Database connection pool
 * Connection details are provided via environment variables
 */
let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || '5432'),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
      ssl: {
        rejectUnauthorized: false, // Required for RDS - uses self-signed certificate
      },
    });
  }
  return pool;
}

/**
 * Convert database row to DeliveryOrder object
 */
export function rowToOrder(row: OrderRow): DeliveryOrder {
  return {
    id: row.id,
    store_name: row.store_name,
    pickup_coordinate: {
      lat: parseFloat(row.pickup_lat as any),
      lng: parseFloat(row.pickup_lng as any),
    },
    delivery_coordinate: {
      lat: parseFloat(row.delivery_lat as any),
      lng: parseFloat(row.delivery_lng as any),
    },
    pickup_time: row.pickup_time.toISOString(),
    status: row.status,
    assigned_agent_id: row.assigned_agent_id,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

/**
 * Convert database row to DeliveryAgent object
 */
export function rowToAgent(row: AgentRow): DeliveryAgent {
  // Transform availability_schedule from JSONB object to TimeRange array
  let schedule: any[] = [];
  if (row.availability_schedule) {
    const scheduleData = row.availability_schedule as any;
    // If it's already an array, use it
    if (Array.isArray(scheduleData)) {
      schedule = scheduleData;
    } else {
      // Convert object {"monday": "09:00-17:00"} to array of TimeRange
      schedule = Object.values(scheduleData).map((timeRange: any) => {
        const [start, end] = timeRange.split('-');
        return { start, end };
      });
    }
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    current_location: {
      lat: parseFloat(row.current_lat as any),
      lng: parseFloat(row.current_lng as any),
    },
    availability_schedule: schedule,
    is_available: row.is_available,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

/**
 * Get all orders, optionally filtered by status
 */
export async function getOrders(status?: OrderStatus): Promise<DeliveryOrder[]> {
  const pool = getPool();

  let query = 'SELECT * FROM orders';
  const params: any[] = [];

  if (status) {
    query += ' WHERE status = $1';
    params.push(status);
  }

  query += ' ORDER BY pickup_time ASC';

  const result = await pool.query<OrderRow>(query, params);
  return result.rows.map(rowToOrder);
}

/**
 * Get order by ID
 */
export async function getOrderById(orderId: string): Promise<DeliveryOrder | null> {
  const pool = getPool();
  const result = await pool.query<OrderRow>(
    'SELECT * FROM orders WHERE id = $1',
    [orderId]
  );

  return result.rows.length > 0 ? rowToOrder(result.rows[0]) : null;
}

/**
 * Create a new order
 */
export async function createOrder(
  storeName: string,
  pickupCoordinate: Coordinate,
  deliveryCoordinate: Coordinate,
  pickupTime: string
): Promise<DeliveryOrder> {
  const pool = getPool();
  const id = require('uuid').v4();

  const result = await pool.query<OrderRow>(
    `INSERT INTO orders (
      id, store_name, pickup_lat, pickup_lng,
      delivery_lat, delivery_lng, pickup_time, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *`,
    [
      id,
      storeName,
      pickupCoordinate.lat,
      pickupCoordinate.lng,
      deliveryCoordinate.lat,
      deliveryCoordinate.lng,
      pickupTime,
      'unassigned',
    ]
  );

  return rowToOrder(result.rows[0]);
}

/**
 * Update order status and assigned agent
 */
export async function updateOrder(
  orderId: string,
  status: OrderStatus,
  assignedAgentId: string | null = null
): Promise<DeliveryOrder | null> {
  const pool = getPool();

  const result = await pool.query<OrderRow>(
    `UPDATE orders
     SET status = $1, assigned_agent_id = $2, updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [status, assignedAgentId, orderId]
  );

  return result.rows.length > 0 ? rowToOrder(result.rows[0]) : null;
}

/**
 * Get all agents with their active order counts
 */
export async function getAgentsWithOrderCount(): Promise<AgentWithOrderCount[]> {
  const pool = getPool();

  const result = await pool.query<AgentRow & { active_order_count: string }>(
    `SELECT
      a.*,
      COUNT(o.id) FILTER (WHERE o.status = 'assigned') as active_order_count
     FROM agents a
     LEFT JOIN orders o ON a.id = o.assigned_agent_id
     GROUP BY a.id
     ORDER BY a.name ASC`
  );

  return result.rows.map(row => ({
    ...rowToAgent(row),
    active_order_count: parseInt(row.active_order_count || '0'),
  }));
}

/**
 * Get agent by ID
 */
export async function getAgentById(agentId: string): Promise<DeliveryAgent | null> {
  const pool = getPool();
  const result = await pool.query<AgentRow>(
    'SELECT * FROM agents WHERE id = $1',
    [agentId]
  );

  return result.rows.length > 0 ? rowToAgent(result.rows[0]) : null;
}

/**
 * Get available agents for a specific pickup time
 * Returns agents who:
 * 1. Have availability that covers the pickup time
 * 2. Have fewer than 3 active assigned orders
 * 3. Are marked as available
 */
export async function getAvailableAgents(
  pickupTime: Date
): Promise<AgentWithOrderCount[]> {
  const pool = getPool();

  // Extract time portion from pickup_time
  const pickupHour = pickupTime.getUTCHours();
  const pickupMinute = pickupTime.getUTCMinutes();
  const pickupTimeStr = `${pickupHour.toString().padStart(2, '0')}:${pickupMinute.toString().padStart(2, '0')}`;

  const result = await pool.query<AgentRow & { active_order_count: string }>(
    `SELECT
      a.*,
      COUNT(o.id) FILTER (WHERE o.status = 'assigned') as active_order_count
     FROM agents a
     LEFT JOIN orders o ON a.id = o.assigned_agent_id
     WHERE a.is_available = true
     GROUP BY a.id
     HAVING COUNT(o.id) FILTER (WHERE o.status = 'assigned') < 3`
  );

  // Filter by availability schedule in application code
  // (Complex JSONB querying would make this harder in PostgreSQL)
  const agents = result.rows.map(row => ({
    ...rowToAgent(row),
    active_order_count: parseInt(row.active_order_count || '0'),
  }));

  return agents.filter(agent => {
    return agent.availability_schedule.some(schedule => {
      return pickupTimeStr >= schedule.start && pickupTimeStr <= schedule.end;
    });
  });
}

/**
 * Count active orders for a specific agent
 */
export async function getAgentActiveOrderCount(agentId: string): Promise<number> {
  const pool = getPool();

  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count
     FROM orders
     WHERE assigned_agent_id = $1 AND status = 'assigned'`,
    [agentId]
  );

  return parseInt(result.rows[0].count);
}

/**
 * Execute a transaction
 */
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get agent by Cognito user ID
 */
export async function getAgentByCognitoId(cognitoUserId: string): Promise<DeliveryAgent | null> {
  const pool = getPool();
  const result = await pool.query<AgentRow>(
    'SELECT * FROM agents WHERE cognito_user_id = $1',
    [cognitoUserId]
  );

  return result.rows.length > 0 ? rowToAgent(result.rows[0]) : null;
}

/**
 * Get orders assigned to a specific agent (for driver role)
 */
export async function getOrdersForAgent(agentId: string): Promise<DeliveryOrder[]> {
  const pool = getPool();
  const result = await pool.query<OrderRow>(
    `SELECT * FROM orders
     WHERE assigned_agent_id = $1 AND status = 'assigned'
     ORDER BY pickup_time ASC`,
    [agentId]
  );

  return result.rows.map(rowToOrder);
}

/**
 * Update agent availability status
 */
export async function updateAgentAvailability(
  agentId: string,
  isAvailable: boolean
): Promise<DeliveryAgent | null> {
  const pool = getPool();
  const result = await pool.query<AgentRow>(
    `UPDATE agents
     SET is_available = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [isAvailable, agentId]
  );

  return result.rows.length > 0 ? rowToAgent(result.rows[0]) : null;
}

/**
 * Update agent location
 */
export async function updateAgentLocation(
  agentId: string,
  latitude: number,
  longitude: number
): Promise<DeliveryAgent | null> {
  const pool = getPool();
  const result = await pool.query<AgentRow>(
    `UPDATE agents
     SET current_lat = $1, current_lng = $2, updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [latitude, longitude, agentId]
  );

  return result.rows.length > 0 ? rowToAgent(result.rows[0]) : null;
}

/**
 * Log audit event to database
 */
export async function logAuditEvent(
  userId: string,
  userEmail: string,
  userRole: string,
  action: string,
  resourceType: string,
  resourceId: string,
  details?: any
): Promise<void> {
  const pool = getPool();

  await pool.query(
    `INSERT INTO audit_logs (user_id, user_email, user_role, action, resource_type, resource_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, userEmail, userRole, action, resourceType, resourceId, details ? JSON.stringify(details) : null]
  );
}

/**
 * Link Cognito user to agent (for driver accounts)
 */
export async function linkAgentToCognito(
  agentId: string,
  cognitoUserId: string,
  email: string
): Promise<void> {
  const pool = getPool();

  await pool.query(
    `UPDATE agents
     SET cognito_user_id = $1, email = $2, updated_at = NOW()
     WHERE id = $3`,
    [cognitoUserId, email, agentId]
  );
}

/**
 * Close the database pool
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
