/**
 * AWS Amplify Configuration
 * Connects to Cognito User Pool for authentication
 */

export const amplifyConfig = {
  Auth: {
    Cognito: {
      userPoolId: process.env.NEXT_PUBLIC_USER_POOL_ID || '',
      userPoolClientId: process.env.NEXT_PUBLIC_USER_POOL_CLIENT_ID || '',
      userPoolRegion: 'us-east-1',
    },
  },
};
