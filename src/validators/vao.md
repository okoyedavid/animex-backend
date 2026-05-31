Scope note: only the backend repo in this workspace was available. No frontend source, IaC, reverse-proxy
config, CI/CD, or cloud manifests were present, so frontend and infrastructure findings below are limited
to code-backed facts plus clearly marked deployment inferences.

### 1. Vulnerability Summary

- Critical: 1
- High: 3
- Medium: 4
- Low: 2  


Threat model considered:

- Anonymous internet user
- Authenticated user
- Attacker with a stolen browser token/cookie
- Malicious API consumer
- Insider or anyone with access to operational logs / the hardcoded mailbox  


Primary assets:

- User accounts
- Access and refresh tokens
- Verification OTPs
- Session records in MongoDB
- OAuth-linked identities
- Operational secrets in env vars  


### 2. Detailed Findings

Hardcoded OTP recipient causes universal verification-code disclosure and account compromise  
 Severity: Critical  
 Affected component: Email verification flow, src/services/email.service.js:47  
 Description: The verification email is always sent to okoyedav7@gmail.com instead of the intended to  
 address. Every registration OTP is disclosed to one mailbox, regardless of which user signed up.  
 Exploitation scenario:

1. Attacker registers an account with any target email.
2. The system generates an OTP and stores its hash.
3. The plaintext OTP is emailed to the hardcoded mailbox.
4. Anyone controlling that mailbox can submit /api/auth/verify-email for the victim email and complete  
   verification.
5. Legitimate users never receive their OTP, causing both takeover opportunity and denial of service.  
   Impact: Full compromise of email-verification trust, centralized leakage of all OTPs, account claiming, and user onboarding failure.  
   Recommended fix: Replace the hardcoded value with to; add tests for recipient handling; rotate any  
   exposed mailbox/API credentials; treat all previously issued OTPs as compromised.

Logout does not revoke server-side refresh sessions because the refresh cookie is scoped away from /logout
Severity: High  
 Affected component: Cookie/session management, src/utils/cookie.js:9, src/controllers/  
 auth.controller.js:97, src/routes/auth.routes.js:29  
 Description: The refresh token cookie is scoped to /api/auth/refresh, but logout is handled at /api/auth/
logout. Browsers will not send that cookie to /logout, so the backend usually cannot revoke the DB  
 session.  
 Exploitation scenario:

1. User logs in and gets a refresh cookie scoped to /api/auth/refresh.
2. User clicks logout.
3. Browser omits the refresh cookie on the /api/auth/logout request.
4. Backend returns success and clears client cookies, but the DB session is not revoked.
5. A copied or intercepted refresh token can still be used elsewhere until expiry.  
   Impact: Logout gives a false sense of session termination; stolen refresh tokens can outlive logout.  
   Recommended fix: Either scope the refresh cookie to /api/auth or /, or change logout to also occur on /
   api/auth/refresh-scoped paths; add an integration test that asserts the refresh cookie is actually  
   present on logout and that the session row is revoked.  


Refresh-token rotation is raceable and can mint multiple valid descendant sessions from one token  
 Severity: High  
 Affected component: Session rotation logic, src/services/session.service.js:82, src/services/  
 auth.service.js:81  
 Description: validateSession() and rotateUserSession() are separate operations with no transaction or  
 compare-and-set guard. Two concurrent refresh requests using the same token can both pass validation  
 before the old session is marked revoked.  
 Exploitation scenario:

1. Attacker steals a valid refresh token.
2. Attacker sends multiple /api/auth/refresh requests in parallel.
3. More than one request validates the same old session before revocation is persisted.
4. Multiple new session documents are created.
5. The last write wins on replacedBySessionId, leaving orphaned valid sessions outside the intended  
   revocation chain.  
   Impact: Breaks single-use refresh semantics, weakens replay detection, and helps attackers persist even
   after later revocation attempts.  
   Recommended fix: Make refresh rotation atomic with a transaction or findOneAndUpdate predicate on  
   revokedAt: null plus token hash; reject if the old session was already consumed.

