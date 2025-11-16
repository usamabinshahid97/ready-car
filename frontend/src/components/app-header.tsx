'use client';

import { useAuth } from '@/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { LogOut, User, Shield, Truck, Eye } from 'lucide-react';

export function AppHeader() {
  const { user, logout, isAdmin, isDriver, isViewer } = useAuth();

  if (!user) return null;

  const getRoleIcon = () => {
    if (isAdmin()) return <Shield className="h-4 w-4" />;
    if (isDriver()) return <Truck className="h-4 w-4" />;
    if (isViewer()) return <Eye className="h-4 w-4" />;
    return <User className="h-4 w-4" />;
  };

  const getRoleBadge = () => {
    if (isAdmin()) return 'Admin';
    if (isDriver()) return 'Driver';
    if (isViewer()) return 'Viewer';
    return 'User';
  };

  return (
    <header className="border-b bg-background">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Delivery Order Allocation System</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage delivery orders and agents efficiently
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-2 bg-muted rounded-md">
            {getRoleIcon()}
            <div className="text-sm">
              <div className="font-medium">{user.name}</div>
              <div className="text-xs text-muted-foreground">{getRoleBadge()}</div>
            </div>
          </div>

          <Button variant="outline" size="sm" onClick={logout}>
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </div>
    </header>
  );
}
