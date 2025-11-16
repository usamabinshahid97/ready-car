# Delivery Order Allocation System - API Documentation

## Overview

The Delivery Order Allocation System API provides endpoints for managing delivery orders, delivery agents, and order assignments. The API uses JWT authentication via AWS Cognito and implements role-based access control.

**Base URL**: `https://api.example.com/dev` (replace with your actual API Gateway URL)

**Authentication**: All endpoints require a valid JWT token in the Authorization header.

```
Authorization: Bearer <JWT_TOKEN>
```

## User Roles

The system supports three user roles:

- **admin**: Full access to all operations (create, read, update, delete)
- **driver**: Can view and complete their own assigned orders, update their availability
- **viewer**: Read-only access to orders and agents

---

## Endpoints

### 1. Create Order

Creates a new delivery order.

**Endpoint**: `POST /orders`

**Authorization**: Admin only

**Request Body**:
```json
{
  "store_name": "Store Name",
  "pickup_coordinate": {
    "lat": 43.6532,
    "lng": -79.3832
  },
  "delivery_coordinate": {
    "lat": 43.6629,
    "lng": -79.3957
  },
  "pickup_time": "2025-12-01T09:30:00Z"
}
```

**Validation Rules**:
- `store_name`: Required, non-empty string
- `pickup_coordinate`: Required, valid coordinate object
  - `lat`: Number between -90 and 90
  - `lng`: Number between -180 and 180
- `delivery_coordinate`: Required, valid coordinate object (same rules as above)
- `pickup_time`: Required, ISO 8601 timestamp in the future

**Success Response** (201):
```json
{
  "success": true,
  "data": {
    "id": "123e4567-e89b-12d3-a456-426614174000",
    "store_name": "Store Name",
    "pickup_coordinate": {
      "lat": 43.6532,
      "lng": -79.3832
    },
    "delivery_coordinate": {
      "lat": 43.6629,
      "lng": -79.3957
    },
    "pickup_time": "2025-12-01T09:30:00Z",
    "status": "unassigned",
    "assigned_agent_id": null,
    "created_at": "2025-11-11T12:00:00Z",
    "updated_at": "2025-11-11T12:00:00Z"
  },
  "message": "Order created successfully"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid request body or validation error
- `403 Forbidden`: User is not an admin
- `500 Internal Server Error`: Server error

---

### 2. Get All Orders

Retrieves all delivery orders, optionally filtered by status.

**Endpoint**: `GET /orders`

**Authorization**: Admin, Viewer

**Query Parameters**:
- `status` (optional): Filter by order status
  - Values: `assigned`, `unassigned`, `complete`

**Example Requests**:
```
GET /orders
GET /orders?status=unassigned
GET /orders?status=assigned
```

**Success Response** (200):
```json
{
  "success": true,
  "data": [
    {
      "id": "123e4567-e89b-12d3-a456-426614174000",
      "store_name": "Store Name",
      "pickup_coordinate": {
        "lat": 43.6532,
        "lng": -79.3832
      },
      "delivery_coordinate": {
        "lat": 43.6629,
        "lng": -79.3957
      },
      "pickup_time": "2025-12-01T09:30:00Z",
      "status": "assigned",
      "assigned_agent_id": "agent-123",
      "created_at": "2025-11-11T12:00:00Z",
      "updated_at": "2025-11-11T12:30:00Z"
    }
  ]
}
```

**Error Responses**:
- `400 Bad Request`: Invalid status parameter
- `403 Forbidden`: User is not admin or viewer
- `500 Internal Server Error`: Server error

---

### 3. Get My Orders (Driver)

Retrieves orders assigned to the authenticated driver.

**Endpoint**: `GET /my-orders`

**Authorization**: Driver only

**Success Response** (200):
```json
{
  "success": true,
  "data": [
    {
      "id": "123e4567-e89b-12d3-a456-426614174000",
      "store_name": "Store Name",
      "pickup_coordinate": {
        "lat": 43.6532,
        "lng": -79.3832
      },
      "delivery_coordinate": {
        "lat": 43.6629,
        "lng": -79.3957
      },
      "pickup_time": "2025-12-01T09:30:00Z",
      "status": "assigned",
      "assigned_agent_id": "agent-123",
      "created_at": "2025-11-11T12:00:00Z",
      "updated_at": "2025-11-11T12:30:00Z"
    }
  ]
}
```

**Error Responses**:
- `403 Forbidden`: User is not a driver or account not linked to an agent
- `500 Internal Server Error`: Server error

---

### 4. Get All Agents

Retrieves all delivery agents with their active order counts.

**Endpoint**: `GET /agents`

**Authorization**: Admin, Viewer

**Success Response** (200):
```json
{
  "success": true,
  "data": [
    {
      "id": "agent-123",
      "name": "John Doe",
      "email": "john@example.com",
      "current_location": {
        "lat": 43.6532,
        "lng": -79.3832
      },
      "availability_schedule": [
        {
          "start": "08:00",
          "end": "16:00"
        }
      ],
      "is_available": true,
      "active_order_count": 2,
      "created_at": "2025-11-11T12:00:00Z",
      "updated_at": "2025-11-11T12:30:00Z"
    }
  ]
}
```

**Error Responses**:
- `403 Forbidden`: User is not admin or viewer
- `500 Internal Server Error`: Server error

---

### 5. Assign Order

Assigns an unassigned order to the closest available agent.

**Endpoint**: `POST /assign`

**Authorization**: Admin only

**Request Body**:
```json
{
  "order_id": "123e4567-e89b-12d3-a456-426614174000"
}
```

**Assignment Logic**:
1. Finds available agents whose availability covers the order's pickup time
2. Filters agents with fewer than 3 active orders
3. Assigns the order to the closest agent (by distance to pickup location)
4. Updates order status to "assigned"
5. Sends SNS notification (if configured)
6. Logs event to EventBridge for S3 logging (if configured)

**Success Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "123e4567-e89b-12d3-a456-426614174000",
    "store_name": "Store Name",
    "pickup_coordinate": {
      "lat": 43.6532,
      "lng": -79.3832
    },
    "delivery_coordinate": {
      "lat": 43.6629,
      "lng": -79.3957
    },
    "pickup_time": "2025-12-01T09:30:00Z",
    "status": "assigned",
    "assigned_agent_id": "agent-123",
    "created_at": "2025-11-11T12:00:00Z",
    "updated_at": "2025-11-11T12:30:00Z"
  },
  "message": "Order assigned to agent John Doe"
}
```

