# Deployment Guide - Cognito + JWT Authentication

Complete step-by-step guide for deploying the Delivery Order Allocation System with AWS Cognito authentication and role-based access control.

## Roles Overview

| Role | Permissions | Use Case |
|------|-------------|----------|
| **Admin** | Full access - create orders, assign, reset, view all | Operations manager |
| **Driver** | View own orders, update availability, complete own deliveries | Delivery person/agent |
| **Viewer** | Read-only access to all orders and agents | Analytics, reporting |

---

## Prerequisites

- AWS Account with admin permissions
- AWS CLI configured (`aws configure`)
- Node.js 20+
- AWS CDK CLI (`npm install -g aws-cdk`)

---

## Step 1: Install Dependencies

```bash
cd ReadyCar

# Install all dependencies
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
cd infrastructure && npm install && cd ..
```

---

## Step 2: Build Backend

```bash
cd backend
npm run build
```

Verify `dist/` directory is created with compiled JavaScript.

---

## Step 3: Deploy Infrastructure with CDK

### 3.1 Bootstrap CDK (First Time Only)

```bash
cd infrastructure
cdk bootstrap
```

### 3.2 Review Changes

```bash
cdk diff
```

### 3.3 Deploy

```bash
cdk deploy
```

Approve changes when prompted. **This will take ~15-20 minutes** (Aurora RDS creation).

### 3.4 Save Output Values

After deployment, save these outputs:

```
DeliveryAllocationStack.UserPoolId = us-east-1_ABC123XYZ
DeliveryAllocationStack.UserPoolClientId = 1a2b3c4d5e6f7g8h9i0j
DeliveryAllocationStack.ApiEndpoint = https://xyz123.execute-api.us-east-1.amazonaws.com/prod/
DeliveryAllocationStack.DatabaseEndpoint = cluster-xyz.us-east-1.rds.amazonaws.com
```

---

## Step 4: Initialize Database

### 4.1 Connect to Database

You need to connect to the RDS instance. Options:

**Option A: Via EC2 Bastion (Recommended)**

1. Launch a small EC2 instance in the same VPC
2. Install PostgreSQL client
3. Connect using the database endpoint

**Option B: AWS Systems Manager Session Manager**

Use Session Manager to connect to a bastion instance.

### 4.2 Get Database Password

```bash
aws secretsmanager get-secret-value \
  --secret-id delivery-allocation-db-credentials \
  --query 'SecretString' --output text | jq -r .password
```

### 4.3 Run Schema

```bash
# Connect to database
psql -h <DatabaseEndpoint> -U postgres -d delivery_allocation

# In psql:
\i /path/to/backend/src/db/schema-with-auth.sql

# Load seed data
\i /path/to/backend/src/db/seed-with-auth.sql
```

Verify:
```sql
SELECT COUNT(*) FROM agents;  -- Should show 3
SELECT COUNT(*) FROM orders;  -- Should show 8
```

---

## Step 5: Create Cognito Users

Now create test users for all 3 roles.

### 5.1 Create Admin User

```bash
# Set variables
USER_POOL_ID="us-east-1_ABC123XYZ"  # From CDK output
REGION="us-east-1"

# Create admin user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username admin@example.com \
  --user-attributes \
    Name=email,Value=admin@example.com \
    Name=email_verified,Value=true \
    Name=name,Value="Admin User" \
  --temporary-password "TempPass123!" \
  --message-action SUPPRESS \
  --region $REGION

# Add to admin group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username admin@example.com \
  --group-name admin \
  --region $REGION

# Set permanent password
aws cognito-idp admin-set-user-password \
  --user-pool-id $USER_POOL_ID \
  --username admin@example.com \
  --password "AdminPass123!" \
  --permanent \
  --region $REGION
```

### 5.2 Create Viewer User

```bash
# Create viewer user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username viewer@example.com \
  --user-attributes \
    Name=email,Value=viewer@example.com \
    Name=email_verified,Value=true \
    Name=name,Value="Viewer User" \
  --temporary-password "TempPass123!" \
  --message-action SUPPRESS \
  --region $REGION

# Add to viewer group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username viewer@example.com \
  --group-name viewer \
  --region $REGION

# Set permanent password
aws cognito-idp admin-set-user-password \
  --user-pool-id $USER_POOL_ID \
  --username viewer@example.com \
  --password "ViewerPass123!" \
  --permanent \
  --region $REGION
```

