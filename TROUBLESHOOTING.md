# Troubleshooting

## Authentication Issues

### Issue: Localhost works but Vercel deployment doesn't

**Symptoms:**
- Frontend works on `localhost:3000` with credentials
- Frontend at `https://frontend-zeta-brown-61.vercel.app` fails authentication
- Same credentials, different behavior

**Working Credentials:**
- Admin: `admin@example.com` / `AdminPass123!`
- Viewer: `viewer@example.com` / `ViewerPass123!`
- Driver: `alice.green@example.com` / `AlicePass123!`

**Root Cause (from previous fix):**
Users created with `admin-set-user-password --permanent` don't initialize SRP verifiers properly. Must use temporary password flow with NEW_PASSWORD_REQUIRED challenge.

**Current Investigation:**
- Localhost: ✅ Working
- Vercel deployment: ❌ Not working
- Same Cognito User Pool ID: `us-east-1_uq5DJTGZ0`
- Same Client ID: `6k8omvujlbat8e0um123r3dfr2`

**Possible causes:**
1. Environment variables not properly set in Vercel
2. Vercel deployment using cached/old build
3. CORS or domain restrictions in Cognito
4. Browser cache/cookies issue on production domain

**Next steps:**
- Verify Vercel environment variables
- Check Vercel deployment logs
- Test in incognito window
- Verify Cognito app client callback URLs
