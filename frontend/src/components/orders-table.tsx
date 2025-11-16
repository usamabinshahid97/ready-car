'use client';

import { useState, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DeliveryOrder, DeliveryAgent } from '@/types';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/auth-context';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { formatDate, formatCoordinate, getStatusColor, cn } from '@/lib/utils';
import { Search, ArrowUpDown, AlertCircle } from 'lucide-react';

interface OrdersTableProps {
  orders: DeliveryOrder[];
  agents: DeliveryAgent[];
}

export function OrdersTable({ orders, agents }: OrdersTableProps) {
  const { isAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<keyof DeliveryOrder>('pickup_time');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [error, setError] = useState<string>('');

  const queryClient = useQueryClient();

  // Mutations
  const assignMutation = useMutation({
    mutationFn: api.assignOrder,
    onSuccess: async () => {
      setError('');
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      await queryClient.invalidateQueries({ queryKey: ['agents'] });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || 'Failed to assign order';
      setError(errorMessage);
      // Auto-hide error after 5 seconds
      setTimeout(() => setError(''), 5000);
    },
  });

  const resetMutation = useMutation({
    mutationFn: api.resetOrder,
    onSuccess: async () => {
      setError('');
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      await queryClient.invalidateQueries({ queryKey: ['agents'] });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || 'Failed to reset order';
      setError(errorMessage);
      // Auto-hide error after 5 seconds
      setTimeout(() => setError(''), 5000);
    },
  });

  // Filtered and sorted orders
  const filteredOrders = useMemo(() => {
    let filtered = orders.filter((order) => {
      // Status filter
      if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false;
      }

      // Search filter
      if (searchTerm) {
        const search = searchTerm.toLowerCase();
        return order.store_name.toLowerCase().includes(search);
      }

      return true;
    });

    // Sort
    filtered.sort((a, b) => {
      const aValue = a[sortField];
      const bValue = b[sortField];

      if (typeof aValue === 'string' && typeof bValue === 'string') {
        return sortDirection === 'asc'
          ? aValue.localeCompare(bValue)
          : bValue.localeCompare(aValue);
      }

      return 0;
    });

    return filtered;
  }, [orders, searchTerm, statusFilter, sortField, sortDirection]);

  const handleSort = (field: keyof DeliveryOrder) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Helper function to get agent name by ID
  const getAgentName = (agentId: string | null): string => {
    if (!agentId) return '-';
    const agent = agents.find(a => a.id === agentId);
    return agent ? agent.name : agentId.slice(0, 8);
  };

  return (
    <div className="space-y-4">
      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by store name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-2">
          {['all', 'unassigned', 'assigned', 'complete'].map((status) => (
            <Button
              key={status}
              variant={statusFilter === status ? 'default' : 'outline'}
              size="sm"
              onClick={() => setStatusFilter(status)}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </Button>
          ))}
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-md flex items-start gap-2 border border-destructive/20">
          <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Table */}
      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left p-3 font-medium" style={{ width: '18%' }}>
                <button
                  onClick={() => handleSort('store_name')}
                  className="flex items-center gap-1 hover:text-foreground"
                >
                  Store
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="text-left p-3 font-medium" style={{ width: '16%' }}>
                <button
                  onClick={() => handleSort('pickup_time')}
                  className="flex items-center gap-1 hover:text-foreground"
                >
                  Pickup Time
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="text-left p-3 font-medium" style={{ width: '12%' }}>
                <button
                  onClick={() => handleSort('status')}
                  className="flex items-center gap-1 hover:text-foreground"
                >
                  Status
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="text-left p-3 font-medium" style={{ width: '15%' }}>Assigned Agent</th>
              <th className="text-left p-3 font-medium" style={{ width: '24%' }}>Location</th>
              <th className="text-left p-3 font-medium" style={{ width: '15%' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center p-8 text-muted-foreground">
                  No orders found
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => (
                <tr key={order.id} className="border-t hover:bg-muted/30">
                  <td className="p-3 font-medium">{order.store_name}</td>
                  <td className="p-3 text-muted-foreground">
                    {formatDate(order.pickup_time)}
                  </td>
                  <td className="p-3">
                    <span
                      className={cn(
                        'px-2 py-1 rounded-full text-xs font-medium border',
                        getStatusColor(order.status)
                      )}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {getAgentName(order.assigned_agent_id)}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    <div>
                      P: {formatCoordinate(order.pickup_coordinate.lat, order.pickup_coordinate.lng)}
                    </div>
                    <div>
                      D: {formatCoordinate(order.delivery_coordinate.lat, order.delivery_coordinate.lng)}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      {/* Only admin can assign and reset orders */}
                      {isAdmin() && order.status === 'unassigned' && (
                        <Button
                          size="sm"
                          onClick={() => assignMutation.mutate(order.id)}
                          disabled={assignMutation.isPending && assignMutation.variables === order.id}
                        >
                          {assignMutation.isPending && assignMutation.variables === order.id ? 'Assigning...' : 'Assign'}
                        </Button>
                      )}
                      {isAdmin() && (order.status === 'assigned' || order.status === 'complete') && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => resetMutation.mutate(order.id)}
                          disabled={resetMutation.isPending && resetMutation.variables === order.id}
                        >
                          {resetMutation.isPending && resetMutation.variables === order.id ? 'Resetting...' : 'Reset'}
                        </Button>
                      )}
                      {!isAdmin() && <span className="text-sm text-muted-foreground">View only</span>}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Results count */}
      <div className="text-sm text-muted-foreground">
        Showing {filteredOrders.length} of {orders.length} orders
      </div>
    </div>
  );
}