### 5.3 Create Driver Users (Linked to Agents)

We have 3 agents in the database. Let's create Cognito users for them.

#### Driver 1: Alice Green (agt-2001)

```bash
# Create Cognito user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username alice.green@example.com \
  --user-attributes \
    Name=email,Value=alice.green@example.com \
    Name=email_verified,Value=true \
    Name=name,Value="Alice Green" \
  --temporary-password "TempPass123!" \
  --message-action SUPPRESS \
  --region $REGION

# Add to driver group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username alice.green@example.com \
  --group-name driver \
  --region $REGION

# Set permanent password
aws cognito-idp admin-set-user-password \
  --user-pool-id $USER_POOL_ID \
  --username alice.green@example.com \
  --password "AlicePass123!" \
  --permanent \
  --region $REGION

# Get Cognito user ID (sub)
ALICE_SUB=$(aws cognito-idp admin-get-user \
  --user-pool-id $USER_POOL_ID \
  --username alice.green@example.com \
  --query 'UserAttributes[?Name==`sub`].Value' \
  --output text \
  --region $REGION)

echo "Alice's Cognito sub: $ALICE_SUB"
```

#### Link Alice to Agent in Database

```sql
-- In psql
UPDATE agents
SET cognito_user_id = '<ALICE_SUB>',
    email = 'alice.green@example.com'
WHERE id = 'agt-2001';
```

#### Driver 2: Brian Singh (agt-2002)

```bash
# Create Cognito user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username brian.singh@example.com \
  --user-attributes \
    Name=email,Value=brian.singh@example.com \
    Name=email_verified,Value=true \
    Name=name,Value="Brian Singh" \
  --temporary-password "TempPass123!" \
  --message-action SUPPRESS \
  --region $REGION

aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username brian.singh@example.com \
  --group-name driver \
  --region $REGION

aws cognito-idp admin-set-user-password \
  --user-pool-id $USER_POOL_ID \
  --username brian.singh@example.com \
  --password "BrianPass123!" \
  --permanent \
  --region $REGION

BRIAN_SUB=$(aws cognito-idp admin-get-user \
  --user-pool-id $USER_POOL_ID \
  --username brian.singh@example.com \
  --query 'UserAttributes[?Name==`sub`].Value' \
  --output text \
  --region $REGION)

echo "Brian's Cognito sub: $BRIAN_SUB"
```

Link in database:
```sql
UPDATE agents
SET cognito_user_id = '<BRIAN_SUB>',
    email = 'brian.singh@example.com'
WHERE id = 'agt-2002';
```

#### Driver 3: Carla Mendes (agt-2003)

```bash
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username carla.mendes@example.com \
  --user-attributes \
    Name=email,Value=carla.mendes@example.com \
    Name=email_verified,Value=true \
    Name=name,Value="Carla Mendes" \
  --temporary-password "TempPass123!" \
  --message-action SUPPRESS \
  --region $REGION

aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username carla.mendes@example.com \
  --group-name driver \
  --region $REGION

aws cognito-idp admin-set-user-password \
  --user-pool-id $USER_POOL_ID \
  --username carla.mendes@example.com \
  --password "CarlaPass123!" \
  --permanent \
  --region $REGION

CARLA_SUB=$(aws cognito-idp admin-get-user \
  --user-pool-id $USER_POOL_ID \
  --username carla.mendes@example.com \
  --query 'UserAttributes[?Name==`sub`].Value' \
  --output text \
  --region $REGION)

echo "Carla's Cognito sub: $CARLA_SUB"
```

Link in database:
```sql
UPDATE agents
SET cognito_user_id = '<CARLA_SUB>',
    email = 'carla.mendes@example.com'
WHERE id = 'agt-2003';
```

---

## Step 6: Test API with JWT

### 6.1 Get JWT Token

```bash
# Set variables
USER_POOL_CLIENT_ID="<YourClientId>"  # From CDK output
REGION="us-east-1"

# Login as admin
aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id $USER_POOL_CLIENT_ID \
  --auth-parameters USERNAME=admin@example.com,PASSWORD=AdminPass123! \
  --region $REGION \
  --query 'AuthenticationResult.IdToken' \
  --output text
```

Save the JWT token.

### 6.2 Test Endpoint

