# System Architecture - Delivery Order Allocation System

## High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                          USER INTERFACE                              │
│                                                                      │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │                    Next.js 14 Dashboard                        │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐   │ │
│  │  │ Orders Table │  │ Agents Table │  │ Real-time Stats   │   │ │
│  │  │ - Search     │  │ - Search     │  │ - Auto-refresh    │   │ │
│  │  │ - Filter     │  │ - Sort       │  │ - Visual metrics  │   │ │
│  │  │ - Sort       │  │ - Actions    │  │                   │   │ │
│  │  └──────────────┘  └──────────────┘  └───────────────────┘   │ │
│  │                   React Query (TanStack)                      │ │
│  │                  Tailwind CSS + TypeScript                    │ │
│  └────────────────────────────────────────────────────────────────┘ │
│                                 │                                    │
│                                 │ HTTPS + API Key                    │
│                                 ▼                                    │
└──────────────────────────────────────────────────────────────────────┘
                                  │
┌─────────────────────────────────┴─────────────────────────────────────┐
│                          API GATEWAY LAYER                            │
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │           Amazon API Gateway (REST API)                       │   │
│  │  ┌────────────────────────────────────────────────────────┐  │   │
│  │  │         API Key Authentication & Usage Plans           │  │   │
│  │  │  - API Key validation                                  │  │   │
│  │  │  - Rate limiting (100 req/s)                          │  │   │
│  │  │  - Throttling (200 burst)                            │  │   │
│  │  │  - Quota (10,000 req/day)                           │  │   │
│  │  └────────────────────────────────────────────────────────┘  │   │
│  │                                                               │   │
│  │  Endpoints:                                                  │   │
│  │  ├─ GET    /orders                                          │   │
│  │  ├─ POST   /orders                                          │   │
│  │  ├─ GET    /agents                                          │   │
│  │  ├─ POST   /assign                                          │   │
│  │  ├─ POST   /complete                                        │   │
│  │  └─ POST   /reset                                           │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────┬─────────────────────────────────────┘
                                  │
┌─────────────────────────────────┴─────────────────────────────────────┐
│                        COMPUTE LAYER (AWS Lambda)                     │
│                                                                       │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────────┐   │
│  │   GET      │ │   GET      │ │   POST     │ │   POST         │   │
│  │  /orders   │ │  /agents   │ │  /orders   │ │  /assign       │   │
│  │            │ │            │ │            │ │                │   │
│  │ - Filter   │ │ - Get all  │ │ - Validate │ │ - Find agents  │   │
│  │   by       │ │   agents   │ │ - Create   │ │ - Calculate    │   │
│  │   status   │ │ - Count    │ │   order    │ │   distances    │   │
│  │            │ │   active   │ │            │ │ - Select       │   │
│  │            │ │   orders   │ │            │ │   closest      │   │
│  └────────────┘ └────────────┘ └────────────┘ │ - Update DB    │   │
│                                                │ - Send SNS     │   │
│  ┌────────────┐ ┌────────────┐               │ - Emit event   │   │
│  │   POST     │ │   POST     │                └────────────────┘   │
│  │ /complete  │ │  /reset    │                                     │
│  │            │ │            │                                     │
│  │ - Mark     │ │ - Reset    │                                     │
│  │   complete │ │   to       │                                     │
│  │            │ │   unassign │                                     │
│  └────────────┘ └────────────┘                                     │
│                                                                     │
│  Runtime: Node.js 20, Memory: 512MB, Timeout: 30s                  │
│  VPC: Private subnets with NAT Gateway                             │
│  Shared Layer: pg, uuid, AWS SDK                                   │
└─────────────────────────────────┬───────────────────────────────────┘
                                  │
