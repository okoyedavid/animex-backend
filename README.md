# Animex Backend

A security-focused REST API built with Node.js, Express, MongoDB, and Mongoose. It provides email/password authentication, email verification, OAuth login, refresh-token rotation, session management, security audit events, notifications, and user profile management.

## Features

- Email and password registration and login
- Six-digit OTP email verification
- Google and GitHub OAuth 2.0 login
- HttpOnly access and refresh token cookies
- Refresh-token rotation and reuse detection
- Per-device session tracking and revocation
- Password and email changes
- Security audit history and account notifications
- Avatar uploads through Cloudinary
- Zod request validation
- Rate limiting for authentication and sensitive actions
- Helmet, CORS, and MongoDB query sanitization

## Tech Stack

- **Runtime:** Node.js with ES modules
- **API:** Express 4
- **Database:** MongoDB and Mongoose
- **Authentication:** JSON Web Tokens and bcrypt
- **Validation:** Zod
- **Email:** Resend
- **Media:** Multer, Sharp, and Cloudinary
- **Security:** Helmet, express-rate-limit, and express-mongo-sanitize

## Requirements

- Node.js 18 or newer
- npm
- A local or hosted MongoDB instance
- Resend, Cloudinary, Google, and GitHub credentials for the corresponding optional integrations

## Getting Started

1. Clone the repository and enter the project directory.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Create your environment file:

   ```bash
   cp .env.example .env
   ```

   On PowerShell, use `Copy-Item .env.example .env`.

4. Set at least `MONGODB_URI`, `JWT_SECRET`, and `REFRESH_TOKEN_SECRET` in `.env`.
5. Start the development server:

   ```bash
   npm run dev
   ```

The API runs at `http://localhost:5000` by default. Check it with `GET /api/health`.

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | HTTP port. Defaults to `5000`. |
| `NODE_ENV` | No | Runtime environment, usually `development` or `production`. |
| `CLIENT_URL` | No | Allowed CORS origin and OAuth redirect destination. |
| `MONGODB_URI` | Yes | MongoDB connection string. |
| `JWT_SECRET` | Yes | Secret used to sign access tokens. |
| `JWT_EXPIRES_IN` | No | Access-token lifetime. Defaults to `15m`. |
| `REFRESH_TOKEN_SECRET` | Yes | Separate secret used to sign refresh tokens. |
| `REFRESH_TOKEN_EXPIRES_IN` | No | Refresh-token lifetime. Defaults to `7d`. |
| `BCRYPT_SALT_ROUNDS` | No | Password hashing cost. Defaults to `12`. |
| `RESEND_API_KEY` | No | Resend API key for OTP delivery. OTPs are logged in development when email is not configured. |
| `EMAIL_FROM` | No | Sender identity used by Resend. |
| `APP_NAME` | No | Application name used in emails. |
| `APP_RELEASE` | No | Release identifier returned by application metadata. |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret. |
| `GOOGLE_CALLBACK_URL` | No | Google callback URL, such as `http://localhost:5000/api/auth/google/callback`. |
| `GITHUB_CLIENT_ID` | No | GitHub OAuth client ID. |
| `GITHUB_CLIENT_SECRET` | No | GitHub OAuth client secret. |
| `GITHUB_CALLBACK_URL` | No | GitHub callback URL, such as `http://localhost:5000/api/auth/github/callback`. |
| `CLOUDINARY_CLOUD_NAME` | No | Cloudinary cloud name for avatar uploads. |
| `CLOUDINARY_API_KEY` | No | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | No | Cloudinary API secret. |

Do not commit `.env` or production credentials.

## API Routes

All routes are prefixed with `/api` unless noted otherwise. Protected routes accept an access token from the HttpOnly `accessToken` cookie or an `Authorization: Bearer <token>` header.

### General

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Confirm that the API is running. |
| `GET` | `/api/health` | Return service status, uptime, and timestamp. |

### Authentication

