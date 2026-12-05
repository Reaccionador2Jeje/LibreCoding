# LibreCoding account integration

LibreCoding delegates account creation and authentication to AtDev Accounts.

- Issuer: https://atdev-accounts.onrender.com
- Public OIDC client: `librecoding`
- Flow: Authorization Code + PKCE using S256
- Scopes: `openid profile email offline_access`
- Callback: `https://Reaccionador2Jeje.github.io/LibreCoding/oauth/callback`

## Browser security

The browser never receives or stores a user's password. The authorization code
is exchanged with the verifier created by the browser. The callback verifies
the one-time OAuth state before exchanging the code. Access and rotating refresh
tokens are held in `sessionStorage`, not in persistent local storage. They are
cleared when the user signs out or when refresh fails.

The profile page displays the account name and email only inside the user's own
signed-in session. Do not display email addresses or other account identifiers
in public community content.

## Deployment requirements

The AtDev Accounts service must include
`https://reaccionador2jeje.github.io` in `ALLOWED_ORIGINS`. The account
service's Render blueprint is maintained in the AtDev Accounts repository.
After syncing the blueprint and deploying, verify:

1. `/healthz` reports a healthy database.
2. OIDC discovery lists the expected issuer and endpoints.
3. The `librecoding` client has the exact callback URI above.
4. Registration, consent, callback, profile loading, token refresh and logout
   work from the deployed GitHub Pages origin.

## Scope boundary

This integration provides identity and a private account view. It does not
provide a persistent social feed, cross-device learning progress, project
ownership APIs or moderation. Those require a separate backend and must not be
represented as working until implemented and tested.
