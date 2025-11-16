# Free Tier Deployment Guide

This guide shows how to deploy the Delivery Order Allocation System using **AWS Free Tier** to minimize costs.

## 🎯 Free Tier Configuration

The infrastructure has been configured to use:

- ✅ **RDS PostgreSQL t3.micro** (Free Tier - 750 hours/month for 12 months)
- ✅ **No NAT Gateway** (Public subnet for RDS - saves $33/month)
- ✅ **Lambda** (1M requests/month free)
- ✅ **API Gateway** (1M calls/month free for 12 months)
- ✅ **Cognito** (50k MAU free forever)
- ✅ **SNS, EventBridge, S3, CloudWatch** (Free tier limits)

**Estimated Monthly Cost: $0** (for 12 months within free tier limits)

---

## ⚠️ Important Notes

### Security Warning
The RDS instance is configured with **public accessibility** for demo/development purposes. This means:

- ✅ No NAT Gateway costs
- ✅ Lambda functions don't need VPC access
- ⚠️ Database is accessible from the internet (protected by security group)

**For production environments:**
- Use private subnets with NAT Gateway or VPC endpoints
- Restrict security group to specific IP addresses
- Enable RDS encryption at rest
- Use AWS Secrets Manager rotation

### Free Tier Limits
- **RDS Free Tier**: Valid for **12 months** from account creation
- **API Gateway Free Tier**: Valid for **12 months** from account creation
- **Lambda Free Tier**: **Permanent** (1M requests/month)
- **Cognito Free Tier**: **Permanent** (50k MAU)

---

## 📋 Prerequisites

1. **AWS Account** (with free tier available)
2. **AWS CLI** configured with credentials
3. **Node.js** 20.x or later
4. **AWS CDK** v2 installed globally:
   ```bash
   npm install -g aws-cdk
   ```

---

## 🚀 Deployment Steps

### 1. Build the Backend

```bash
cd backend
npm install
npm run build
```

### 2. Bootstrap CDK (First Time Only)

```bash
cd ../infrastructure
cdk bootstrap
```

### 3. Deploy Infrastructure

```bash
cdk deploy
```

You'll be asked to confirm the changes. Review and approve:
- Security Group changes
- IAM role creation
- RDS instance creation (publicly accessible)

**Expected deployment time:** 10-15 minutes (RDS instance creation takes the longest)

### 4. Note the CDK Outputs

After deployment, you'll see outputs like:

```
Outputs:
DeliveryAllocationStackCognito.ApiEndpoint = https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com/prod
DeliveryAllocationStackCognito.DatabaseEndpoint = delivery-allocation-db.xxxxxxxxxx.us-east-1.rds.amazonaws.com
DeliveryAllocationStackCognito.UserPoolId = us-east-1_XXXXXXXXX
DeliveryAllocationStackCognito.UserPoolClientId = xxxxxxxxxxxxxxxxxxxxxxxxxx
DeliveryAllocationStackCognito.SNSTopicArn = arn:aws:sns:us-east-1:xxxxxxxxxxxx:DeliveryAllocationStackCognito-AssignmentNotifications
```

**Save these values!** You'll need them for database initialization and frontend configuration.

---

## 🗄️ Initialize the Database

### 1. Connect to RDS Instance

Get the database password from AWS Secrets Manager:

```bash
aws secretsmanager get-secret-value \
  --secret-id delivery-allocation-db-credentials \
  --query SecretString \
  --output text | jq -r .password
```

Connect using psql (or any PostgreSQL client):

```bash
psql -h <DatabaseEndpoint> \
     -U postgres \
     -d delivery_allocation
```

When prompted, enter the password from the previous step.

### 2. Run Schema Migration

Copy and paste the contents of `backend/src/db/schema-with-auth.sql`:

```sql
-- Creates tables: agents, orders, audit_logs
-- With PostGIS extension for geospatial queries
```

### 3. Seed Sample Data (Optional)

Copy and paste the contents of `backend/src/db/seed-with-auth.sql`:

```sql
-- Creates 5 sample agents with availability schedules
-- Creates 8 sample orders
```

---

## 👥 Create Cognito Users

Use AWS CLI to create test users:

### Admin User