┌─────────────────────────────────┴─────────────────────────────────────┐
│                        DATA LAYER (RDS Aurora)                        │
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │        Amazon Aurora Serverless v2 (PostgreSQL 15)           │   │
│  │                                                               │   │
│  │  ┌────────────────────────────────────────────────────────┐  │   │
│  │  │                  Database: delivery_allocation          │  │   │
│  │  │                                                         │  │   │
│  │  │  Tables:                                               │  │   │
│  │  │  ┌─────────────────────┐  ┌──────────────────────┐   │  │   │
│  │  │  │      orders         │  │      agents          │   │  │   │
│  │  │  ├─────────────────────┤  ├──────────────────────┤   │  │   │
│  │  │  │ id (UUID PK)        │  │ id (UUID PK)         │   │  │   │
│  │  │  │ store_name          │  │ name                 │   │  │   │
│  │  │  │ pickup_lat/lng      │  │ current_lat/lng      │   │  │   │
│  │  │  │ delivery_lat/lng    │  │ availability_sched   │   │  │   │
│  │  │  │ pickup_time         │  │ is_available         │   │  │   │
│  │  │  │ status              │  │ created_at           │   │  │   │
│  │  │  │ assigned_agent_id   │  │ updated_at           │   │  │   │
│  │  │  │ created_at          │  └──────────────────────┘   │  │   │
│  │  │  │ updated_at          │                             │  │   │
│  │  │  └─────────────────────┘                             │  │   │
│  │  │                                                         │  │   │
│  │  │  Indexes:                                              │  │   │
│  │  │  - B-tree: status, pickup_time, assigned_agent_id     │  │   │
│  │  │  - Composite: (status, assigned_agent_id)            │  │   │
│  │  │  - GiST: geospatial (lat/lng for distance queries)   │  │   │
│  │  │  - GIN: availability_schedule (JSONB queries)        │  │   │
│  │  │                                                         │  │   │
│  │  │  Extensions:                                           │  │   │
│  │  │  - PostGIS (geospatial operations)                   │  │   │
│  │  └────────────────────────────────────────────────────────┘  │   │
│  │                                                               │   │
│  │  Capacity: 0.5 - 2 ACU (auto-scaling)                       │   │
│  │  VPC: Private isolated subnets                               │   │
│  │  Backup: 7-day retention                                     │   │
│  └──────────────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────────────┘


┌───────────────────────────────────────────────────────────────────────┐
│                      EVENT-DRIVEN ARCHITECTURE                        │
│                         (Bonus Features)                              │
│                                                                       │
│  ┌────────────────┐        ┌──────────────────┐                     │
│  │ POST /assign   │───────▶│    Amazon SNS    │                     │
│  │   Lambda       │        │  Notifications   │                     │
│  └────────────────┘        └──────────────────┘                     │
│         │                                                            │
│         │                                                            │
│         └──────────────┐                                            │
│                        ▼                                             │
│               ┌─────────────────┐                                    │
│               │  EventBridge    │                                    │
│               │   Event Bus     │                                    │
│               └────────┬────────┘                                    │
│                        │                                             │
│                        │ Event Pattern:                              │
│                        │ source: delivery.allocation                 │
│                        │ detailType: OrderAssigned                   │
│                        │                                             │
│                        ▼                                             │
│               ┌─────────────────┐                                    │
│               │  Lambda Logger  │                                    │
│               │   Function      │                                    │
│               └────────┬────────┘                                    │
│                        │                                             │
│                        ▼                                             │
│               ┌─────────────────┐                                    │
│               │   Amazon S3     │                                    │
│               │  Event Logs     │                                    │
│               │                 │                                    │
│               │  Structure:     │                                    │
│               │  assignments/   │                                    │
│               │    YYYY-MM-DD/  │                                    │
│               │      {id}.json  │                                    │
│               └─────────────────┘                                    │
└───────────────────────────────────────────────────────────────────────┘


