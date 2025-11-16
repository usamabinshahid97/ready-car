#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { DeliveryAllocationStackCognito } from '../lib/delivery-allocation-stack-cognito';

const app = new cdk.App();

new DeliveryAllocationStackCognito(app, 'DeliveryAllocationStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
  },
  description: 'Delivery Order Allocation System - Full Stack AWS Application with Cognito Authentication',
  tags: {
    Project: 'DeliveryAllocation',
    Environment: 'Production',
    ManagedBy: 'CDK',
    AuthType: 'Cognito-JWT',
  },
});

app.synth();
