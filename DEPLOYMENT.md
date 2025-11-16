# Deployment Guide

This guide provides step-by-step instructions for deploying the Delivery Order Allocation System to AWS and Vercel.

## Prerequisites

Before you begin, ensure you have:

- [x] AWS Account with appropriate permissions
- [x] AWS CLI installed and configured
- [x] Node.js 20+ installed
- [x] AWS CDK CLI installed (`npm install -g aws-cdk`)
- [x] Vercel account (for frontend deployment)

## Step 1: Install Dependencies

```bash
# Navigate to project root
cd ReadyCar

# Install backend dependencies
cd backend
npm install
cd ..

# Install infrastructure dependencies
cd infrastructure
npm install
cd ..

# Install frontend dependencies
cd frontend
npm install
cd ..
```

## Step 2: Build Backend

```bash
cd backend
npm run build
```

This compiles TypeScript to JavaScript in the `dist/` directory.

## Step 3: Bootstrap AWS CDK (First Time Only)

If this is your first time using CDK in this AWS account/region:

```bash
cd infrastructure
cdk bootstrap aws://YOUR-ACCOUNT-ID/YOUR-REGION
```

Example:
```bash
cdk bootstrap aws://123456789012/us-east-1
```

## Step 4: Review Infrastructure

Preview the resources that will be created:

```bash
cd infrastructure
cdk diff
```

## Step 5: Deploy Infrastructure

Deploy all AWS resources:

```bash
cdk deploy --all
```

This will create:
- VPC with subnets and NAT Gateway
- Aurora Serverless v2 PostgreSQL cluster
- 6 Lambda functions
- API Gateway with API Key
- SNS Topic
- EventBridge Bus
- S3 Bucket
- Security groups
- IAM roles

**Deployment Time:** Approximately 15-20 minutes (Aurora cluster creation takes the longest)

## Step 6: Note Output Values

After deployment, CDK will output important values:

```
Outputs:
DeliveryAllocationStack.ApiEndpoint = https://abcdef1234.execute-api.us-east-1.amazonaws.com/prod/
DeliveryAllocationStack.ApiKeyId = abc123xyz
DeliveryAllocationStack.DatabaseEndpoint = delivery-allocation-db.cluster-xyz.us-east-1.rds.amazonaws.com
DeliveryAllocationStack.EventLogBucket = delivery-allocation-events-123456789012
DeliveryAllocationStack.SNSTopicArn = arn:aws:sns:us-east-1:123456789012:AssignmentNotifications
```

**Save these values** - you'll need them for configuration.

## Step 7: Retrieve API Key Value

The API Key ID is shown in outputs, but you need the actual key value:

```bash
aws apigateway get-api-key --api-key <ApiKeyId> --include-value --query 'value' --output text
```

Example:
```bash
aws apigateway get-api-key --api-key abc123xyz --include-value --query 'value' --output text
# Output: sk_live_abc123def456ghi789jkl
```

## Step 8: Connect to Database

### Option A: Using AWS Systems Manager Session Manager (Recommended)

1. Create a bastion EC2 instance in the same VPC
2. Use Session Manager to connect
3. Install PostgreSQL client:

```bash
sudo apt-get update
sudo apt-get install -y postgresql-client
```

### Option B: Using pgAdmin or DBeaver

Configure an SSH tunnel through a bastion host.

### Get Database Credentials

```bash
aws secretsmanager get-secret-value \
  --secret-id delivery-allocation-db-credentials \
  --query 'SecretString' \
  --output text | jq -r .password
```

### Connect to Database

```bash
psql -h <DatabaseEndpoint> -U postgres -d delivery_allocation
```

## Step 9: Initialize Database Schema

Once connected to the database:

```sql
-- Create tables and indexes
\i /path/to/backend/src/db/schema.sql

-- Load seed data
\i /path/to/backend/src/db/seed.sql

-- Verify data
SELECT COUNT(*) FROM orders;
SELECT COUNT(*) FROM agents;
```

**Alternative:** Copy schema.sql and seed.sql contents and paste into psql.

## Step 10: Test API Endpoints

Test that the API is working:

```bash
# Set variables
export API_URL="https://your-api-id.execute-api.us-east-1.amazonaws.com/prod"
export API_KEY="your-api-key-value"

# Test GET /orders
curl -X GET "$API_URL/orders" \
  -H "X-Api-Key: $API_KEY"

# Test GET /agents
curl -X GET "$API_URL/agents" \
  -H "X-Api-Key: $API_KEY"

# Test POST /assign
curl -X POST "$API_URL/assign" \
  -H "X-Api-Key: $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"order_id":"ord-1001"}'
```

## Step 11: Configure Frontend

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=https://your-api-id.execute-api.us-east-1.amazonaws.com/prod
NEXT_PUBLIC_API_KEY=your-api-key-value
```

**Important:** Replace with your actual values from Step 6 and Step 7.

## Step 12: Test Frontend Locally

```bash
cd frontend
npm run dev
```

Open http://localhost:3000 and verify:
- Orders table loads
- Agents table loads
- Assign button works
- Complete button works
- Reset button works

## Step 13: Deploy Frontend to Vercel

### Option A: Vercel CLI

```bash
cd frontend

