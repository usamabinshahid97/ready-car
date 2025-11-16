'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/auth-context';
import { LoginForm } from '@/components/login-form';
import { AppHeader } from '@/components/app-header';
import { DriverDashboard } from '@/components/driver-dashboard';
import { OrdersTable } from '@/components/orders-table';
import { AgentsTable } from '@/components/agents-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, Users, Loader2, AlertCircle } from 'lucide-react';

export default function Dashboard() {
  const { isAuthenticated, isLoading: authLoading, isDriver } = useAuth();

  // Show loading while checking authentication
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Show login form if not authenticated
  if (!isAuthenticated) {
    return <LoginForm />;
  }

  // Show driver-specific dashboard for drivers
  if (isDriver()) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader />
        <div className="container mx-auto px-4 py-6">
          <DriverDashboard />
        </div>
        <footer className="border-t mt-12">
          <div className="container mx-auto px-4 py-6 text-center text-sm text-muted-foreground">
            Delivery Order Allocation System - Built with Next.js 14, AWS Lambda & PostgreSQL
          </div>
        </footer>
      </div>
    );
  }

  // Admin/Viewer Dashboard
  return <AdminViewerDashboard />;
}

function AdminViewerDashboard() {
  const {
    data: orders = [],
    isLoading: ordersLoading,
    error: ordersError,
  } = useQuery({
    queryKey: ['orders'],
    queryFn: () => api.getOrders(),
  });

  const {
    data: agents = [],
    isLoading: agentsLoading,
    error: agentsError,
  } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.getAgents(),
  });

  const isLoading = ordersLoading || agentsLoading;
  const hasError = ordersError || agentsError;

  // Calculate stats
  const unassignedCount = orders.filter((o) => o.status === 'unassigned').length;
  const assignedCount = orders.filter((o) => o.status === 'assigned').length;
  const completedCount = orders.filter((o) => o.status === 'complete').length;
  const availableAgents = agents.filter((a) => a.is_available).length;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertCircle className="h-12 w-12 mx-auto mb-4 text-destructive" />
          <h2 className="text-2xl font-bold mb-2">Failed to Load Data</h2>
          <p className="text-muted-foreground mb-4">
            {ordersError ? String(ordersError) : String(agentsError)}
          </p>
          <p className="text-sm text-muted-foreground">
            Please check your API configuration and ensure the backend is running.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      {/* Stats */}
      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Unassigned Orders</CardDescription>
              <CardTitle className="text-3xl">{unassignedCount}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Package className="h-4 w-4" />
                <span>Pending assignment</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Assigned Orders</CardDescription>
              <CardTitle className="text-3xl">{assignedCount}</CardTitle>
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
              <CardDescription>Completed Orders</CardDescription>
              <CardTitle className="text-3xl">{completedCount}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Package className="h-4 w-4" />
                <span>Delivered</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Available Agents</CardDescription>
              <CardTitle className="text-3xl">{availableAgents}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Users className="h-4 w-4" />
                <span>Out of {agents.length} total</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Tables */}
      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 gap-8">
          {/* Orders Table */}
          <Card>
            <CardHeader>
              <CardTitle>Delivery Orders</CardTitle>
              <CardDescription>
                View and manage all delivery orders. Assign unassigned orders to available
                agents.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <OrdersTable orders={orders} agents={agents} />
            </CardContent>
          </Card>

          {/* Agents Table */}
          <Card>
            <CardHeader>
              <CardTitle>Delivery Agents</CardTitle>
              <CardDescription>
                View agent availability and assigned orders. Complete orders when delivered.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AgentsTable agents={agents} orders={orders} />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t mt-12">
        <div className="container mx-auto px-4 py-6 text-center text-sm text-muted-foreground">
          Delivery Order Allocation System - Built with Next.js 14, AWS Lambda & PostgreSQL
        </div>
      </footer>
    </div>
  );
}
