# Delivery Order Allocation System

A full-stack AWS serverless application for managing delivery orders and agents, featuring automatic allocation based on availability and proximity, with Cognito authentication and interactive Swagger documentation.

## 🏗️ Architecture

### Tech Stack

**Backend:**
- AWS Lambda (Node.js 20 + TypeScript)
- API Gateway (REST API with Cognito JWT authentication)
- RDS PostgreSQL 15.7 (t3.micro - Free Tier with PostGIS)
- AWS CDK for Infrastructure as Code

**Frontend:**
- Next.js 14 (App Router)
- React 18 + TypeScript
- Tailwind CSS
- TanStack Query (React Query)
- AWS Amplify (Cognito integration)

**AWS Services (10 total):**
- Amazon Cognito (User authentication & authorization)
- AWS Lambda (Serverless compute)
- Amazon API Gateway (REST API management)
- Amazon RDS (PostgreSQL database)
- Amazon VPC (Network infrastructure)
- AWS Secrets Manager (Database credentials)
- Amazon SNS (Assignment notifications)
- Amazon EventBridge (Event routing)
- Amazon S3 (Event logging)
- AWS IAM (Access control)

### System Architecture

```
┌──────────────────────────────────────────────┐
│   Frontend Dashboard (Next.js 14)           │
│   - AWS Amplify Auth (Cognito)              │
│   - Role-based UI (admin/driver/viewer)     │
└────────────────┬─────────────────────────────┘
                 │ HTTPS + JWT Token
                 ▼
┌──────────────────────────────────────────────┐
│      API Gateway (REST API)                  │
│  ┌─────────────────────────────────────────┐ │
│  │  Cognito User Pool Authorizer           │ │
│  │  JWT Token Validation                   │ │
│  └─────────────────────────────────────────┘ │
└──────┬───────────────────────────────────────┘
       │
       ├──► Lambda: GET    /orders          (admin, viewer)
       ├──► Lambda: POST   /orders          (admin)
       ├──► Lambda: GET    /agents          (admin, viewer)
       ├──► Lambda: GET    /my-orders       (driver)
       ├──► Lambda: POST   /assign   ──┬──► SNS Topic
       ├──► Lambda: POST   /complete    │    (Notifications)
       ├──► Lambda: POST   /reset       │
       ├──► Lambda: PUT    /availability│
       ├──► Lambda: GET    /docs        │    EventBridge Bus
       └──► Lambda: GET    /openapi.yaml└──► (Order Events) ──► S3 Bucket
                 │                                                (Event Logs)
                 ▼
       ┌──────────────────┐
       │  RDS PostgreSQL  │
       │  15.7 (t3.micro) │
       │  + PostGIS       │
       │  Public Subnet   │
       └──────────────────┘
```

### Authentication Flow

```
User Login ──► Cognito User Pool ──► JWT Token ──► API Gateway ──► Lambda
                    │                                │
                    └─── User Groups:                └─── Role Validation
                         - admin                          in Lambda
                         - driver
                         - viewer
```

## 📋 Features

### Core Features
- ✅ REST API with 8 business endpoints + 2 documentation endpoints (10 total)
- ✅ Cognito JWT authentication with role-based access control (admin/driver/viewer)
- ✅ Automatic order allocation based on agent availability and proximity
- ✅ Agent capacity management (max 3 active orders per agent)
- ✅ Real-time dashboard with role-specific views
- ✅ Status filtering and tracking (unassigned, assigned, complete)
- ✅ Interactive Swagger/OpenAPI 3.0 documentation

### Senior-Level Requirements
- ✅ AWS Cognito authentication via API Gateway
- ✅ AWS CDK Infrastructure as Code
- ✅ Comprehensive unit tests with Jest
- ✅ Architecture diagrams
- ✅ Production-ready deployment configuration
- ✅ Complete API documentation with Swagger

### Bonus Features
- ✅ Role-based access control (RBAC) with 3 user roles
- ✅ Driver-specific dashboard and endpoints
- ✅ Search and filter functionality in dashboard
- ✅ Optimized database schema with strategic indexes (B-tree, GiST, GIN)
- ✅ SNS notifications for new assignments
- ✅ EventBridge + Lambda trigger for S3 event logging
- ✅ Audit logging for admin actions
- ✅ Email notifications via SES
- ✅ Free Tier optimized (no NAT Gateway, t3.micro RDS)

