'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Package, Loader2, AlertCircle, CheckCircle, MapPin } from 'lucide-react';
import { format } from 'date-fns';

export function DriverDashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: orders = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['my-orders'],
    queryFn: () => api.getMyOrders(),
  });

  const completeOrderMutation = useMutation({
    mutationFn: (orderId: string) => api.completeOrder(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });

  const updateAvailabilityMutation = useMutation({
    mutationFn: (isAvailable: boolean) => api.updateAvailability(isAvailable),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading your orders...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertCircle className="h-12 w-12 mx-auto mb-4 text-destructive" />
          <h2 className="text-2xl font-bold mb-2">Failed to Load Orders</h2>
          <p className="text-muted-foreground">{String(error)}</p>
        </div>
      </div>
    );
  }

  const assignedOrders = orders.filter((o) => o.status === 'assigned');
  const completedOrders = orders.filter((o) => o.status === 'complete');

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Deliveries</CardDescription>
            <CardTitle className="text-3xl">{assignedOrders.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Package className="h-4 w-4" />
              <span>In progress</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completed Today</CardDescription>
            <CardTitle className="text-3xl">{completedOrders.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CheckCircle className="h-4 w-4" />
              <span>Delivered</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Orders</CardDescription>
            <CardTitle className="text-3xl">{orders.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Package className="h-4 w-4" />
              <span>All time</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Orders */}
      <Card>
        <CardHeader>
          <CardTitle>Active Deliveries</CardTitle>
          <CardDescription>
            Orders assigned to you that need to be completed
          </CardDescription>
        </CardHeader>
        <CardContent>
          {assignedOrders.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Package className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>No active deliveries</p>
            </div>
          ) : (
            <div className="space-y-4">
              {assignedOrders.map((order) => (
                <div
                  key={order.id}
                  className="border rounded-lg p-4 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{order.store_name}</h3>
                      <p className="text-sm text-muted-foreground">
                        Order ID: {order.id}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => completeOrderMutation.mutate(order.id)}
                      disabled={completeOrderMutation.isPending}
                    >
                      {completeOrderMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        'Mark Complete'
                      )}
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground mb-1">Pickup Time</p>
                      <p className="font-medium">
                        {format(new Date(order.pickup_time), 'MMM d, h:mm a')}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground mb-1">Status</p>
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        Assigned
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground mb-1 flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> Pickup
                      </p>
                      <p className="font-mono text-xs">
                        {order.pickup_coordinate.lat.toFixed(4)}, {order.pickup_coordinate.lng.toFixed(4)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground mb-1 flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> Delivery
                      </p>
                      <p className="font-mono text-xs">
                        {order.delivery_coordinate.lat.toFixed(4)}, {order.delivery_coordinate.lng.toFixed(4)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Completed Orders */}
      {completedOrders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Completed Deliveries</CardTitle>
            <CardDescription>
              Orders you've successfully delivered
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {completedOrders.map((order) => (
                <div
                  key={order.id}
                  className="border rounded-lg p-3 bg-muted/50"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-medium text-sm">{order.store_name}</h4>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(order.pickup_time), 'MMM d, h:mm a')}
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Complete
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
