import { describe, expect, it } from "vitest";
import {
  forwardLegacyOAuthCallback,
  legacyOAuthCallbackPath,
  legacyOAuthRedirectURI,
} from "@/lib/legacy-oauth-callback";

describe("legacy OAuth callback", () => {
  it("keeps sending the URI registered before better-auth 1.7", () => {
    expect(
      legacyOAuthRedirectURI(
        "https://app.example.com/",
        "google-search-console",
      ),
    ).toBe(
      "https://app.example.com/api/auth/oauth2/callback/google-search-console",
    );
  });

  it("forwards the old callback to 1.7's, with its query and cookies", async () => {
    const request = new Request(
      "https://app.example.com/api/auth/oauth2/callback/google-analytics?code=c&state=s",
      { headers: { cookie: "state=1" } },
    );
    const forwarded = forwardLegacyOAuthCallback(request);
    const url = new URL(forwarded.url);
    expect(url.pathname).toBe("/api/auth/callback/google-analytics");
    expect(url.search).toBe("?code=c&state=s");
    expect(forwarded.headers.get("cookie")).toBe("state=1");
  });

  it("leaves every other auth path alone", () => {
    const request = new Request(
      "https://app.example.com/api/auth/oauth2/authorize",
    );
    expect(forwardLegacyOAuthCallback(request)).toBe(request);
    expect(
      legacyOAuthCallbackPath("/api/auth/oauth2/callback/../x"),
    ).toBeNull();
  });
});
