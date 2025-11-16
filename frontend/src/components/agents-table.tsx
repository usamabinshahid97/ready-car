'use client';

import { useState, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DeliveryAgent, DeliveryOrder } from '@/types';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/auth-context';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { formatCoordinate, cn } from '@/lib/utils';
import { Search, ArrowUpDown, CheckCircle2, XCircle } from 'lucide-react';

interface AgentsTableProps {
  agents: DeliveryAgent[];
  orders: DeliveryOrder[];
}

export function AgentsTable({ agents, orders }: AgentsTableProps) {
  const { isAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<keyof DeliveryAgent>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const queryClient = useQueryClient();

  // Mutation for completing orders
  const completeMutation = useMutation({
    mutationFn: api.completeOrder,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['agents'] });
    },
  });

  // Filtered and sorted agents
  const filteredAgents = useMemo(() => {
    let filtered = agents.filter((agent) => {
      if (searchTerm) {
        const search = searchTerm.toLowerCase();
        return agent.name.toLowerCase().includes(search);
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

      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
      }

      return 0;
    });

    return filtered;
  }, [agents, searchTerm, sortField, sortDirection]);

  const handleSort = (field: keyof DeliveryAgent) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Get assigned orders for an agent
  const getAgentOrders = (agentId: string) => {
    return orders.filter(
      (order) => order.assigned_agent_id === agentId && order.status === 'assigned'
    );
  };

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by agent name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Table */}
      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left p-3 font-medium">
                <button
                  onClick={() => handleSort('name')}
                  className="flex items-center gap-1 hover:text-foreground"
                >
                  Name
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="text-left p-3 font-medium">Availability</th>
              <th className="text-left p-3 font-medium">Current Location</th>
              <th className="text-left p-3 font-medium">Status</th>
              <th className="text-left p-3 font-medium">
                <button
                  onClick={() => handleSort('active_order_count' as any)}
                  className="flex items-center gap-1 hover:text-foreground"
                >
                  Assigned Orders
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="text-left p-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredAgents.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center p-8 text-muted-foreground">
                  No agents found
                </td>
              </tr>
            ) : (
              filteredAgents.map((agent) => {
                const agentOrders = getAgentOrders(agent.id);
                const activeOrderCount = agent.active_order_count ?? agentOrders.length;

                return (
                  <tr key={agent.id} className="border-t hover:bg-muted/30">
                    <td className="p-3 font-medium">{agent.name}</td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {agent.availability_schedule.map((schedule, idx) => (
                        <div key={idx}>
                          {schedule.start} - {schedule.end}
                        </div>
                      ))}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {formatCoordinate(
                        agent.current_location.lat,
                        agent.current_location.lng
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        {agent.is_available ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                            <span className="text-green-600 text-xs font-medium">
                              Available
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4 text-red-600" />
                            <span className="text-red-600 text-xs font-medium">
                              Unavailable
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'px-2 py-1 rounded-full text-xs font-medium border',
                            activeOrderCount >= 3
                              ? 'bg-red-100 text-red-800 border-red-300'
                              : activeOrderCount > 0
                              ? 'bg-blue-100 text-blue-800 border-blue-300'
                              : 'bg-gray-100 text-gray-800 border-gray-300'
                          )}
                        >
                          {activeOrderCount} / 3
                        </span>
                      </div>
                    </td>
                    <td className="p-3">
                      {/* Only admin can complete orders from this view */}
                      {isAdmin() && agentOrders.length > 0 ? (
                        <div className="space-y-1">
                          {agentOrders.map((order) => (
                            <Button
                              key={order.id}
                              size="sm"
                              variant="outline"
                              onClick={() => completeMutation.mutate(order.id)}
                              disabled={completeMutation.isPending}
                              className="w-full justify-start text-xs"
                            >
                              Complete: {order.store_name.slice(0, 15)}...
                            </Button>
                          ))}
                        </div>
                      ) : agentOrders.length > 0 ? (
                        <span className="text-xs text-muted-foreground">
                          {agentOrders.length} active order(s)
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          No active orders
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Results count */}
      <div className="text-sm text-muted-foreground">
        Showing {filteredAgents.length} of {agents.length} agents
      </div>
    </div>
  );
}