**Error Responses**:
- `400 Bad Request`:
  - Invalid order_id format
  - Order not found
  - Order already assigned or complete
  - No available agents found for the pickup time
- `403 Forbidden`: User is not admin
- `500 Internal Server Error`: Server error

---

### 6. Complete Order

Marks an order as complete.

**Endpoint**: `POST /complete`

**Authorization**: Admin, Driver

**Request Body**:
```json
{
  "order_id": "123e4567-e89b-12d3-a456-426614174000"
}
```

**Authorization Rules**:
- Admin: Can complete any order
- Driver: Can only complete orders assigned to them

**Success Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "123e4567-e89b-12d3-a456-426614174000",
    "store_name": "Store Name",
    "pickup_coordinate": {
      "lat": 43.6532,
      "lng": -79.3832
    },
    "delivery_coordinate": {
      "lat": 43.6629,
      "lng": -79.3957
    },
    "pickup_time": "2025-12-01T09:30:00Z",
    "status": "complete",
    "assigned_agent_id": "agent-123",
    "created_at": "2025-11-11T12:00:00Z",
    "updated_at": "2025-11-11T13:00:00Z"
  },
  "message": "Order marked as complete"
}
```

**Error Responses**:
- `400 Bad Request`:
  - Invalid order_id format
  - Order already complete
- `403 Forbidden`:
  - User is not admin or driver
  - Driver trying to complete another driver's order
  - Driver account not linked to an agent
- `404 Not Found`: Order not found
- `500 Internal Server Error`: Server error

---

### 7. Reset Order

Resets an order back to unassigned status.

**Endpoint**: `POST /reset`

**Authorization**: Admin only

**Request Body**:
```json
{
  "order_id": "123e4567-e89b-12d3-a456-426614174000"
}
```

**Success Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "123e4567-e89b-12d3-a456-426614174000",
    "store_name": "Store Name",
    "pickup_coordinate": {
      "lat": 43.6532,
      "lng": -79.3832
    },
    "delivery_coordinate": {
      "lat": 43.6629,
      "lng": -79.3957
    },
    "pickup_time": "2025-12-01T09:30:00Z",
    "status": "unassigned",
    "assigned_agent_id": null,
    "created_at": "2025-11-11T12:00:00Z",
    "updated_at": "2025-11-11T14:00:00Z"
  },
  "message": "Order has been reset to unassigned"
}
```

**Error Responses**:
- `400 Bad Request`:
  - Invalid order_id format
  - Order not found
  - Order already unassigned
- `403 Forbidden`: User is not admin
- `500 Internal Server Error`: Server error

---

### 8. Update Agent Availability

Updates a delivery agent's availability status and optionally their location.

**Endpoint**: `POST /availability`

**Authorization**: Admin, Driver (drivers can only update their own availability)

**Request Body**:
```json
{
  "is_available": true,
  "current_location": {
    "lat": 43.6532,
    "lng": -79.3832
  }
}
```

**Fields**:
- `is_available`: Required, boolean
- `current_location`: Optional, coordinate object

**Authorization Rules**:
- Admin: Can update any agent's availability
- Driver: Can only update their own availability

**Success Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "agent-123",
    "name": "John Doe",
    "email": "john@example.com",
    "current_location": {
      "lat": 43.6532,
      "lng": -79.3832
    },
    "availability_schedule": [
      {
        "start": "08:00",
        "end": "16:00"
      }
    ],
    "is_available": true,
    "created_at": "2025-11-11T12:00:00Z",
    "updated_at": "2025-11-11T14:30:00Z"
  },
  "message": "Availability updated successfully"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid request body or invalid coordinates
- `403 Forbidden`:
  - User is not admin or driver
  - Driver trying to update another driver's availability
  - Driver account not linked to an agent