## 📚 API Documentation

The API is fully documented using **OpenAPI 3.0** (Swagger) with an interactive UI for testing endpoints.

### Accessing the Documentation

After deployment, access the **Swagger UI** at:

```
https://your-api-id.execute-api.region.amazonaws.com/prod/docs
```

The deployment outputs will show the exact URL as `SwaggerDocsURL`.

### Features

- **Interactive API Explorer**: Test all 8 endpoints directly from the browser
- **Complete Documentation**: Request/response schemas, parameters, and examples
- **Authentication Guide**: Cognito JWT token setup instructions
- **Example Payloads**: Sample requests for every endpoint
- **Live Testing**: "Try it out" functionality with your JWT token
- **Downloadable Spec**: Export OpenAPI spec for Postman, Insomnia, etc.

### OpenAPI Specification

Raw specification (YAML format):
```
https://your-api-id.execute-api.region.amazonaws.com/prod/openapi.yaml
```

Import this URL into API clients like Postman or Insomnia for instant API integration.

### Local Documentation

```bash
# View the OpenAPI spec locally
cat openapi.yaml
```

## 🚀 Getting Started

### Prerequisites

- Node.js 20+ and npm
- AWS CLI configured with appropriate credentials
- AWS CDK CLI: `npm install -g aws-cdk`
- PostgreSQL client (optional, for database management)

### Project Structure

```
ReadyCar/
├── backend/                          # Lambda functions & business logic
│   ├── src/
│   │   ├── functions/               # API handlers (10 functions)
│   │   │   ├── getOrders/
│   │   │   ├── getAgents/
│   │   │   ├── createOrder/
│   │   │   ├── assignOrder/
│   │   │   ├── completeOrder/
│   │   │   ├── resetOrder/
│   │   │   ├── getMyOrders/          # Driver-specific
│   │   │   ├── updateAvailability/   # Driver-specific
│   │   │   ├── swaggerUI/            # Documentation
│   │   │   ├── getOpenAPISpec/       # Documentation
│   │   │   └── processNotification/  # SNS handler
│   │   ├── lib/                     # Shared utilities
│   │   │   ├── database.ts          # PostgreSQL queries
│   │   │   ├── auth.ts              # JWT & role validation
│   │   │   ├── distance.ts          # Geospatial calculations
│   │   │   └── validation.ts        # Input validation
│   │   ├── types/                   # TypeScript interfaces
│   │   ├── db/                      # Database schemas & seeds
│   │   │   ├── schema-with-auth.sql # Cognito-enabled schema
│   │   │   └── seed-with-auth.sql   # Sample data with users
│   │   └── __tests__/               # Jest unit tests
│   ├── dist/                         # Compiled output
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/                         # Next.js 14 application
│   ├── src/
│   │   ├── app/                     # App Router pages
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx             # Main dashboard
│   │   │   ├── providers.tsx        # Auth & Query providers
│   │   │   └── globals.css
│   │   ├── components/              # React components
│   │   │   ├── ui/                 # Reusable UI components
│   │   │   ├── login-form.tsx      # Cognito login
│   │   │   ├── app-header.tsx      # Navigation
│   │   │   ├── driver-dashboard.tsx # Driver view
│   │   │   ├── orders-table.tsx    # Orders management
│   │   │   └── agents-table.tsx    # Agents management
│   │   ├── contexts/                # React contexts
│   │   │   └── auth-context.tsx    # Cognito auth state
│   │   ├── lib/                     # Utilities
│   │   │   ├── api.ts              # API client with JWT
│   │   │   ├── amplify-config.ts   # Cognito configuration
│   │   │   └── utils.ts
│   │   └── types/                   # Type definitions
│   ├── package.json
│   └── next.config.js
│
├── infrastructure/                   # AWS CDK
│   ├── lib/
│   │   └── delivery-allocation-stack-cognito.ts  # Main stack
│   ├── bin/
│   │   └── infrastructure.ts        # CDK entry point
│   ├── package.json
│   └── cdk.json
│
├── openapi.yaml                      # API specification
├── README.md
└── package.json
```

## 📦 Installation

### 1. Clone and Install Dependencies

```bash
# Navigate to project root
cd ReadyCar

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install

# Install infrastructure dependencies
cd ../infrastructure
npm install
```

### 2. Build Backend

```bash
cd backend
npm run build
```