```bash
# Set variables
API_URL="<YourApiEndpoint>"  # From CDK output
JWT_TOKEN="<YourJWTToken>"

# Test GET /orders (admin can access)
curl -X GET "$API_URL/orders" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Test GET /agents
curl -X GET "$API_URL/agents" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Test without token (should fail)
curl -X GET "$API_URL/orders"
# Expected: {"message":"Unauthorized"}
```

---

## Step 7: User Credentials Summary

Save these for testing:

### Admin
- Email: `admin@example.com`
- Password: `AdminPass123!`
- Can: Create orders, assign, reset, view all

### Viewer
- Email: `viewer@example.com`
- Password: `ViewerPass123!`
- Can: View all orders and agents (read-only)

### Drivers
1. **Alice Green**
   - Email: `alice.green@example.com`
   - Password: `AlicePass123!`
   - Agent ID: `agt-2001`

2. **Brian Singh**
   - Email: `brian.singh@example.com`
   - Password: `BrianPass123!`
   - Agent ID: `agt-2002`

3. **Carla Mendes**
   - Email: `carla.mendes@example.com`
   - Password: `CarlaPass123!`
   - Agent ID: `agt-2003`

---

## Step 8: Frontend Configuration

Frontend integration guide will be provided in the next document.

The frontend will use AWS Amplify to:
1. Login users
2. Get JWT tokens
3. Send tokens in Authorization header
4. Show/hide UI based on user role

---

## Testing Different Roles

### As Admin
```bash
# Login
TOKEN=$(aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id $USER_POOL_CLIENT_ID \
  --auth-parameters USERNAME=admin@example.com,PASSWORD=AdminPass123! \
  --region $REGION \
  --query 'AuthenticationResult.IdToken' \
  --output text)

# Create order (admin only)
curl -X POST "$API_URL/orders" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "store_name": "Test Store",
    "pickup_coordinate": {"lat": 43.6532, "lng": -79.3832},
    "delivery_coordinate": {"lat": 43.6629, "lng": -79.3957},
    "pickup_time": "2025-11-10T14:00:00Z"
  }'

# Assign order (admin only)
curl -X POST "$API_URL/assign" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"order_id": "ord-1001"}'
```

### As Viewer
```bash
# Login
TOKEN=$(aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id $USER_POOL_CLIENT_ID \
  --auth-parameters USERNAME=viewer@example.com,PASSWORD=ViewerPass123! \
  --region $REGION \
  --query 'AuthenticationResult.IdToken' \
  --output text)

# Can view orders
curl -X GET "$API_URL/orders" \
  -H "Authorization: Bearer $TOKEN"

# Cannot assign (should get 403)
curl -X POST "$API_URL/assign" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"order_id": "ord-1001"}'
# Expected: 403 Forbidden
```

### As Driver
```bash
# Login as Alice
TOKEN=$(aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id $USER_POOL_CLIENT_ID \
  --auth-parameters USERNAME=alice.green@example.com,PASSWORD=AlicePass123! \
  --region $REGION \
  --query 'AuthenticationResult.IdToken' \
  --output text)

# View only my orders
curl -X GET "$API_URL/my-orders" \
  -H "Authorization: Bearer $TOKEN"

# Update my availability
curl -X PUT "$API_URL/availability" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"is_available": false}'
```

---

## Troubleshooting

### "Unauthorized" Error
- Check JWT token is valid (not expired)
- Verify Authorization header format: `Bearer <token>`
- Token expires after 1 hour by default

### "Forbidden" Error
- User doesn't have required role
- Verify user is in correct Cognito group
- Check Lambda logs in CloudWatch

### "Driver profile not found"
- Agent record not linked to Cognito user
- Run UPDATE query to link cognito_user_id

### Database Connection Issues
- Verify Lambda has VPC access
- Check security groups allow Lambda → RDS
- Verify database credentials

---

## Next Steps

1. ✅ Infrastructure deployed
2. ✅ Users created with roles
3. ✅ API tested
4. ⏳ Frontend integration (next document)
5. ⏳ Production hardening

---

## Security Notes

- Change all passwords in production
- Enable MFA for admin users
- Rotate database credentials regularly
- Use AWS Secrets Manager for sensitive data
- Monitor CloudWatch Logs for unauthorized access

---

**Deployment Complete!** Your system is now secured with Cognito JWT authentication and role-based access control.

Next: Frontend integration guide for Cognito authentication.