| Method | Endpoint | Protected | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | No | Register a user and send an email verification OTP. |
| `POST` | `/api/auth/verify-email` | No | Verify an account with an email address and OTP. |
| `POST` | `/api/auth/resend-email` | No | Send a replacement verification OTP. |
| `POST` | `/api/auth/login` | No | Log in and set access and refresh cookies. |
| `POST` | `/api/auth/refresh` | Refresh cookie | Rotate the refresh session and issue new cookies. |
| `POST` | `/api/auth/logout` | No | Revoke the refresh session and clear auth cookies. |
| `GET` | `/api/auth/google` | No | Start Google OAuth login. |
| `GET` | `/api/auth/google/callback` | No | Handle the Google OAuth callback. |
| `GET` | `/api/auth/github` | No | Start GitHub OAuth login. |
| `GET` | `/api/auth/github/callback` | No | Handle the GitHub OAuth callback. |

### Account And Profile

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Return the authenticated user. |
| `PATCH` | `/api/auth/me` | Update `name`, `bio`, `username`, or an `avatar` image. |
| `POST` | `/api/auth/reset-password` | Change the current password and rotate the active session. |
| `POST` | `/api/auth/change-email` | Send an OTP to a new email address. |
| `PATCH` | `/api/auth/change-email` | Confirm the email change with the OTP. |
| `GET` | `/api/auth/me/providers` | List connected password, Google, and GitHub providers. |
| `DELETE` | `/api/auth/disconnect-provider/:provider` | Disconnect `password`, `google`, or `github` when allowed. |

Avatar updates use `multipart/form-data`, accept JPEG, PNG, or WebP files, and have a 5 MB limit.

### Sessions And Security

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/auth/me/sessions` | List the user's active device sessions. |
| `DELETE` | `/api/auth/me/sessions` | Revoke every session except the current one. |
| `DELETE` | `/api/auth/me/sessions/:userSessionId` | Revoke a specific session. |
| `GET` | `/api/auth/me/audit-events` | List security audit events. Supports cursor pagination. |
| `GET` | `/api/auth/me/notifications` | List security notifications. |
| `PATCH` | `/api/auth/me/notifications/read-all` | Mark all notifications as read. |
| `PATCH` | `/api/auth/me/notifications/:notificationId/read` | Mark one notification as read. |

## Authentication Model

Successful login creates an access token and a refresh token. Both are stored in HttpOnly cookies for browser clients. The access token authorizes protected requests, while the refresh token is used only by the refresh and logout flows.

Refresh tokens are hashed before storage. Each refresh creates a new auth-session record and revokes the previous one. Reuse of an already rotated token is treated as a possible replay attack and revokes its replacement chain. Access is also checked against the user's active device session, so revoking a device session invalidates its access tokens.

Browser clients must send credentials with cross-origin requests:

```js
fetch("http://localhost:5000/api/auth/me", {
  credentials: "include",
});
```

## Project Structure

```text
src/
|-- config/        # Environment and database configuration
|-- controllers/   # HTTP request and response handling
|-- middleware/    # Authentication, validation, errors, and rate limits
|-- models/        # Mongoose schemas
|-- repositories/  # Database access
|-- routes/        # Express route definitions
|-- services/      # Authentication and security business logic
|-- utils/         # JWT, cookies, hashing, uploads, and request metadata
|-- validators/    # Zod request schemas
|-- app.js         # Express application setup
`-- server.js      # Database connection and HTTP server startup
```

The codebase follows a controller-service-repository structure: controllers handle HTTP concerns, services contain business rules, and repositories isolate database operations.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the server with Nodemon. |
| `npm start` | Start the server with Node.js. |
| `npm run lint` | Run ESLint against `src`. |

## Production Notes

- Use long, independent values for the access-token and refresh-token secrets.
- Set `NODE_ENV=production` so authentication cookies use `Secure` and `SameSite=None`.
- Update the production cookie domain in `src/utils/cookie.js` if the API is not hosted under `animex.okoyedavid.com`.
- Configure `CLIENT_URL` as the exact trusted frontend origin.
- Use HTTPS for both the frontend and API.
- Keep the configured JWT lifetimes aligned with the cookie lifetimes in `src/utils/cookie.js`.

## License

This project is licensed under the ISC License.