This compiles TypeScript to JavaScript and copies the OpenAPI spec to the distribution folder.

## 🔧 Deployment

### Backend Deployment (AWS CDK)

#### 1. Bootstrap CDK (first time only)

```bash
cd infrastructure
cdk bootstrap
```

#### 2. Deploy Infrastructure

```bash
cdk deploy
```

This creates:
- **VPC** with 2 availability zones (public subnets only, no NAT Gateway)
- **RDS PostgreSQL 15.7** (t3.micro instance in public subnet)
- **Cognito User Pool** with 3 user groups (admin, driver, viewer)
- **10 Lambda functions** (Node.js 20)
- **API Gateway** with Cognito authorizer
- **SNS Topic** for assignment notifications
- **EventBridge Bus** and **S3 Bucket** for event logging
- **Secrets Manager** secret for database credentials

#### 3. Note the Output Values

After deployment, CDK outputs:

```bash
Outputs:
DeliveryAllocationStack.UserPoolId = us-east-1_xxxxxxxxx
DeliveryAllocationStack.UserPoolClientId = 1234567890abcdefghijk
DeliveryAllocationStack.ApiEndpoint = https://abc123.execute-api.us-east-1.amazonaws.com/prod/
DeliveryAllocationStack.SwaggerDocsURL = https://abc123.execute-api.us-east-1.amazonaws.com/prod/docs
DeliveryAllocationStack.DatabaseEndpoint = delivery-db.abc123.us-east-1.rds.amazonaws.com
```

Save these values - you'll need them for frontend configuration.

### Database Setup

#### 1. Get Database Credentials

```bash
aws secretsmanager get-secret-value \
  --secret-id delivery-allocation-db-credentials \
  --query SecretString \
  --output text | jq -r '.password'
```

#### 2. Connect to Database

```bash
# The database is publicly accessible (demo only - restrict in production)
psql -h <DatabaseEndpoint> -U postgres -d delivery_allocation
# Enter password from step 1
```

#### 3. Initialize Schema

```sql
-- Run the Cognito-enabled schema
\i backend/src/db/schema-with-auth.sql

-- Load seed data (includes test users)
\i backend/src/db/seed-with-auth.sql
```

### Create Cognito Users

#### Option 1: AWS Console

1. Go to **Amazon Cognito** → **User Pools**
2. Select `delivery-allocation-users`
3. Click **Create user**
4. Add users to appropriate groups (admin, driver, viewer)

#### Option 2: AWS CLI

```bash
# Create admin user
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId> \
  --username admin@example.com \
  --user-attributes Name=email,Value=admin@example.com Name=name,Value="Admin User" \
  --temporary-password "TempPass123!"

# Add user to admin group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> \
  --username admin@example.com \
  --group-name admin

# Create driver and link to agent
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId> \
  --username driver@example.com \
  --user-attributes \
    Name=email,Value=driver@example.com \
    Name=name,Value="Driver User" \
    Name=custom:agentId,Value=agent-123

# Add to driver group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> \
  --username driver@example.com \
  --group-name driver
```

### Frontend Deployment

#### 1. Configure Environment Variables

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=https://abc123.execute-api.us-east-1.amazonaws.com/prod
NEXT_PUBLIC_USER_POOL_ID=us-east-1_xxxxxxxxx
NEXT_PUBLIC_USER_POOL_CLIENT_ID=1234567890abcdefghijk
NEXT_PUBLIC_AWS_REGION=us-east-1
```

#### 2. Test Locally

```bash
cd frontend
npm run dev
```

Visit `http://localhost:3000` and login with your Cognito credentials.

#### 3. Deploy to Vercel

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy
cd frontend
vercel --prod
```

Or use the Vercel Dashboard:
1. Import the `frontend/` directory
2. Add environment variables from `.env.local`
3. Deploy

## 🧪 Testing

### Run Unit Tests

```bash
cd backend
npm test

# With coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

### API Testing with JWT Token

#### 1. Get JWT Token

Login via the frontend or use AWS CLI:

```bash
# Authenticate and get tokens
aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id <UserPoolClientId> \
  --auth-parameters USERNAME=admin@example.com,PASSWORD=YourPassword123! \
  --query 'AuthenticationResult.IdToken' \
  --output text
```

#### 2. Test Endpoints