```bash
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId> \
  --username admin@example.com \
  --user-attributes Name=email,Value=admin@example.com Name=name,Value="Admin User" Name=email_verified,Value=true \
  --temporary-password TempPass123! \
  --message-action SUPPRESS

aws cognito-idp admin-set-user-password \
  --user-pool-id <UserPoolId> \
  --username admin@example.com \
  --password AdminPass123! \
  --permanent

aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> \
  --username admin@example.com \
  --group-name admin
```

### Viewer User

```bash
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId> \
  --username viewer@example.com \
  --user-attributes Name=email,Value=viewer@example.com Name=name,Value="Viewer User" Name=email_verified,Value=true \
  --temporary-password TempPass123! \
  --message-action SUPPRESS

aws cognito-idp admin-set-user-password \
  --user-pool-id <UserPoolId> \
  --username viewer@example.com \
  --password ViewerPass123! \
  --permanent

aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> \
  --username viewer@example.com \
  --group-name viewer
```

### Driver Users

**Alice Green (agt-2001):**

```bash
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId> \
  --username alice.green@example.com \
  --user-attributes Name=email,Value=alice.green@example.com Name=name,Value="Alice Green" Name=email_verified,Value=true Name=custom:agentId,Value=agt-2001 \
  --temporary-password TempPass123! \
  --message-action SUPPRESS

aws cognito-idp admin-set-user-password \
  --user-pool-id <UserPoolId> \
  --username alice.green@example.com \
  --password AlicePass123! \
  --permanent

aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> \
  --username alice.green@example.com \
  --group-name driver
```

**Repeat for other drivers** (brian.singh@example.com, carla.mendes@example.com)

### Link Drivers to Agents in Database

```sql
-- Connect to PostgreSQL
psql -h <DatabaseEndpoint> -U postgres -d delivery_allocation

-- Link Alice Green
UPDATE agents
SET cognito_user_id = '<alice-cognito-sub>',
    email = 'alice.green@example.com'
WHERE id = 'agt-2001';

-- Get the Cognito sub from:
aws cognito-idp admin-get-user \
  --user-pool-id <UserPoolId> \
  --username alice.green@example.com \
  --query 'Username' \
  --output text
```

---

## 🌐 Configure Frontend

### 1. Create Environment File

```bash
cd frontend
cp .env.example .env.local
```

### 2. Update `.env.local`

```bash
NEXT_PUBLIC_API_URL=https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com/prod
NEXT_PUBLIC_USER_POOL_ID=us-east-1_XXXXXXXXX
NEXT_PUBLIC_USER_POOL_CLIENT_ID=xxxxxxxxxxxxxxxxxxxxxxxxxx
```

### 3. Run Frontend Locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and login with test credentials:

- **Admin**: admin@example.com / AdminPass123!
- **Driver**: alice.green@example.com / AlicePass123!
- **Viewer**: viewer@example.com / ViewerPass123!

---

## 🧪 Test the API

### Get JWT Token

```bash
# Login to get JWT token (requires aws-cli and jq)
aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id <UserPoolClientId> \
  --auth-parameters USERNAME=admin@example.com,PASSWORD=AdminPass123! \
  --query 'AuthenticationResult.IdToken' \
  --output text
```

### Test Endpoints

```bash
# Set the token
export JWT_TOKEN="<token-from-previous-command>"
export API_URL="<ApiEndpoint>"

# Get all orders (Admin/Viewer only)
curl -X GET "$API_URL/orders" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Get all agents (Admin/Viewer only)
curl -X GET "$API_URL/agents" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Create an order (Admin only)
curl -X POST "$API_URL/orders" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "store_name": "Test Store",
    "pickup_coordinate": {"lat": 40.7580, "lng": -73.9855},
    "delivery_coordinate": {"lat": 40.7489, "lng": -73.9680},
    "pickup_time": "2025-01-10T14:00:00Z"
  }'

# Assign an order (Admin only)
curl -X POST "$API_URL/assign" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"order_id": "ord-1001"}'

# Get driver's own orders (Driver only)
curl -X GET "$API_URL/my-orders" \
  -H "Authorization: Bearer $JWT_TOKEN"
```

---

## 💰 Cost Monitoring

### Check Free Tier Usage

