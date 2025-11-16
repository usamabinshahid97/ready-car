-- Database schema for Delivery Order Allocation System
-- PostgreSQL with PostGIS extension for geospatial queries

-- Enable PostGIS extension for geospatial operations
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
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create agents table
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    current_lat DECIMAL(10, 8) NOT NULL,
    current_lng DECIMAL(11, 8) NOT NULL,
    availability_schedule JSONB NOT NULL,
    is_available BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for optimized queries

-- Index on order status for filtering
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- Index on pickup_time for time-based queries
CREATE INDEX IF NOT EXISTS idx_orders_pickup_time ON orders(pickup_time);

-- Index on assigned_agent_id for agent-order relationships
CREATE INDEX IF NOT EXISTS idx_orders_assigned_agent ON orders(assigned_agent_id);

-- Composite index for filtering assigned orders by agent
CREATE INDEX IF NOT EXISTS idx_orders_status_agent ON orders(status, assigned_agent_id);

-- Index on agent availability
CREATE INDEX IF NOT EXISTS idx_agents_is_available ON agents(is_available);

-- GIN index on availability_schedule JSONB for efficient JSON queries
CREATE INDEX IF NOT EXISTS idx_agents_availability_schedule ON agents USING GIN(availability_schedule);

-- Geospatial indexes using PostGIS for distance calculations
-- These enable fast nearest-neighbor searches
CREATE INDEX IF NOT EXISTS idx_orders_pickup_location ON orders USING GIST(
    ST_MakePoint(pickup_lng, pickup_lat)
);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_location ON orders USING GIST(
    ST_MakePoint(delivery_lng, delivery_lat)
);

CREATE INDEX IF NOT EXISTS idx_agents_current_location ON agents USING GIST(
    ST_MakePoint(current_lng, current_lat)
);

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
COMMENT ON TABLE agents IS 'Delivery agents with current location and availability schedules';
COMMENT ON COLUMN orders.status IS 'Order status: unassigned, assigned, or complete';
COMMENT ON COLUMN agents.availability_schedule IS 'Array of time ranges in JSON format: [{"start": "HH:mm", "end": "HH:mm"}]';
