/**
 * Core data types for the Delivery Order Allocation System
 */

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface TimeRange {
  start: string; // HH:mm format (e.g., "09:00")
  end: string;   // HH:mm format (e.g., "17:00")
}

export type OrderStatus = 'unassigned' | 'assigned' | 'complete';

export interface DeliveryOrder {
  id: string;
  store_name: string;
  pickup_coordinate: Coordinate;
  delivery_coordinate: Coordinate;
  pickup_time: string; // ISO timestamp
  status: OrderStatus;
  assigned_agent_id: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DeliveryAgent {
  id: string;
  name: string;
  email?: string;
  current_location: Coordinate;
  availability_schedule: TimeRange[];
  is_available: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateOrderRequest {
  pickup_coordinate: Coordinate;
  delivery_coordinate: Coordinate;
  pickup_time: string;
  store_name: string;
}

export interface AssignOrderRequest {
  order_id: string;
}

export interface CompleteOrderRequest {
  order_id: string;
}

export interface ResetOrderRequest {
  order_id: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface AgentWithOrderCount extends DeliveryAgent {
  active_order_count: number;
}

// Database row types (with snake_case as stored in DB)
export interface OrderRow {
  id: string;
  store_name: string;
  pickup_lat: number;
  pickup_lng: number;
  delivery_lat: number;
  delivery_lng: number;
  pickup_time: Date;
  status: OrderStatus;
  assigned_agent_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface AgentRow {
  id: string;
  name: string;
  email?: string;
  cognito_user_id?: string;
  current_lat: number;
  current_lng: number;
  availability_schedule: TimeRange[];
  is_available: boolean;
  created_at: Date;
  updated_at: Date;
}
