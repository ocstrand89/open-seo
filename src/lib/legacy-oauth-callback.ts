// better-auth 1.7 moved generic OAuth callbacks from /oauth2/callback/:id to
// the core /callback/:id. The Google OAuth client still has the old URIs
// registered, so the two Google providers keep sending the old address
// (redirectURI below) and /api/auth/$ forwards it to the new handler
// (forwardLegacyOAuthCallback). Changing the registered URIs in Google Cloud
// would let both go; until then, removing either breaks Search Console and
// Analytics linking with redirect_uri_mismatch.
const LEGACY_OAUTH_CALLBACK_PREFIX = "/api/auth/oauth2/callback/";

export function legacyOAuthRedirectURI(baseUrl: string, providerId: string) {
  return `${baseUrl.replace(/\/+$/, "")}${LEGACY_OAUTH_CALLBACK_PREFIX}${providerId}`;
}

// The path better-auth 1.7 answers for a request on the old callback path,
// or null for any other path.
export function legacyOAuthCallbackPath(pathname: string): string | null {
  if (!pathname.startsWith(LEGACY_OAUTH_CALLBACK_PREFIX)) return null;
  const id = pathname.slice(LEGACY_OAUTH_CALLBACK_PREFIX.length);
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  return `/api/auth/callback/${id}`;
}

// The request better-auth should see: one on the old callback path is
// re-addressed to the new one, query (code, state) and headers (the state
// cookie) intact; anything else is passed through untouched.
export function forwardLegacyOAuthCallback(request: Request): Request {
  const url = new URL(request.url);
  const path = legacyOAuthCallbackPath(url.pathname);
  if (!path) return request;
  url.pathname = path;
  return new Request(url, request);
}