┌───────────────────────────────────────────────────────────────────────┐
│                      NETWORKING & SECURITY                            │
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                      VPC Configuration                        │   │
│  │                                                               │   │
│  │  ┌──────────────┐  ┌────────────────┐  ┌──────────────────┐ │   │
│  │  │   Public     │  │    Private     │  │    Isolated      │ │   │
│  │  │   Subnets    │  │    Subnets     │  │    Subnets       │ │   │
│  │  │              │  │                │  │                  │ │   │
│  │  │ - NAT GW     │  │ - Lambda       │  │ - RDS Aurora     │ │   │
│  │  │ - IGW        │  │ - Egress to    │  │ - No internet    │ │   │
│  │  │              │  │   internet     │  │   access         │ │   │
│  │  └──────────────┘  └────────────────┘  └──────────────────┘ │   │
│  │                                                               │   │
│  │  Security Groups:                                            │   │
│  │  ├─ Lambda SG: Outbound only                                │   │
│  │  └─ RDS SG: Port 5432 from Lambda SG only                   │   │
│  │                                                               │   │
│  │  Secrets:                                                    │   │
│  │  └─ AWS Secrets Manager: Database credentials               │   │
│  └──────────────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────────────┘
```

## Key Architectural Decisions

### 1. Database Choice: Aurora Serverless v2 PostgreSQL

**Why PostgreSQL over DynamoDB:**
- Complex querying requirements (availability schedules, active order counts, geospatial)
- Natural relational model (orders ↔ agents)
- PostGIS extension for efficient distance calculations
- JSONB support for flexible schedule storage
- Better for search/filter operations
- ACID transactions ensure consistency during concurrent assignments

**Aurora Serverless v2 Benefits:**
- Auto-scales based on demand (0.5 - 2 ACU)
- Pause when idle for cost savings
- Fully managed with automated backups
- Multi-AZ for high availability

### 2. Infrastructure: AWS CDK (TypeScript)

**Why CDK over SAM/CloudFormation:**
- Type-safe infrastructure with TypeScript
- Programmatic constructs for reusability
- Better for complex setups (VPC, RDS, EventBridge)
- Higher-level abstractions (L2/L3 constructs)
- Aligns with application code language

### 3. Frontend: Next.js 14 App Router

**Why Next.js 14:**
- React Server Components for performance
- Built-in optimization (code splitting, image optimization)
- TypeScript support out of the box
- Easy Vercel deployment
- Modern App Router architecture

### 4. API Design: REST over GraphQL

**Why REST:**
- Simpler for straightforward CRUD operations
- Better caching with API Gateway
- Easier API key authentication
- Lower complexity for this use case
- Standard HTTP methods align with operations

## Allocation Algorithm

```
┌─────────────────────────────────────────────────────┐
│          Order Assignment Algorithm                 │
│                                                     │
│  Input: order_id                                   │
│                                                     │
│  1. Fetch order from database                      │
│     ├─ Validate order exists                       │
│     └─ Check status is "unassigned"               │
│                                                     │
│  2. Extract pickup_time                            │
│     └─ Convert to HH:mm format                     │
│                                                     │
│  3. Query available agents:                        │
│     WHERE is_available = true                      │
│     AND active_order_count < 3                     │
│                                                     │
│  4. Filter by availability schedule:               │
│     FOR EACH agent:                                │
│       FOR EACH schedule IN availability_schedule:  │
│         IF pickup_time >= schedule.start           │
│            AND pickup_time <= schedule.end         │
│            THEN agent is eligible                  │
│                                                     │
│  5. Calculate distances (Haversine formula):       │
│     FOR EACH eligible_agent:                       │
│       distance = haversine(                        │
│         pickup_coordinate,                         │
│         agent.current_location                     │
│       )                                            │
│                                                     │
│  6. Select closest agent:                          │
│     closest_agent = MIN(distances)                 │
│                                                     │
│  7. Assign order (within transaction):             │
│     UPDATE orders                                  │
│     SET status = 'assigned',                       │
│         assigned_agent_id = closest_agent.id       │
│     WHERE id = order_id                            │
│                                                     │
│  8. Send notifications:                            │
│     ├─ Publish to SNS Topic                        │
│     └─ Emit EventBridge event                      │
│                                                     │
│  Output: Updated order with assigned agent         │
└─────────────────────────────────────────────────────┘
```

### Haversine Distance Formula

```typescript
function calculateDistance(coord1, coord2) {
  const R = 6371; // Earth's radius in km
  const dLat = toRadians(coord2.lat - coord1.lat);
  const dLng = toRadians(coord2.lng - coord1.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(coord1.lat)) *
    Math.cos(toRadians(coord2.lat)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
}
```

## Scalability Considerations

### Current Capacity
- API Gateway: 10,000 requests/second (AWS limit)
- Lambda: 1,000 concurrent executions per region
- Aurora: Scales to 128 ACU if needed
- Auto-scaling at all layers

### Future Enhancements
1. **Global Distribution:** CloudFront + Regional deployments
2. **Caching:** ElastiCache for frequently accessed data
3. **Read Replicas:** Aurora read replicas for analytics
4. **Queue-based Processing:** SQS for async assignment processing
5. **WebSocket:** API Gateway WebSocket for real-time updates

## Cost Breakdown (Estimated Monthly)

| Service | Usage | Cost |
|---------|-------|------|
| Aurora Serverless v2 | 50 ACU-hours/month | ~$25 |
| Lambda | 1M requests, 512MB, 1s avg | ~$5 |
| API Gateway | 1M requests | ~$3.50 |
| Data Transfer | 10GB | ~$1 |
| S3 | 1GB storage, 100k requests | ~$0.50 |
| SNS | 1000 notifications | ~$0.50 |
| **Total** | | **~$35/month** |

*Costs assume low-medium traffic. Aurora can scale to zero when idle.*

## Security Best Practices

1. **API Security:** API Key authentication + rate limiting
2. **Network Isolation:** VPC with private subnets for sensitive resources
3. **Secrets Management:** AWS Secrets Manager for credentials
4. **Least Privilege:** IAM roles with minimal permissions
5. **Encryption:**
   - At rest: RDS encryption, S3 encryption
   - In transit: HTTPS/TLS only
6. **Monitoring:** CloudWatch Logs + Alarms

## Monitoring & Observability

### CloudWatch Metrics
- Lambda: Invocations, Errors, Duration
- API Gateway: 4xx/5xx errors, Latency
- RDS: CPU, Connections, Read/Write latency

### CloudWatch Alarms
- Lambda error rate > 5%
- API Gateway latency > 1s
- RDS connection count > 80% capacity

### Logging
- Lambda: CloudWatch Logs with structured JSON
- API Gateway: Access logs to CloudWatch
- EventBridge: All assignment events to S3

---

**Last Updated:** 2025-11-08
**Version:** 1.0.0