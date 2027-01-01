# PostHog visit tracking

PostHog runs only in production, with a project token and the visitor's explicit consent. The consent banner covers analytics and session replay. Visitors with an older `cookieConsent` or `analyticsConsent` choice are asked again because those choices did not cover replay or linking tracking to signed-in accounts.

## Project settings

Before deploying, configure the EU PostHog project used by `NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN`:

- Session Replay and Heatmaps are already enabled on project `192444` (`sarpbc.org`). Its project token matches the production site.
- Recording retention is currently 30 days. Keep the project's retention settings and the privacy policy aligned when changing retention for recordings or events.
- Ensure the tracking proxy serves ingestion, flags and SDK assets. The configured host is `https://t.sarpbc.org`.

The client requests recordings for every consenting session, overriding sampling and URL/event/feature-flag triggers. Browser protections, network failures and project limits can still prevent delivery. This does not recover activity from before consent.

## Captured data

- Initial pageview, including acceptance on an already open page, and subsequent successful SPA navigation.
- Clicks, field changes, form submissions, repeated and unresponsive clicks.
- Page departure, including the SDK's page-duration and scroll metrics.
- Web vitals (LCP, CLS, FCP, INP) as `$web_vitals` events, with URLs reduced to origin and path. Network timing is not captured.
- Heatmaps and masked session replay, including mouse, touch and scroll interactions.
- Existing domain events such as match discovery, Pick'ems, Airriddle and authentication outcomes.

A random ID in session storage groups events within the visit. When a signed-in user is known, the client identifies them by account ID and creates a person profile with only the `username` property; the email address is never sent. The random ID is not merged into that profile (`reuseAnonymousId`), so each new tab does not add a distinct ID to the person and activity from before sign-in stays anonymous. Logout resets the identity and starts a new random ID and session. Anonymous visitors have no person profile. Backend events reuse the browser's tracing headers and session ID without creating person profiles.

Text, inputs and element attributes are masked. URL query parameters and fragments are removed, including replay URLs and heatmap URL keys. Console logs, automatic exceptions, network bodies/headers, canvas recording and cross-origin iframe recording are disabled.

## Consent lifecycle

The `trackingConsent` cookie remembers the choice for 180 days. Preferences can be changed from the cookie policy page. Withdrawal blocks new captures, stops replay and automatic capture, removes API tracing headers and resets the analytics identity. It does not delete events previously transmitted.

## Verification

Run the frontend typecheck, formatting and linting. The frontend has no automated tests, so check consent changes during asynchronous SDK loading, identification on login and reset on logout, pageview deduplication, aborted navigation, withdrawal and URL redaction by hand.

After deploying, verify with a browser visit that declining sends no PostHog events, acceptance captures the current page once, internal navigation and interactions share a session ID, replay content is masked, and withdrawal stops new tracking. Verify an actual recording in PostHog after enabling Session Replay.