- `500 Internal Server Error`: Server error

---

## Error Response Format

All error responses follow this format:

```json
{
  "success": false,
  "error": "Error Type",
  "message": "Detailed error message"
}
```

**Common HTTP Status Codes**:
- `200 OK`: Request successful
- `201 Created`: Resource created successfully
- `400 Bad Request`: Invalid request parameters or validation error
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Resource not found
- `500 Internal Server Error`: Server-side error

---

## Data Models

### Coordinate
```typescript
{
  lat: number;  // Latitude (-90 to 90)
  lng: number;  // Longitude (-180 to 180)
}
```

### TimeRange
```typescript
{
  start: string;  // HH:mm format (e.g., "09:00")
  end: string;    // HH:mm format (e.g., "17:00")
}
```

### Order Status
```typescript
type OrderStatus = "unassigned" | "assigned" | "complete";
```

### DeliveryOrder
```typescript
{
  id: string;                          // UUID
  store_name: string;
  pickup_coordinate: Coordinate;
  delivery_coordinate: Coordinate;
  pickup_time: string;                 // ISO 8601 timestamp
  status: OrderStatus;
  assigned_agent_id: string | null;   // UUID or null
  created_at: string;                  // ISO 8601 timestamp
  updated_at: string;                  // ISO 8601 timestamp
}
```

### DeliveryAgent
```typescript
{
  id: string;                          // UUID
  name: string;
  email: string;
  current_location: Coordinate;
  availability_schedule: TimeRange[];
  is_available: boolean;
  active_order_count?: number;        // Only in GET /agents response
  created_at: string;                 // ISO 8601 timestamp
  updated_at: string;                 // ISO 8601 timestamp
}
```

---

## Example Usage

### Create and Assign an Order (Admin)

```bash
# 1. Create an order
curl -X POST https://api.example.com/dev/orders \
  -H "Authorization: Bearer <ADMIN_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "store_name": "Downtown Pizza",
    "pickup_coordinate": {"lat": 43.6532, "lng": -79.3832},
    "delivery_coordinate": {"lat": 43.6629, "lng": -79.3957},
    "pickup_time": "2025-12-01T12:00:00Z"
  }'

# Response: {"success": true, "data": {"id": "order-123", ...}}

# 2. Assign the order to closest available agent
curl -X POST https://api.example.com/dev/assign \
  -H "Authorization: Bearer <ADMIN_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"order_id": "order-123"}'
```

### Driver Workflow

```bash
# 1. Get my assigned orders
curl -X GET https://api.example.com/dev/my-orders \
  -H "Authorization: Bearer <DRIVER_JWT_TOKEN>"

# 2. Update availability/location
curl -X POST https://api.example.com/dev/availability \
  -H "Authorization: Bearer <DRIVER_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "is_available": true,
    "current_location": {"lat": 43.6532, "lng": -79.3832}
  }'

# 3. Complete an order
curl -X POST https://api.example.com/dev/complete \
  -H "Authorization: Bearer <DRIVER_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"order_id": "order-123"}'
```

### View Orders and Agents (Viewer)

```bash
# 1. Get all unassigned orders
curl -X GET "https://api.example.com/dev/orders?status=unassigned" \
  -H "Authorization: Bearer <VIEWER_JWT_TOKEN>"

# 2. Get all agents with their workload
curl -X GET https://api.example.com/dev/agents \
  -H "Authorization: Bearer <VIEWER_JWT_TOKEN>"
```

---

## Rate Limiting

The API implements AWS API Gateway's default rate limiting:
- **Burst**: 5000 requests
- **Rate**: 10000 requests per second

Exceeding these limits will result in a `429 Too Many Requests` response.

---

## CORS Configuration

The API supports CORS with the following headers:
```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization
```

---

## Bonus Features

### SNS Notifications
When an order is assigned, an SNS notification is sent (if `SNS_TOPIC_ARN` environment variable is configured):

```json
{
  "orderId": "order-123",
  "storeName": "Downtown Pizza",
  "agentId": "agent-123",
  "agentName": "John Doe",
  "pickupTime": "2025-12-01T12:00:00Z",
  "timestamp": "2025-11-11T12:30:00Z"
}
```

### EventBridge Logging
Order assignments are logged to EventBridge (if `EVENT_BUS_NAME` is configured) with detail type `OrderAssigned` for downstream processing and S3 archival.

### Audit Logging
All administrative actions (create, assign, complete, reset) are logged to the `audit_logs` database table with:
- User ID and email
- User role
- Action performed
- Resource type and ID
- Timestamp
- Additional details (JSON)

---

## Testing

Run the test suite:
```bash
cd backend
npm test              # Run all tests
npm test:coverage     # Run with coverage report
npm test:watch        # Run in watch mode
```

Current test coverage:
- **78 passing tests** across all handlers
- **100% coverage** for core handlers (createOrder, getOrders, getAgents)
- **83-97% coverage** for complex handlers (assignOrder, completeOrder)

---

## Support

For issues, questions, or feature requests, please contact the development team or create an issue in the project repository.
