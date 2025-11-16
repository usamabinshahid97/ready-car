# Quick Start Guide

Get the Delivery Order Allocation System up and running in 30 minutes.

## Prerequisites

- AWS Account with admin access
- AWS CLI configured (`aws configure`)
- Node.js 20+ installed
- 30 minutes of your time ⏱️

## Step-by-Step

### 1. Install AWS CDK CLI

```bash
npm install -g aws-cdk
```

### 2. Clone and Install

```bash
cd ReadyCar

# Install all dependencies at once
npm run install:all

# Or install individually
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
cd infrastructure && npm install && cd ..
```

### 3. Build Backend

```bash
npm run build:backend
# or
cd backend && npm run build
```

### 4. Deploy to AWS

```bash
cd infrastructure

# First time only - bootstrap CDK
cdk bootstrap

# Deploy (takes ~15-20 minutes)
cdk deploy
```

☕ **Take a coffee break** - Aurora RDS cluster creation takes time.

### 5. Save Output Values

After deployment, you'll see:

```
Outputs:
DeliveryAllocationStack.ApiEndpoint = https://abc123.execute-api.us-east-1.amazonaws.com/prod/
DeliveryAllocationStack.ApiKeyId = xyz789
DeliveryAllocationStack.DatabaseEndpoint = cluster-xyz.us-east-1.rds.amazonaws.com
```

**Copy these values!** You'll need them.

### 6. Get API Key

```bash
aws apigateway get-api-key --api-key <ApiKeyId> --include-value --query 'value' --output text
```

Save this key!

### 7. Initialize Database

#### Get Database Password

```bash
aws secretsmanager get-secret-value \
  --secret-id delivery-allocation-db-credentials \
  --query 'SecretString' --output text | jq -r .password
```

#### Connect and Setup

You'll need a way to connect to the database. Easiest method:

1. Create a small EC2 instance in the same VPC
2. SSH into it
3. Install PostgreSQL client:

```bash
sudo apt-get update && sudo apt-get install -y postgresql-client
```

4. Connect:

```bash
psql -h <DatabaseEndpoint> -U postgres -d delivery_allocation
```

5. Run schema:

```sql
-- Copy and paste contents of backend/src/db/schema.sql
-- Then copy and paste contents of backend/src/db/seed.sql
```

### 8. Test API

```bash
# Set variables (use your actual values)
export API_URL="https://your-api.execute-api.us-east-1.amazonaws.com/prod"
export API_KEY="your-actual-api-key"

# Test
curl "$API_URL/orders" -H "X-Api-Key: $API_KEY"
curl "$API_URL/agents" -H "X-Api-Key: $API_KEY"
```

You should see JSON responses with orders and agents!

### 9. Configure Frontend

```bash
cd frontend
cp .env.example .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_API_URL=https://your-api.execute-api.us-east-1.amazonaws.com/prod
NEXT_PUBLIC_API_KEY=your-actual-api-key
```

### 10. Run Frontend Locally

```bash
npm run dev
```

Open http://localhost:3000

You should see:
- ✅ Orders table with 8 sample orders
- ✅ Agents table with 3 agents
- ✅ Real-time stats dashboard

### 11. Test Functionality

1. Click **"Assign"** on an unassigned order
   - Order should move to "assigned" status
   - Agent's order count should increase

2. Click **"Complete"** on an assigned order (in Agents table)
   - Order should move to "complete" status
   - Agent's order count should decrease

3. Click **"Reset"** on a completed order
   - Order should move back to "unassigned"

4. Use search and filters
   - Search by store name
   - Filter by status (unassigned, assigned, complete)

### 12. Deploy Frontend to Vercel

```bash
# Install Vercel CLI
npm install -g vercel

cd frontend

# Login
vercel login

# Deploy
vercel --prod
```

When prompted, add:
- `NEXT_PUBLIC_API_URL`: Your API Gateway URL
- `NEXT_PUBLIC_API_KEY`: Your API Key

### 13. Done! 🎉

Your system is now live:
- Backend: AWS Lambda + RDS
- Frontend: Vercel

## What You've Built

- ✅ 6 REST API endpoints with Lambda
- ✅ PostgreSQL database with PostGIS
- ✅ Real-time dashboard
- ✅ Automatic order allocation algorithm
- ✅ SNS notifications
- ✅ S3 event logging
- ✅ API key authentication
- ✅ Production-ready infrastructure

## Next Steps

1. **Customize:**
   - Add your own orders via the API
   - Modify agent schedules
   - Adjust allocation logic

2. **Monitor:**
   - Check CloudWatch Logs
   - View S3 event logs
   - Subscribe to SNS notifications

3. **Scale:**
   - Add more agents
   - Handle more orders
   - Everything auto-scales!

## Common Issues

### "Cannot connect to database"
- Check EC2/bastion is in same VPC as RDS
- Verify security groups allow port 5432

### "403 Forbidden from API"
- Double-check API key is correct
- Verify X-Api-Key header is set

### "Frontend shows empty tables"
- Check browser console for errors
- Verify API_URL and API_KEY in .env.local
- Make sure database has seed data

## Cleanup

When done testing:

```bash
cd infrastructure
cdk destroy
```

This removes all AWS resources and stops charges.

## Need Help?

1. Check [README.md](./README.md) for full documentation
2. Review [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed steps
3. See [ARCHITECTURE.md](./ARCHITECTURE.md) for system design

---

**Congratulations!** You've successfully deployed a production-ready full-stack serverless application! 🚀