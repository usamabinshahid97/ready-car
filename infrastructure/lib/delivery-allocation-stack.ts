import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import * as path from 'path';

export class DeliveryAllocationStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // VPC for RDS and Lambda
    const vpc = new ec2.Vpc(this, 'DeliveryAllocationVPC', {
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [
        {
          name: 'Public',
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
        {
          name: 'Private',
          subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
          cidrMask: 24,
        },
        {
          name: 'Isolated',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    });

    // Security group for Lambda functions
    const lambdaSecurityGroup = new ec2.SecurityGroup(this, 'LambdaSecurityGroup', {
      vpc,
      description: 'Security group for Lambda functions',
      allowAllOutbound: true,
    });

    // Security group for RDS
    const dbSecurityGroup = new ec2.SecurityGroup(this, 'DatabaseSecurityGroup', {
      vpc,
      description: 'Security group for RDS PostgreSQL',
      allowAllOutbound: false,
    });

    // Allow Lambda to access RDS
    dbSecurityGroup.addIngressRule(
      lambdaSecurityGroup,
      ec2.Port.tcp(5432),
      'Allow Lambda to access PostgreSQL'
    );

    // Database credentials
    const dbCredentials = new secretsmanager.Secret(this, 'DBCredentials', {
      secretName: 'delivery-allocation-db-credentials',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: 'postgres' }),
        generateStringKey: 'password',
        excludePunctuation: true,
        includeSpace: false,
      },
    });

    // Aurora Serverless v2 PostgreSQL Database
    const dbCluster = new rds.DatabaseCluster(this, 'DeliveryAllocationDB', {
      engine: rds.DatabaseClusterEngine.auroraPostgres({
        version: rds.AuroraPostgresEngineVersion.VER_15_4,
      }),
      credentials: rds.Credentials.fromSecret(dbCredentials),
      defaultDatabaseName: 'delivery_allocation',
      writer: rds.ClusterInstance.serverlessV2('writer'),
      readers: [
        rds.ClusterInstance.serverlessV2('reader', { scaleWithWriter: true }),
      ],
      serverlessV2MinCapacity: 0.5,
      serverlessV2MaxCapacity: 2,
      vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
      },
      securityGroups: [dbSecurityGroup],
      backup: {
        retention: cdk.Duration.days(7),
      },
      removalPolicy: cdk.RemovalPolicy.DESTROY, // For development - change for production
    });

    // SNS Topic for assignment notifications (Bonus Feature)
    const assignmentTopic = new sns.Topic(this, 'AssignmentNotifications', {
      displayName: 'Delivery Order Assignment Notifications',
    });

    // S3 Bucket for event logs (Bonus Feature)
    const eventLogBucket = new s3.Bucket(this, 'EventLogBucket', {
      bucketName: `delivery-allocation-events-${this.account}`,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // For development - change for production
      autoDeleteObjects: true, // For development - change for production
    });

    // EventBridge Bus for custom events
    const eventBus = new events.EventBus(this, 'DeliveryAllocationEventBus', {
      eventBusName: 'delivery-allocation-events',
    });

    // Lambda function to log events to S3
    const eventLoggerFunction = new lambda.Function(this, 'EventLoggerFunction', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromInline(`
        const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
        const s3 = new S3Client({});

        exports.handler = async (event) => {
          console.log('Received event:', JSON.stringify(event));

          const timestamp = new Date().toISOString();
          const key = \`assignments/\${timestamp.split('T')[0]}/\${event.id}.json\`;

          try {
            await s3.send(new PutObjectCommand({
              Bucket: process.env.BUCKET_NAME,
              Key: key,
              Body: JSON.stringify(event, null, 2),
              ContentType: 'application/json',
            }));

            console.log(\`Event logged to S3: \${key}\`);
            return { statusCode: 200, body: 'Event logged successfully' };
          } catch (error) {
            console.error('Error logging event:', error);
            throw error;
          }
        };
      `),
      environment: {
        BUCKET_NAME: eventLogBucket.bucketName,
      },
      timeout: cdk.Duration.seconds(30),
    });

    // Grant S3 write permissions to event logger
    eventLogBucket.grantWrite(eventLoggerFunction);

    // EventBridge Rule to trigger S3 logging
    new events.Rule(this, 'OrderAssignedRule', {
      eventBus,
      eventPattern: {
        source: ['delivery.allocation'],
        detailType: ['OrderAssigned'],
      },
      targets: [new targets.LambdaFunction(eventLoggerFunction)],
    });

    // Lambda layer for shared dependencies
    const sharedLayer = new lambda.LayerVersion(this, 'SharedDependencies', {
      code: lambda.Code.fromAsset(path.join(__dirname, '../../backend'), {
        bundling: {
          image: lambda.Runtime.NODEJS_20_X.bundlingImage,
          command: [
            'bash',
            '-c',
            [
              'mkdir -p /asset-output/nodejs',
              'cp package.json /asset-output/nodejs/',
              'cd /asset-output/nodejs',
              'npm install --production',
            ].join(' && '),
          ],
        },
      }),
      compatibleRuntimes: [lambda.Runtime.NODEJS_20_X],
      description: 'Shared dependencies for Lambda functions',
    });

    // Common Lambda environment variables
    const lambdaEnvironment = {
      DB_HOST: dbCluster.clusterEndpoint.hostname,
      DB_PORT: '5432',
      DB_NAME: 'delivery_allocation',
      DB_USER: 'postgres',
      DB_PASSWORD: dbCredentials.secretValueFromJson('password').unsafeUnwrap(),
      SNS_TOPIC_ARN: assignmentTopic.topicArn,
      EVENT_BUS_NAME: eventBus.eventBusName,
      AWS_REGION: this.region,
    };

    // Lambda Functions
    const getOrdersFunction = this.createLambdaFunction(
      'GetOrders',
      'getOrders',
      lambdaEnvironment,
      vpc,
      lambdaSecurityGroup,
      sharedLayer
    );

    const getAgentsFunction = this.createLambdaFunction(
      'GetAgents',
      'getAgents',
      lambdaEnvironment,
      vpc,
      lambdaSecurityGroup,
      sharedLayer
    );

    const createOrderFunction = this.createLambdaFunction(
      'CreateOrder',
      'createOrder',
      lambdaEnvironment,
      vpc,
      lambdaSecurityGroup,
      sharedLayer
    );

    const assignOrderFunction = this.createLambdaFunction(
      'AssignOrder',
      'assignOrder',
      lambdaEnvironment,
      vpc,
      lambdaSecurityGroup,
      sharedLayer
    );

    const completeOrderFunction = this.createLambdaFunction(
      'CompleteOrder',
      'completeOrder',
      lambdaEnvironment,
      vpc,
      lambdaSecurityGroup,
      sharedLayer
    );

    const resetOrderFunction = this.createLambdaFunction(
      'ResetOrder',
      'resetOrder',
      lambdaEnvironment,
      vpc,
      lambdaSecurityGroup,
      sharedLayer
    );

    // Grant SNS publish permissions to assign function
    assignmentTopic.grantPublish(assignOrderFunction);

    // Grant EventBridge permissions to assign function
    assignOrderFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['events:PutEvents'],
        resources: [eventBus.eventBusArn],
      })
    );

    // API Gateway
    const api = new apigateway.RestApi(this, 'DeliveryAllocationAPI', {
      restApiName: 'Delivery Allocation API',
      description: 'API for Delivery Order Allocation System',
      deployOptions: {
        stageName: 'prod',
        throttlingRateLimit: 100,
        throttlingBurstLimit: 200,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: ['Content-Type', 'X-Api-Key', 'Authorization'],
      },
    });

    // API Key (Senior Level Requirement)
    const apiKey = api.addApiKey('DeliveryAllocationApiKey', {
      apiKeyName: 'delivery-allocation-key',
      description: 'API Key for Delivery Allocation System',
    });

    // Usage Plan
    const usagePlan = api.addUsagePlan('UsagePlan', {
      name: 'Standard',
      throttle: {
        rateLimit: 100,
        burstLimit: 200,
      },
      quota: {
        limit: 10000,
        period: apigateway.Period.DAY,
      },
    });

    usagePlan.addApiKey(apiKey);
    usagePlan.addApiStage({
      stage: api.deploymentStage,
    });

    // API Resources and Methods
    const orders = api.root.addResource('orders');
    const agents = api.root.addResource('agents');
    const assign = api.root.addResource('assign');
    const complete = api.root.addResource('complete');
    const reset = api.root.addResource('reset');

    // GET /orders
    orders.addMethod('GET', new apigateway.LambdaIntegration(getOrdersFunction), {
      apiKeyRequired: true,
    });

    // POST /orders
    orders.addMethod('POST', new apigateway.LambdaIntegration(createOrderFunction), {
      apiKeyRequired: true,
    });

    // GET /agents
    agents.addMethod('GET', new apigateway.LambdaIntegration(getAgentsFunction), {
      apiKeyRequired: true,
    });

    // POST /assign
    assign.addMethod('POST', new apigateway.LambdaIntegration(assignOrderFunction), {
      apiKeyRequired: true,
    });

    // POST /complete
    complete.addMethod('POST', new apigateway.LambdaIntegration(completeOrderFunction), {
      apiKeyRequired: true,
    });

    // POST /reset
    reset.addMethod('POST', new apigateway.LambdaIntegration(resetOrderFunction), {
      apiKeyRequired: true,
    });

    // Outputs
    new cdk.CfnOutput(this, 'ApiEndpoint', {
      value: api.url,
      description: 'API Gateway endpoint URL',
    });

    new cdk.CfnOutput(this, 'ApiKeyId', {
      value: apiKey.keyId,
      description: 'API Key ID (retrieve value from AWS Console)',
    });

    new cdk.CfnOutput(this, 'DatabaseEndpoint', {
      value: dbCluster.clusterEndpoint.hostname,
      description: 'Database cluster endpoint',
    });

    new cdk.CfnOutput(this, 'EventLogBucket', {
      value: eventLogBucket.bucketName,
      description: 'S3 bucket for event logs',
    });

    new cdk.CfnOutput(this, 'SNSTopicArn', {
      value: assignmentTopic.topicArn,
      description: 'SNS Topic ARN for assignment notifications',
    });
  }

  private createLambdaFunction(
    id: string,
    functionName: string,
    environment: { [key: string]: string },
    vpc: ec2.IVpc,
    securityGroup: ec2.ISecurityGroup,
    layer: lambda.ILayerVersion
  ): lambda.Function {
    return new lambda.Function(this, id, {
      functionName: `delivery-allocation-${functionName}`,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(
        path.join(__dirname, `../../backend/dist/functions/${functionName}`)
      ),
      environment,
      vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
      },
      securityGroups: [securityGroup],
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      layers: [layer],
    });
  }
}
