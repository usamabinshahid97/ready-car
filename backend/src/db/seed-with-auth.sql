-- Seed data for Delivery Order Allocation System with Authentication
-- Note: Cognito users must be created separately via AWS Console or CLI
-- These agent records will be linked to Cognito users after user creation

-- Clear existing data (for development/testing)
TRUNCATE TABLE audit_logs CASCADE;
TRUNCATE TABLE orders CASCADE;
TRUNCATE TABLE agents CASCADE;

-- Insert sample delivery agents (drivers)
-- Note: cognito_user_id and email will be updated after creating Cognito users
INSERT INTO agents (id, name, email, cognito_user_id, current_lat, current_lng, availability_schedule, is_available) VALUES
('agt-2001', 'Alice Green', 'alice.green@example.com', NULL, 43.6890, -79.3500, '[{"start": "08:00", "end": "16:00"}]'::jsonb, true),
('agt-2002', 'Brian Singh', 'brian.singh@example.com', NULL, 43.6420, -79.3720, '[{"start": "09:00", "end": "17:00"}]'::jsonb, true),
('agt-2003', 'Carla Mendes', 'carla.mendes@example.com', NULL, 43.6600, -79.3950, '[{"start": "10:00", "end": "18:00"}]'::jsonb, true);

-- Insert sample delivery orders
INSERT INTO orders (id, store_name, pickup_lat, pickup_lng, delivery_lat, delivery_lng, pickup_time, status, assigned_agent_id, created_by) VALUES
('ord-1001', 'FreshMart Downtown', 43.6532, -79.3832, 43.6629, -79.3957, '2025-11-10T09:30:00Z', 'unassigned', NULL, NULL),
('ord-1002', 'PharmaPlus West', 43.7000, -79.4000, 43.7100, -79.4200, '2025-11-10T10:15:00Z', 'unassigned', NULL, NULL),
('ord-1003', 'TechWorld Electronics', 43.6400, -79.3800, 43.6500, -79.3600, '2025-11-10T11:00:00Z', 'assigned', 'agt-2002', NULL),
('ord-1004', 'City Bakery', 43.6700, -79.3900, 43.6780, -79.4010, '2025-11-10T12:00:00Z', 'unassigned', NULL, NULL),
('ord-1005', 'EcoGrocer East', 43.6900, -79.3400, 43.7050, -79.3300, '2025-11-10T08:45:00Z', 'assigned', 'agt-2001', NULL),
('ord-1006', 'Gourmet Deli', 43.6450, -79.3805, 43.6510, -79.3900, '2025-11-10T15:30:00Z', 'unassigned', NULL, NULL),
('ord-1007', 'QuickMed North', 43.7250, -79.4100, 43.7320, -79.4020, '2025-11-10T13:15:00Z', 'unassigned', NULL, NULL),
('ord-1008', 'PetWorld Supplies', 43.6405, -79.4200, 43.6450, -79.4350, '2025-11-10T14:00:00Z', 'unassigned', NULL, NULL);

-- Verify data insertion
SELECT 'Agents inserted:' as message, COUNT(*) as count FROM agents;
SELECT 'Orders inserted:' as message, COUNT(*) as count FROM orders;
SELECT 'Unassigned orders:' as message, COUNT(*) as count FROM orders WHERE status = 'unassigned';
SELECT 'Assigned orders:' as message, COUNT(*) as count FROM orders WHERE status = 'assigned';

-- Display agent information
SELECT
    id,
    name,
    email,
    is_available,
    (SELECT COUNT(*) FROM orders WHERE assigned_agent_id = agents.id AND status = 'assigned') as active_orders
FROM agents
ORDER BY name;