# Install Vercel CLI (if not already installed)
npm install -g vercel

# Login to Vercel
vercel login

# Deploy
vercel --prod
```

When prompted, add environment variables:
- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_API_KEY`

### Option B: Vercel Dashboard

1. Go to https://vercel.com/new
2. Import Git repository (or drag & drop `frontend/` folder)
3. Configure Project:
   - Framework Preset: Next.js
   - Root Directory: `frontend/`
   - Build Command: `npm run build`
   - Output Directory: `.next`
4. Add Environment Variables:
   - `NEXT_PUBLIC_API_URL`: Your API Gateway URL
   - `NEXT_PUBLIC_API_KEY`: Your API Key
5. Click **Deploy**

## Step 14: Verify Production Deployment

1. Visit your Vercel URL
2. Test all functionality:
   - View orders and agents
   - Assign an order
   - Complete an order
   - Reset an order
   - Use search and filter features

## Step 15: Monitor and Verify

### Check CloudWatch Logs

```bash
# Lambda logs
aws logs tail /aws/lambda/delivery-allocation-getOrders --follow

# API Gateway logs
aws logs tail API-Gateway-Execution-Logs_<api-id>/prod --follow
```

### Check S3 Event Logs

```bash
aws s3 ls s3://delivery-allocation-events-<account-id>/assignments/ --recursive
```

### Check SNS Notifications

Subscribe to the SNS topic to receive assignment notifications:

```bash
aws sns subscribe \
  --topic-arn <SNSTopicArn> \
  --protocol email \
  --notification-endpoint your-email@example.com
```

Confirm the subscription in your email.

## Troubleshooting

### Issue: Lambda timeout errors

**Solution:** Check database connectivity. Ensure Lambda security group can reach RDS security group.

```bash
# Check security groups
aws ec2 describe-security-groups --group-ids <lambda-sg-id>
aws ec2 describe-security-groups --group-ids <rds-sg-id>
```

### Issue: Cannot connect to database

**Solution:**
1. Verify database is in "Available" state
2. Check security group rules
3. Verify credentials from Secrets Manager
4. Ensure bastion host is in the same VPC

### Issue: API returns 403 Forbidden

**Solution:**
1. Verify API Key is correct
2. Check API Key is associated with usage plan
3. Verify API Gateway stage is deployed

```bash
aws apigateway get-api-keys --include-values
aws apigateway get-usage-plans
```

### Issue: Frontend cannot connect to API

**Solution:**
1. Verify environment variables are set correctly
2. Check CORS configuration in API Gateway
3. Verify API Gateway URL is correct (no trailing slash)
4. Check browser console for errors

### Issue: High AWS costs

**Solution:**
1. Aurora may not scale to zero if there are active connections
2. Check NAT Gateway usage (can be expensive)
3. Consider removing NAT Gateway if not needed
4. Monitor CloudWatch metrics

## Cost Optimization

### Development Environment

For development, you can reduce costs:

1. **Remove Aurora read replica:**
   Edit `infrastructure/lib/delivery-allocation-stack.ts`:
   ```typescript
   // Remove or comment out
   readers: [
     rds.ClusterInstance.serverlessV2('reader', { scaleWithWriter: true }),
   ],
   ```

2. **Reduce NAT Gateways:**
   Set `natGateways: 1` (already configured) or 0 for private-only

3. **Pause Aurora when not in use:**
   Aurora Serverless v2 scales to minimum but doesn't pause automatically

### Production Environment

1. Enable CloudWatch Alarms for cost monitoring
2. Use AWS Cost Explorer
3. Set up billing alerts
4. Review and optimize Lambda memory allocation

## Updating the Deployment

### Update Backend Code

```bash
cd backend
npm run build

cd ../infrastructure
cdk deploy
```

### Update Frontend

```bash
cd frontend
vercel --prod
```

Or push to Git if using automatic deployments.

## Cleanup / Destroying Resources

To delete all AWS resources and avoid charges:

```bash
cd infrastructure
cdk destroy

# Confirm when prompted
```

**Warning:** This will delete all data including the database. Export any important data first.

### Manual Cleanup

Some resources may need manual deletion:

1. **S3 Bucket:** Empty and delete from AWS Console
2. **CloudWatch Logs:** Delete log groups if needed
3. **Secrets Manager:** Delete secrets (30-day recovery period)

## Next Steps

- [ ] Set up CI/CD pipeline (GitHub Actions, AWS CodePipeline)
- [ ] Configure custom domain name for frontend
- [ ] Add CloudFront CDN for global distribution
- [ ] Set up monitoring dashboards
- [ ] Configure backup strategy
- [ ] Implement auto-scaling policies
- [ ] Add integration tests
- [ ] Set up staging environment

## Support

For issues or questions:
1. Check CloudWatch Logs
2. Review AWS service health dashboard
3. Check this README and ARCHITECTURE.md
4. Contact: Usama Bin Shahid

---

**Last Updated:** 2025-11-08