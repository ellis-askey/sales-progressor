# Sign-in providers

Configure each environment separately. Use the matching HTTPS origin for NEXTAUTH_URL. Keep provider credentials server-side.

| Provider | Environment | Return path |
| --- | --- | --- |
| Google | GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | /api/auth/callback/google |
| Microsoft | AZURE_AD_CLIENT_ID, AZURE_AD_CLIENT_SECRET, AZURE_AD_TENANT_ID | /api/auth/callback/azure-ad |
| Apple | APPLE_CLIENT_ID, APPLE_CLIENT_SECRET | /api/auth/callback/apple |

For Apple, use [Apple Developer web configuration](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/). Associate the Services ID with a primary app using Sign in with Apple. Register each domain and its full HTTPS return URL. Use the Services ID as APPLE_CLIENT_ID. Generate a signed client secret with the team's Sign in with Apple key and record its expiry for rotation. Keep the private key out of the repository. Renew the secret before it expires. The Apple button appears after both variables are set and the app is restarted. Use a stable HTTPS test domain for live Apple testing.

The Auth gallery uses sample actions. On staging, test each provider with a new account and a returning linked account. Check cancellation, mismatched sign-in methods, agency approval and progression-business creation. For Apple, test both email choices. With Hide My Email, verify a separate work address, check invalid, expired and reused codes, and confirm a returning Apple login still finds the same account. Verify the last-used badge after sign-out. No automatic linking by email.