```bash
# Set your JWT token
export JWT_TOKEN="eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..."

# Get all orders
curl -X GET \
  https://abc123.execute-api.us-east-1.amazonaws.com/prod/orders \
  -H "Authorization: Bearer $JWT_TOKEN"

# Get agents
curl -X GET \
  https://abc123.execute-api.us-east-1.amazonaws.com/prod/agents \
  -H "Authorization: Bearer $JWT_TOKEN"

# Create an order (admin only)
curl -X POST \
  https://abc123.execute-api.us-east-1.amazonaws.com/prod/orders \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "store_name": "Walmart Supercenter",
    "pickup_coordinate": {"lat": 40.7128, "lng": -74.0060},
    "delivery_coordinate": {"lat": 40.7589, "lng": -73.9851},
    "pickup_time": "2025-11-11T14:30:00Z"
  }'

# Assign an order (admin only)
curl -X POST \
  https://abc123.execute-api.us-east-1.amazonaws.com/prod/assign \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"order_id": "550e8400-e29b-41d4-a716-446655440000"}'

# Get driver's orders (driver only)
curl -X GET \
  https://abc123.execute-api.us-east-1.amazonaws.com/prod/my-orders \
  -H "Authorization: Bearer $JWT_TOKEN"
```

## 📖 API Endpoints

### Public Endpoints (No Auth)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/docs` | Interactive Swagger UI |
| GET | `/openapi.yaml` | OpenAPI specification |

### Admin & Viewer Endpoints

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/orders?status={status}` | admin, viewer | Get all orders (optional filter) |
| GET | `/agents` | admin, viewer | Get all agents with order counts |

### Admin-Only Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/orders` | Create new delivery order |
| POST | `/assign` | Assign order to closest available agent |
| POST | `/reset` | Reset order to unassigned status |

### Admin & Driver Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/complete` | Mark order as complete (drivers: own orders only) |
| PUT | `/availability` | Update agent availability (drivers: self only) |

### Driver-Only Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/my-orders` | Get orders assigned to authenticated driver |

## 🗄️ Database Schema

### Tables

**orders**
```sql
id                  UUID PRIMARY KEY
store_name          VARCHAR(255) NOT NULL
pickup_coordinate   JSONB NOT NULL
delivery_coordinate JSONB NOT NULL
pickup_time         TIMESTAMP WITH TIME ZONE NOT NULL
status              VARCHAR(50) DEFAULT 'unassigned'
assigned_agent_id   UUID REFERENCES agents(id)
created_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
updated_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
```

**agents**
```sql
id                    UUID PRIMARY KEY
name                  VARCHAR(255) NOT NULL
email                 VARCHAR(255) UNIQUE
phone                 VARCHAR(50)
cognito_user_id       VARCHAR(255) UNIQUE  -- Links to Cognito
current_location      JSONB
is_available          BOOLEAN DEFAULT TRUE
availability_start    TIME
availability_end      TIME
created_at            TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
updated_at            TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
```

**audit_logs** (Bonus Feature)
```sql
id             UUID PRIMARY KEY
user_id        VARCHAR(255) NOT NULL
action         VARCHAR(100) NOT NULL
resource_type  VARCHAR(50)
resource_id    VARCHAR(255)
details        JSONB
timestamp      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
```

### Indexes

**Performance Optimizations:**
- B-tree indexes on `status`, `pickup_time`, `assigned_agent_id`
- Composite index on `(status, assigned_agent_id)` for efficient filtering
- GiST geospatial indexes on coordinates for distance calculations
- Unique index on `cognito_user_id` for fast user lookups
- Auto-updating triggers for `updated_at` timestamps

## 🔐 Security

- **Cognito JWT Authentication**: All endpoints require valid JWT tokens
- **Role-Based Access Control**: 3 user groups with specific permissions
- **VPC Configuration**: Database in public subnet (demo only - use private in production)
- **Secrets Manager**: Encrypted storage of database credentials
- **Security Groups**: Database restricted to application access
- **HTTPS-Only**: All API communication over TLS
- **Password Policy**: Strong password requirements (8+ chars, uppercase, lowercase, digits)
- **Email Verification**: Required for new accounts
- **Token Validation**: API Gateway validates JWT signature and expiration

## 💰 Cost Optimization (Free Tier)

**Monthly Cost Estimate: $0-5** (within AWS Free Tier limits)

