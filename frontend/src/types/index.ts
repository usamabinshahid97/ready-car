export interface Coordinate {
  lat: number;
  lng: number;
}

export interface TimeRange {
  start: string;
  end: string;
}

export type OrderStatus = 'unassigned' | 'assigned' | 'complete';

export interface DeliveryOrder {
  id: string;
  store_name: string;
  pickup_coordinate: Coordinate;
  delivery_coordinate: Coordinate;
  pickup_time: string;
  status: OrderStatus;
  assigned_agent_id: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DeliveryAgent {
  id: string;
  name: string;
  current_location: Coordinate;
  availability_schedule: TimeRange[];
  is_available: boolean;
  active_order_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
