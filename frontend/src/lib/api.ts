import {
  DeliveryOrder,
  DeliveryAgent,
  ApiResponse,
  OrderStatus,
} from '@/types';
import { fetchAuthSession } from 'aws-amplify/auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

async function fetchAPI<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = `${API_URL}${endpoint}`;

  // Get JWT token from Amplify auth session
  const session = await fetchAuthSession();
  const idToken = session.tokens?.idToken?.toString() || '';

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${idToken}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
  }

  return response.json();
}

export const api = {
  // GET /orders
  getOrders: async (status?: OrderStatus): Promise<DeliveryOrder[]> => {
    const queryParam = status ? `?status=${status}` : '';
    const response = await fetchAPI<DeliveryOrder[]>(`/orders${queryParam}`);
    return response.data || [];
  },

  // GET /agents
  getAgents: async (): Promise<DeliveryAgent[]> => {
    const response = await fetchAPI<DeliveryAgent[]>('/agents');
    return response.data || [];
  },

  // POST /orders
  createOrder: async (order: {
    store_name: string;
    pickup_coordinate: { lat: number; lng: number };
    delivery_coordinate: { lat: number; lng: number };
    pickup_time: string;
  }): Promise<DeliveryOrder> => {
    const response = await fetchAPI<DeliveryOrder>('/orders', {
      method: 'POST',
      body: JSON.stringify(order),
    });
    return response.data!;
  },

  // POST /assign
  assignOrder: async (orderId: string): Promise<DeliveryOrder> => {
    const response = await fetchAPI<DeliveryOrder>('/assign', {
      method: 'POST',
      body: JSON.stringify({ order_id: orderId }),
    });
    return response.data!;
  },

  // POST /complete
  completeOrder: async (orderId: string): Promise<DeliveryOrder> => {
    const response = await fetchAPI<DeliveryOrder>('/complete', {
      method: 'POST',
      body: JSON.stringify({ order_id: orderId }),
    });
    return response.data!;
  },

  // POST /reset
  resetOrder: async (orderId: string): Promise<DeliveryOrder> => {
    const response = await fetchAPI<DeliveryOrder>('/reset', {
      method: 'POST',
      body: JSON.stringify({ order_id: orderId }),
    });
    return response.data!;
  },

  // GET /my-orders (Driver-specific)
  getMyOrders: async (): Promise<DeliveryOrder[]> => {
    const response = await fetchAPI<DeliveryOrder[]>('/my-orders');
    return response.data || [];
  },

  // PUT /availability (Driver/Admin)
  updateAvailability: async (isAvailable: boolean): Promise<DeliveryAgent> => {
    const response = await fetchAPI<DeliveryAgent>('/availability', {
      method: 'PUT',
      body: JSON.stringify({ is_available: isAvailable }),
    });
    return response.data!;
  },
};
