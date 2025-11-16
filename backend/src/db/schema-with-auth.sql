-- Enhanced Database schema with User Authentication Support
-- PostgreSQL with PostGIS extension for geospatial queries

-- Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- Create orders table
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY,
    store_name VARCHAR(255) NOT NULL,
    pickup_lat DECIMAL(10, 8) NOT NULL,
    pickup_lng DECIMAL(11, 8) NOT NULL,
    delivery_lat DECIMAL(10, 8) NOT NULL,
    delivery_lng DECIMAL(11, 8) NOT NULL,
    pickup_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('unassigned', 'assigned', 'complete')),
    assigned_agent_id UUID,
    created_by VARCHAR(255), -- Cognito user ID who created the order
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create agents table (drivers)
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE, -- Links to Cognito user email
    cognito_user_id VARCHAR(255) UNIQUE, -- Links to Cognito sub (user ID)
    current_lat DECIMAL(10, 8) NOT NULL,
    current_lng DECIMAL(11, 8) NOT NULL,
    availability_schedule JSONB NOT NULL,
    is_available BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create audit log table (track who did what)
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id VARCHAR(255) NOT NULL, -- Cognito user ID
    user_email VARCHAR(255),
    user_role VARCHAR(50),
    action VARCHAR(100) NOT NULL, -- e.g., 'assign_order', 'complete_order'
    resource_type VARCHAR(50) NOT NULL, -- e.g., 'order', 'agent'
    resource_id UUID,
    details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for optimized queries

-- Orders indexes
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_pickup_time ON orders(pickup_time);
CREATE INDEX IF NOT EXISTS idx_orders_assigned_agent ON orders(assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_orders_status_agent ON orders(status, assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_by ON orders(created_by);

-- Agents indexes
CREATE INDEX IF NOT EXISTS idx_agents_is_available ON agents(is_available);
CREATE INDEX IF NOT EXISTS idx_agents_email ON agents(email);
CREATE INDEX IF NOT EXISTS idx_agents_cognito_user_id ON agents(cognito_user_id);
CREATE INDEX IF NOT EXISTS idx_agents_availability_schedule ON agents USING GIN(availability_schedule);

-- Geospatial indexes
CREATE INDEX IF NOT EXISTS idx_orders_pickup_location ON orders USING GIST(
    ST_MakePoint(pickup_lng, pickup_lat)
);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_location ON orders USING GIST(
    ST_MakePoint(delivery_lng, delivery_lat)
);
CREATE INDEX IF NOT EXISTS idx_agents_current_location ON agents USING GIST(
    ST_MakePoint(current_lng, current_lat)
);

-- Audit logs indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers to automatically update updated_at
CREATE TRIGGER update_orders_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_agents_updated_at
    BEFORE UPDATE ON agents
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Comments for documentation
COMMENT ON TABLE orders IS 'Delivery orders with pickup and delivery coordinates';
COMMENT ON TABLE agents IS 'Delivery agents (drivers) with current location and availability';
COMMENT ON TABLE audit_logs IS 'Audit trail of all user actions';

COMMENT ON COLUMN orders.status IS 'Order status: unassigned, assigned, or complete';
COMMENT ON COLUMN agents.availability_schedule IS 'Array of time ranges in JSON format: [{"start": "HH:mm", "end": "HH:mm"}]';
COMMENT ON COLUMN agents.cognito_user_id IS 'Links to AWS Cognito user sub (for drivers)';