1. Go to AWS Billing Console
2. Click "Free Tier" in left menu
3. Monitor usage for:
   - RDS (750 hours/month)
   - API Gateway (1M requests)
   - Lambda (1M invocations)

### Set Up Billing Alarms

```bash
# Create SNS topic for billing alerts
aws sns create-topic --name billing-alerts

# Subscribe your email
aws sns subscribe \
  --topic-arn arn:aws:sns:us-east-1:xxxxxxxxxxxx:billing-alerts \
  --protocol email \
  --notification-endpoint your-email@example.com

# Create CloudWatch alarm for $5 threshold
aws cloudwatch put-metric-alarm \
  --alarm-name billing-alarm-5usd \
  --alarm-description "Billing alarm for $5" \
  --metric-name EstimatedCharges \
  --namespace AWS/Billing \
  --statistic Maximum \
  --period 21600 \
  --evaluation-periods 1 \
  --threshold 5 \
  --comparison-operator GreaterThanThreshold \
  --alarm-actions arn:aws:sns:us-east-1:xxxxxxxxxxxx:billing-alerts
```

---

## 🧹 Cleanup

To delete all resources and avoid charges:

```bash
cd infrastructure
cdk destroy
```

This will delete:
- Lambda functions
- API Gateway
- RDS instance
- VPC and subnets
- Cognito User Pool
- SNS topic
- EventBridge
- S3 bucket (if empty)

**Note:** Database snapshots and CloudWatch logs may incur minimal storage costs.

---

## 🔒 Security Best Practices

### For Production Deployment

1. **Database Security:**
   ```typescript
   publiclyAccessible: false, // Change to false
   vpcSubnets: {
     subnetType: ec2.SubnetType.PRIVATE_ISOLATED, // Use private subnet
   },
   ```

2. **Security Group:**
   ```typescript
   dbSecurityGroup.addIngressRule(
     ec2.Peer.ipv4('YOUR_OFFICE_IP/32'), // Restrict to specific IP
     ec2.Port.tcp(5432),
     'Allow from office IP only'
   );
   ```

3. **Enable Encryption:**
   ```typescript
   storageEncrypted: true,
   ```

4. **Enable Deletion Protection:**
   ```typescript
   deletionProtection: true,
   removalPolicy: cdk.RemovalPolicy.SNAPSHOT, // Create snapshot on delete
   ```

---

## 📊 Free Tier vs Production Costs

| Configuration | Monthly Cost |
|---------------|--------------|
| **Free Tier (This Setup)** | **$0** (12 months) |
| After Free Tier | ~$15-20/month |
| Production (Aurora + NAT) | ~$78-83/month |

**Components After Free Tier:**
- RDS t3.micro: ~$15/month
- API Gateway: ~$3.50 per 1M requests
- Lambda: ~$0.20 per 1M requests
- Others: Still free (Cognito, EventBridge, S3 within limits)

---

## 🎓 Interview/Demo Tips

1. **Highlight Cost Optimization:**
   - "I optimized for free tier by using t3.micro and public subnet"
   - "For production, I'd use private subnets with VPC endpoints or NAT"

2. **Show Security Awareness:**
   - "Database is public for demo, but I'd restrict in production"
   - "Security group limits access, and I'm using Secrets Manager"

3. **Demonstrate Scalability:**
   - "Can easily switch to Aurora Serverless for production"
   - "Infrastructure as Code makes it simple to promote environments"

---

## 🐛 Troubleshooting

### Cannot Connect to Database

```bash
# Check security group allows your IP
aws ec2 describe-security-groups \
  --filters "Name=group-name,Values=*DatabaseSecurityGroup*" \
  --query 'SecurityGroups[0].IpPermissions'

# Test connection
telnet <DatabaseEndpoint> 5432
```

### Lambda Timeout Errors

If Lambda functions timeout, the database might be slow to start:
- Wait 5-10 minutes after deployment
- RDS instance needs warm-up time
- Check CloudWatch logs for detailed errors

### 403 Forbidden Errors

- Verify JWT token is valid (not expired)
- Check user is in correct Cognito group
- Review CloudWatch logs for authorization errors

---

**Deployment complete!** 🎉

You now have a fully functional, **FREE** (for 12 months) delivery allocation system with Cognito authentication!