Account state checks are not enforced on password login or protected requests  
 Severity: High  
 Affected component: Auth policy enforcement, src/services/auth.service.js:44, src/models/user.model.js:20,
src/middleware/auth.middleware.js:19  
 Description: Password login never checks emailVerifiedAt, and neither login nor protect checks status.  
 Unverified users and users marked inactive can still authenticate and continue using existing tokens.  
 Exploitation scenario:

1. Attacker registers but never verifies email.
2. Attacker logs in with email/password anyway.
3. If an admin later sets status: inactive, existing access tokens still work and new logins are still  
   allowed.  
   Impact: Bypasses business security controls that appear to exist in the data model.  
   Recommended fix: Enforce emailVerifiedAt and status === "active" during login, refresh, Google login  
   linking, and protected-route checks.  


Brute-force resistance is weak for login and OTP verification  
 Severity: Medium  
 Affected component: Authentication endpoints, src/app.js:23, src/routes/auth.routes.js:25, src/validators/ auth.validator.js:45  
 Description: There is only a coarse global rate limit of 100 requests per 15 minutes. There is no per-  
 account, per-OTP, or per-endpoint throttling, no temporary lockout, and no resend control shown.  
 Exploitation scenario:

1. Attacker enumerates or guesses target emails.
2. Attacker distributes attempts across IPs.
3. Attacker brute-forces passwords or repeatedly tries 6-digit OTPs for selected accounts.
   Impact: Increased online guessing risk, especially against weak user passwords or distributed attacks.
   Recommended fix: Add dedicated stricter rate limits to /login, /verify-email, /google, /refresh; track
   attempts per account and per IP; add resend cooldowns and optional step-up challenges.  


Access tokens remain valid after logout or refresh-token reuse detection until they naturally expire  
 Severity: Medium  
 Affected component: Access-token validation, src/middleware/auth.middleware.js:20, src/utils/jwt.js:3  
 Description: Protected routes verify only the JWT signature and user existence. They do not confirm that  
 the sessionId inside the access token is still active. Revoking the refresh session does not immediately  
 invalidate already-issued access tokens.  
 Exploitation scenario:

1. Attacker steals an access token.
2. User logs out or a refresh-token replay is detected.
3. Attacker continues using the access token until its expiry window closes.  
   Impact: Delayed revocation and continued post-logout access.  
   Recommended fix: On sensitive endpoints, check that the access token’s sessionId still maps to an  
   active session, or shorten access-token lifetime further and add session-bound revocation checks.  


User enumeration is possible through response differences  
 Severity: Medium  
 Affected component: Registration and verification flow, src/services/auth.service.js:15, src/controllers/
auth.controller.js:43  
 Description: Registration returns 409 Email already in use, while verify-email returns 404 User not found
for nonexistent addresses and 400 Invalid or expired verification code for existing addresses with a wrong
OTP.  
 Exploitation scenario:

1. Attacker submits candidate emails to /register and /verify-email.
2. Response code differences reveal whether the email exists and whether it has a pending verification  
   context.  
   Impact: Privacy leak, targeted phishing aid, and brute-force target selection.  
   Recommended fix: Normalize responses for account existence checks; always return a generic verification
   result.  


Dependency audit shows moderate vulnerable transitive chain under resend  
 Severity: Medium  
 Affected component: Third-party dependencies, package.json  
 Description: npm audit reported moderate issues in resend -> svix -> uuid, including GHSA-w5hq-g745-h8pq  
 affecting uuid <14.0.0.  
 Exploitation scenario: Impact depends on reachable code paths inside those libraries; no direct exploit  
 path was confirmed from this repo alone.
Impact: Supply-chain exposure and future exploitability if vulnerable code paths become reachable.  
 Recommended fix: Upgrade resend to a non-vulnerable version or replace it with a version that pulls a  
 fixed dependency tree; pin and regularly audit dependencies.

