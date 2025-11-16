import { SNSEvent, SNSEventRecord } from 'aws-lambda';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { getAgentById } from '../../lib/database';

const sesClient = new SESClient({ region: process.env.AWS_REGION || 'us-east-1' });

// Email configuration
const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@example.com';
const ENABLE_EMAIL = process.env.ENABLE_EMAIL === 'true';

/**
 * Lambda function triggered by SNS when a new order is assigned
 * This function processes the notification and can:
 * - Send push notifications to driver mobile apps
 * - Send SMS/Email notifications
 * - Trigger webhooks to external systems
 * - Log notifications for analytics
 */
export const handler = async (event: SNSEvent): Promise<void> => {
  console.log('Received SNS event:', JSON.stringify(event, null, 2));

  for (const record of event.Records) {
    await processNotification(record);
  }
};

async function processNotification(record: SNSEventRecord): Promise<void> {
  try {
    const message = JSON.parse(record.Sns.Message);
    const subject = record.Sns.Subject;

    console.log('Processing notification:', {
      subject,
      message,
      timestamp: record.Sns.Timestamp,
    });

    // Extract order assignment details
    const {
      orderId,
      storeName,
      agentId,
      agentName,
      pickupTime,
    } = message;

    console.log(`Order ${orderId} assigned to ${agentName} (${agentId})`);
    console.log(`Store: ${storeName}, Pickup: ${pickupTime}`);

    // Send email notification to driver
    if (ENABLE_EMAIL) {
      await sendEmailToDriver(agentId, message);
    }

    console.log('Notification processed successfully');
  } catch (error) {
    console.error('Error processing notification:', error);
    // Don't throw - we don't want SNS to retry
  }
}

/**
 * Send email notification to driver
 */
async function sendEmailToDriver(agentId: string, message: any): Promise<void> {
  try {
    // Get agent details from database to retrieve email
    const agent = await getAgentById(agentId);

    if (!agent || !agent.email) {
      console.error(`Agent ${agentId} not found or has no email address`);
      return;
    }

    const toEmail = agent.email;
    const pickupDate = new Date(message.pickupTime);

    // Create HTML email body
    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background-color: #4CAF50; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
    .content { background-color: #f9f9f9; padding: 20px; border: 1px solid #ddd; border-radius: 0 0 5px 5px; }
    .detail { margin: 10px 0; padding: 10px; background-color: white; border-left: 4px solid #4CAF50; }
    .detail strong { color: #4CAF50; }
    .footer { margin-top: 20px; padding: 10px; text-align: center; font-size: 12px; color: #777; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🚗 New Delivery Assignment!</h1>
    </div>
    <div class="content">
      <p>Hi ${agent.name},</p>
      <p>You have been assigned a new delivery order. Here are the details:</p>

      <div class="detail">
        <strong>Order ID:</strong> ${message.orderId}
      </div>

      <div class="detail">
        <strong>Store Name:</strong> ${message.storeName}
      </div>

      <div class="detail">
        <strong>Pickup Time:</strong> ${pickupDate.toLocaleString('en-US', {
          dateStyle: 'full',
          timeStyle: 'short'
        })}
      </div>

      <p style="margin-top: 20px;">Please ensure you arrive at the pickup location on time.</p>
      <p>Thank you!</p>
    </div>
    <div class="footer">
      <p>This is an automated message from the Delivery Allocation System.</p>
      <p>Please do not reply to this email.</p>
    </div>
  </div>
</body>
</html>`;

    // Create plain text version
    const textBody = `
New Delivery Assignment

Hi ${agent.name},

You have been assigned a new delivery order. Here are the details:

Order ID: ${message.orderId}
Store Name: ${message.storeName}
Pickup Time: ${pickupDate.toLocaleString()}

Please ensure you arrive at the pickup location on time.

Thank you!

---
This is an automated message from the Delivery Allocation System.
`;

    // Send email via SES
    await sesClient.send(
      new SendEmailCommand({
        Source: FROM_EMAIL,
        Destination: {
          ToAddresses: [toEmail],
        },
        Message: {
          Subject: {
            Data: `New Delivery Assignment - ${message.storeName}`,
          },
          Body: {
            Html: {
              Data: htmlBody,
            },
            Text: {
              Data: textBody,
            },
          },
        },
      })
    );

    console.log(`Email sent successfully to ${toEmail} for agent ${agent.name}`);
  } catch (error) {
    console.error('Error sending email:', error);
    // Don't throw - we don't want to fail the Lambda execution
  }
}

/**
 * Example: Send push notification via Firebase Cloud Messaging
 */
/*
async function sendPushNotification(agentId: string, message: any): Promise<void> {
  // Use Firebase Admin SDK or AWS SNS Mobile Push
  // This requires device tokens to be stored in agent records

  console.log(`Push notification sent to agent ${agentId}`);
}
*/

/**
 * Example: Trigger webhook to external system
 */
/*
async function triggerWebhook(message: any): Promise<void> {
  const fetch = require('node-fetch');

  const webhookUrl = process.env.WEBHOOK_URL || 'https://example.com/webhook';

  await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      event: 'order.assigned',
      data: message,
    }),
  });

  console.log('Webhook triggered successfully');
}
*/