| Service | Configuration | Free Tier | Monthly Cost |
|---------|---------------|-----------|--------------|
| Lambda | 10 functions, minimal invocations | 1M requests/mo | $0 |
| API Gateway | < 1M requests | 1M requests/mo | $0 |
| RDS PostgreSQL | t3.micro, 20GB | 750 hrs/mo (12 months) | $0-13* |
| VPC | No NAT Gateway | Partial | $0 |
| Cognito | < 50K MAU | 50K MAU | $0 |
| S3 | Event logging | 5 GB | $0 |
| SNS | Notifications | 1M requests/mo | $0 |
| EventBridge | Custom events | Included | $0 |
| Secrets Manager | 1 secret | $0.40/secret/mo | $0.40 |

**Total: ~$0.40/month** (after free tier) or **$0** within first 12 months

*RDS is free for 750 hours/month for first 12 months, then ~$13/month for t3.micro

**Optimization Strategies:**
- No NAT Gateway (saves $32/month)
- t3.micro RDS instance (smallest, free tier eligible)
- Lambda layer for shared dependencies (faster deploys)
- Efficient database queries with proper indexing
- API Gateway throttling to prevent abuse

## 📈 Scalability

- **Serverless Architecture**: Auto-scales with demand
- **Stateless Lambda Functions**: Horizontal scaling enabled
- **Connection Pooling**: Efficient database connections
- **CDN Ready**: Add CloudFront for global distribution
- **Database Scaling**: Upgrade to larger RDS instance or Aurora Serverless as needed
- **Caching**: Add ElastiCache for frequently accessed data

## 🐛 Troubleshooting

### Common Issues

**1. Cannot login to Cognito:**
- Verify User Pool ID and Client ID in frontend `.env.local`
- Check user exists and is in correct group
- Ensure password meets requirements
- Verify email is confirmed

**2. API returns 401 Unauthorized:**
- Check JWT token is valid and not expired
- Verify `Authorization: Bearer <token>` header format
- Ensure user is in correct Cognito group for the endpoint

**3. API returns 403 Forbidden:**
- Verify user role matches endpoint requirements (admin/driver/viewer)
- Check Cognito group membership

**4. Cannot connect to database:**
- Verify database endpoint and credentials from Secrets Manager
- Check security group allows your IP (database is public)
- Ensure database instance is running

**5. Frontend cannot fetch data:**
- Verify all environment variables are set correctly
- Check API Gateway URL is correct
- Verify CORS configuration allows your frontend domain
- Check browser console for detailed errors

**6. Swagger UI not loading:**
- Ensure backend is built: `cd backend && npm run build`
- Verify `openapi.yaml` exists in `backend/dist/functions/getOpenAPISpec/`
- Check CloudWatch logs for Lambda errors

### Debug Commands

```bash
# Check Cognito user status
aws cognito-idp admin-get-user \
  --user-pool-id <UserPoolId> \
  --username user@example.com

# List user groups
aws cognito-idp admin-list-groups-for-user \
  --user-pool-id <UserPoolId> \
  --username user@example.com

# Check database connectivity
psql -h <DatabaseEndpoint> -U postgres -d delivery_allocation -c "SELECT version();"

# View Lambda logs
aws logs tail /aws/lambda/delivery-allocation-getOrders --follow

# Test API endpoint
curl -v https://abc123.execute-api.us-east-1.amazonaws.com/prod/docs
```

## 🧹 Cleanup

To avoid AWS charges, destroy all resources:

```bash
cd infrastructure
cdk destroy
```

This removes:
- All Lambda functions
- API Gateway
- RDS database (data will be lost)
- Cognito User Pool (users will be deleted)
- VPC and networking
- S3 bucket (event logs will be deleted)
- All other resources

**Note:** Secrets Manager secrets have a 7-day recovery window and may incur minimal costs during that period.

## 📄 License

MIT

## 👤 Author

**Usama Bin Shahid** - Senior Full-Stack Developer

---

**Built with:** AWS Lambda, API Gateway, RDS PostgreSQL, Amazon Cognito, Next.js 14, TypeScript, AWS CDK, Swagger/OpenAPI 3.0

**Highlights:**
- 🔐 Enterprise-grade authentication with Cognito
- 📚 Complete API documentation with interactive Swagger UI
- 🏗️ Infrastructure as Code with AWS CDK
- 💰 Optimized for AWS Free Tier
- 🎯 Role-based access control (RBAC)
- 🧪 Comprehensive test coverage
- 🚀 Production-ready architecture
