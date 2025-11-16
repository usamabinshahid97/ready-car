import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import * as path from 'path';

export class DeliveryAllocationStackCognito extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // ============================================
    // COGNITO USER POOL & AUTHENTICATION
    // ============================================

    // User Pool
    const userPool = new cognito.UserPool(this, 'DeliveryUserPool', {
      userPoolName: 'delivery-allocation-users',
      selfSignUpEnabled: false, // Only admins can create users
      signInAliases: {
        email: true,
        username: true,
      },
      autoVerify: {
        email: true,
      },
      standardAttributes: {
        email: {
          required: true,
          mutable: true,
        },
        fullname: {
          required: true,
          mutable: true,
        },
      },
      customAttributes: {
        // Custom attribute to link driver users to agent ID
        agentId: new cognito.StringAttribute({ mutable: true }),
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // For demo - change for production
    });

    // User Pool Client (for frontend)
    const userPoolClient = new cognito.UserPoolClient(this, 'DeliveryUserPoolClient', {
      userPool,
      userPoolClientName: 'delivery-web-client',
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
      preventUserExistenceErrors: true,
      generateSecret: false, // Public client (web/mobile)
    });

    // User Groups (Roles)
    new cognito.CfnUserPoolGroup(this, 'AdminGroup', {
      userPoolId: userPool.userPoolId,
      groupName: 'admin',
      description: 'Administrators - full system access, create orders, manage operations',
      precedence: 1,
    });

    new cognito.CfnUserPoolGroup(this, 'DriverGroup', {
      userPoolId: userPool.userPoolId,
      groupName: 'driver',
      description: 'Drivers (Agents) - view own orders, update status and availability',
      precedence: 2,
    });

    new cognito.CfnUserPoolGroup(this, 'ViewerGroup', {
      userPoolId: userPool.userPoolId,
      groupName: 'viewer',
      description: 'Viewers - read-only access to all data',
      precedence: 3,
    });

    // ============================================
    // VPC & NETWORKING (FREE TIER - No NAT Gateway)
    // ============================================

    const vpc = new ec2.Vpc(this, 'DeliveryAllocationVPC', {
      maxAzs: 2,
      natGateways: 0, // No NAT Gateway to avoid costs
      subnetConfiguration: [
        {
          name: 'Public',
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
      ],
    });

    const dbSecurityGroup = new ec2.SecurityGroup(this, 'DatabaseSecurityGroup', {
      vpc,
      description: 'Security group for RDS PostgreSQL',
      allowAllOutbound: true,
    });

    // Allow public access to PostgreSQL (for demo/development only!)
    // For production, restrict to specific IPs or use VPC
    dbSecurityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(5432),
      'Allow public access to PostgreSQL (demo only - restrict in production)'
    );

    // ============================================
    // DATABASE (FREE TIER - RDS PostgreSQL t3.micro)
    // ============================================

    const dbCredentials = new secretsmanager.Secret(this, 'DBCredentials', {
      secretName: 'delivery-allocation-db-credentials',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: 'postgres' }),
        generateStringKey: 'password',
        excludePunctuation: true,
        includeSpace: false,
      },
    });

    // RDS PostgreSQL Free Tier (t3.micro, 20GB storage, 750 hours/month for 12 months)
    const dbInstance = new rds.DatabaseInstance(this, 'DeliveryAllocationDB', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_15_7,
      }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
      credentials: rds.Credentials.fromSecret(dbCredentials),
      databaseName: 'delivery_allocation',
      vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PUBLIC, // Public subnet (no NAT Gateway needed)
      },
      securityGroups: [dbSecurityGroup],
      allocatedStorage: 20, // Free tier: 20 GB
      maxAllocatedStorage: 20, // Disable autoscaling to stay in free tier
      storageType: rds.StorageType.GP2,
      publiclyAccessible: true, // Allow public access (for demo/development)
      backupRetention: cdk.Duration.days(7),
      deleteAutomatedBackups: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      deletionProtection: false,
    });

    // ============================================
    // SNS, EVENTBRIDGE, S3 (Bonus Features)
    // ============================================

    const assignmentTopic = new sns.Topic(this, 'AssignmentNotifications', {
      displayName: 'Delivery Order Assignment Notifications',
    });

    const eventLogBucket = new s3.Bucket(this, 'EventLogBucket', {
      bucketName: `delivery-allocation-events-${this.account}`,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const eventBus = new events.EventBus(this, 'DeliveryAllocationEventBus', {
      eventBusName: 'delivery-allocation-events',
    });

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

    eventLogBucket.grantWrite(eventLoggerFunction);

    new events.Rule(this, 'OrderAssignedRule', {
      eventBus,
      eventPattern: {
        source: ['delivery.allocation'],
        detailType: ['OrderAssigned'],
      },
      targets: [new targets.LambdaFunction(eventLoggerFunction)],
    });

    // ============================================
    // LAMBDA LAYER
    // ============================================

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
              'npm install --production --cache /tmp/npm-cache',
            ].join(' && '),
          ],
        },
      }),
      compatibleRuntimes: [lambda.Runtime.NODEJS_20_X],
      description: 'Shared dependencies for Lambda functions',
    });

    // ============================================
    // LAMBDA ENVIRONMENT VARIABLES
    // ============================================

    const lambdaEnvironment = {
      DB_HOST: dbInstance.dbInstanceEndpointAddress,
      DB_PORT: '5432',
      DB_NAME: 'delivery_allocation',
      DB_USER: 'postgres',
      DB_PASSWORD: dbCredentials.secretValueFromJson('password').unsafeUnwrap(),
      SNS_TOPIC_ARN: assignmentTopic.topicArn,
      EVENT_BUS_NAME: eventBus.eventBusName,
      // AWS_REGION is automatically provided by Lambda runtime
      USER_POOL_ID: userPool.userPoolId,
    };

    // ============================================
    // LAMBDA FUNCTIONS
    // ============================================

    const createLambdaFunction = (
      id: string,
      functionName: string
    ): lambda.Function => {
      return new lambda.Function(this, id, {
        functionName: `delivery-allocation-${functionName}`,
        runtime: lambda.Runtime.NODEJS_20_X,
        handler: `functions/${functionName}/index.handler`,
        code: lambda.Code.fromAsset(
          path.join(__dirname, `../../backend/dist`)
        ),
        environment: lambdaEnvironment,
        // No VPC needed - database is publicly accessible
        timeout: cdk.Duration.seconds(30),
        memorySize: 512,
        layers: [sharedLayer],
      });
    };

    const getOrdersFunction = createLambdaFunction('GetOrders', 'getOrders');
    const getAgentsFunction = createLambdaFunction('GetAgents', 'getAgents');
    const createOrderFunction = createLambdaFunction('CreateOrder', 'createOrder');
    const assignOrderFunction = createLambdaFunction('AssignOrder', 'assignOrder');
    const completeOrderFunction = createLambdaFunction('CompleteOrder', 'completeOrder');
    const resetOrderFunction = createLambdaFunction('ResetOrder', 'resetOrder');

    // Driver-specific functions
    const getMyOrdersFunction = createLambdaFunction('GetMyOrders', 'getMyOrders');
    const updateAvailabilityFunction = createLambdaFunction('UpdateAvailability', 'updateAvailability');

    // Documentation functions (no VPC, no database access needed)
    const swaggerUIFunction = new lambda.Function(this, 'SwaggerUI', {
      functionName: 'delivery-allocation-swaggerUI',
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'functions/swaggerUI/index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../../backend/dist')),
      timeout: cdk.Duration.seconds(10),
      memorySize: 256,
    });

    const getOpenAPISpecFunction = new lambda.Function(this, 'GetOpenAPISpec', {
      functionName: 'delivery-allocation-getOpenAPISpec',
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'functions/getOpenAPISpec/index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../../backend/dist')),
      timeout: cdk.Duration.seconds(10),
      memorySize: 256,
    });

    // Grant permissions
    assignmentTopic.grantPublish(assignOrderFunction);
    assignOrderFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['events:PutEvents'],
        resources: [eventBus.eventBusArn],
      })
    );

    // ============================================
    // API GATEWAY WITH COGNITO AUTHORIZATION
    // ============================================

    const api = new apigateway.RestApi(this, 'DeliveryAllocationAPI', {
      restApiName: 'Delivery Allocation API',
      description: 'API for Delivery Order Allocation System with Cognito Auth',
      deployOptions: {
        stageName: 'prod',
        throttlingRateLimit: 100,
        throttlingBurstLimit: 200,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: [
          'Content-Type',
          'Authorization',
          'X-Amz-Date',
          'X-Api-Key',
          'X-Amz-Security-Token',
        ],
      },
    });

    // Cognito Authorizer
    const authorizer = new apigateway.CognitoUserPoolsAuthorizer(this, 'CognitoAuthorizer', {
      cognitoUserPools: [userPool],
      authorizerName: 'CognitoAuthorizer',
      identitySource: 'method.request.header.Authorization',
    });

    // Common method options with Cognito authorization
    const authorizedMethodOptions = {
      authorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    };

    // API Resources
    const orders = api.root.addResource('orders');
    const agents = api.root.addResource('agents');
    const assign = api.root.addResource('assign');
    const complete = api.root.addResource('complete');
    const reset = api.root.addResource('reset');
    const myOrders = api.root.addResource('my-orders');
    const availability = api.root.addResource('availability');

    // Endpoints with Cognito authorization
    orders.addMethod('GET', new apigateway.LambdaIntegration(getOrdersFunction), authorizedMethodOptions);
    orders.addMethod('POST', new apigateway.LambdaIntegration(createOrderFunction), authorizedMethodOptions);
    agents.addMethod('GET', new apigateway.LambdaIntegration(getAgentsFunction), authorizedMethodOptions);
    assign.addMethod('POST', new apigateway.LambdaIntegration(assignOrderFunction), authorizedMethodOptions);
    complete.addMethod('POST', new apigateway.LambdaIntegration(completeOrderFunction), authorizedMethodOptions);
    reset.addMethod('POST', new apigateway.LambdaIntegration(resetOrderFunction), authorizedMethodOptions);

    // Driver-specific endpoints
    myOrders.addMethod('GET', new apigateway.LambdaIntegration(getMyOrdersFunction), authorizedMethodOptions);
    availability.addMethod('PUT', new apigateway.LambdaIntegration(updateAvailabilityFunction), authorizedMethodOptions);

    // Documentation endpoints (public access - no authorization)
    const docs = api.root.addResource('docs');
    const openapiYaml = api.root.addResource('openapi.yaml');

    docs.addMethod('GET', new apigateway.LambdaIntegration(swaggerUIFunction), {
      authorizationType: apigateway.AuthorizationType.NONE,
    });

    openapiYaml.addMethod('GET', new apigateway.LambdaIntegration(getOpenAPISpecFunction), {
      authorizationType: apigateway.AuthorizationType.NONE,
    });

    // ============================================
    // OUTPUTS
    // ============================================

    new cdk.CfnOutput(this, 'UserPoolId', {
      value: userPool.userPoolId,
      description: 'Cognito User Pool ID',
      exportName: 'DeliveryUserPoolId',
    });

    new cdk.CfnOutput(this, 'UserPoolClientId', {
      value: userPoolClient.userPoolClientId,
      description: 'Cognito User Pool Client ID',
      exportName: 'DeliveryUserPoolClientId',
    });

    new cdk.CfnOutput(this, 'UserPoolArn', {
      value: userPool.userPoolArn,
      description: 'Cognito User Pool ARN',
    });

    new cdk.CfnOutput(this, 'ApiEndpoint', {
      value: api.url,
      description: 'API Gateway endpoint URL',
    });

    new cdk.CfnOutput(this, 'SwaggerDocsURL', {
      value: `${api.url}docs`,
      description: 'Swagger API Documentation URL (publicly accessible)',
      exportName: 'DeliverySwaggerDocsURL',
    });

    new cdk.CfnOutput(this, 'DatabaseEndpoint', {
      value: dbInstance.dbInstanceEndpointAddress,
      description: 'Database instance endpoint',
    });

    new cdk.CfnOutput(this, 'EventLogBucketName', {
      value: eventLogBucket.bucketName,
      description: 'S3 bucket for event logs',
    });

    new cdk.CfnOutput(this, 'SNSTopicArn', {
      value: assignmentTopic.topicArn,
      description: 'SNS Topic ARN for assignment notifications',
    });
  }
}