Debug behavior can leak sensitive internals in non-production environments  
 Severity: Low  
 Affected component: Error handling and OTP development fallback, src/middleware/error.middleware.js:6,  
 src/services/email.service.js:19  
 Description: Non-production responses include stack traces, and OTPs are logged to stdout when email is  
 not configured. If staging or preview environments are internet-exposed, these become practical leaks.  
 Exploitation scenario:

1. Attacker triggers validation or runtime errors in a staging instance.
2. Stack traces reveal internal paths and code layout.
3. Anyone with log access can read plaintext OTPs.
   Impact: Recon value and credential leakage in mismanaged environments.  
   Recommended fix: Never return stack traces over HTTP; gate OTP logging behind an explicit local-only  
   flag; segregate staging logs.  


Email HTML uses unescaped user-controlled name content  
 Severity: Low  
 Affected component: Email template rendering, src/services/email.service.js:38  
 Description: recipientName is interpolated directly into HTML email content without escaping. Many mail  
 clients sanitize aggressively, but this is still untrusted HTML injection into outbound mail.  
 Exploitation scenario:

1. Attacker registers with crafted HTML in name.
2. The email template embeds that value directly.
3. Depending on email client behavior, the rendered message may contain spoofed content or tracking links. Impact: Limited phishing/spoofing opportunity and poor templating hygiene.  
   Recommended fix: HTML-escape user-controlled fields before interpolation.  


### 3. Attack Chains

- Persistent session theft chain
  1. Attacker steals a refresh token once.
  2. User logs out, but logout does not revoke the DB session because the cookie is not sent to /logout.
  3. Attacker races refresh requests and creates multiple descendant sessions.
  4. Even if one chain is later detected, orphaned sessions may survive, and already-issued access  
     tokens keep working until expiry.
- Account-claiming chain
  1. Attacker registers using someone else’s email.
  2. OTP is delivered to the hardcoded mailbox, not the victim.
  3. Attacker or mailbox owner completes /verify-email.
  4. Because email verification is not enforced on password login anyway, the attacker can often proceed even before verification, making takeover and denial-of-service easier.
- Targeted credential attack chain
  1. Attacker enumerates valid emails through /register and /verify-email response differences.
  2. Distributed bots avoid the coarse global rate limit.
  3. Attacker brute-forces passwords or repeatedly probes OTPs against known accounts.  


### 4. Secure Design Recommendations

- Make session lifecycle authoritative on the backend. Access tokens should be session-bound, and logout/
  disable actions should revoke both refresh and access usability.
- Replace refresh rotation with an atomic consume-once operation. Do not separate “validate” from “rotate” without transactional guarantees.
- Enforce account state centrally. A user should not authenticate or access protected routes unless status === "active" and required verification gates are satisfied.
- Add explicit startup validation for JWT_SECRET, REFRESH_TOKEN_SECRET, CLIENT_URL, email config, and  
  OAuth config. Fail fast rather than defaulting to empty strings.
- Use dedicated route-level rate limits and anti-automation controls for /login, /verify-email, /refresh,
  and OAuth entry points.
- Normalize auth responses to reduce enumeration.
- For cookie auth, add a deliberate CSRF strategy instead of relying only on SameSite=Lax, especially if  
  future state-changing GET routes or cross-site flows are introduced.
- If you keep Google sign-in, prefer backend-driven OAuth code flow or official token verification  
  libraries over ad hoc tokeninfo dependence for production-hardening.
- Add integration tests for security invariants:
  - logout revokes the DB session
  - unverified users cannot log in
  - inactive users cannot refresh or access protected routes
  - concurrent refresh on the same token yields exactly one successor session
  - OTPs are sent to the requested recipient  


If you want, I can turn this into a remediation plan ranked by “fix first this week / next / later,” or  
 patch the highest-impact issues directly in the codebase.

› Find and fix a bug in @filename

gpt-5.4 default · ~\Desktop\portfolio projects\backend
