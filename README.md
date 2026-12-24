# IT-C Crew

IT-C Crew is a responsive student-community application for an engineering college class. Students can share study materials, follow class updates, track assignments, discuss questions, browse classmates, share class photos, and prepare for placements. Administrators manage access and class content from a protected panel.

## Requirements

- Node.js 20.19 or newer
- npm 10 or newer

## Install and run

From the project root:

```powershell
npm install
Copy-Item client\.env.example client\.env
Copy-Item server\.env.example server\.env
$secret = node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
(Get-Content server\.env) -replace '^JWT_SECRET=.*$', "JWT_SECRET=$secret" | Set-Content server\.env
npm run dev
```

The Vite client is at `http://localhost:5173`; the Express API is at `http://localhost:5000`. Vite proxies `/api` requests to the backend. SQLite creates `server\data\itc-connect.sqlite` automatically on server startup.

To run a single service in its own terminal, use `npm run dev:client` or `npm run dev:server`. Production start scripts are `npm run start:client` and `npm run start:server`. Create a production client bundle with `npm run build`.

### Create an administrator and load demo data

1. Register a student account through the app.
2. Promote that account from the project root:

   ```powershell
   npm run promote-admin -w server -- student@college.edu
   ```

3. Sign out and sign back in to refresh the account role.
4. Optionally add example announcements, assignments, an event, a poll, a discussion, and a placement link:

   ```powershell
   npm run seed:demo -w server -- student@college.edu
   ```

Demo seeding requires an existing administrator account, creates no sample users or fake uploaded files, and is safe to run more than once.

## Configuration and security

Copy `server\.env.example` to `server\.env` and set a random `JWT_SECRET` of at least 32 characters. Other settings:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5000` | Express listening port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed browser origin |
| `DATABASE_PATH` | `data/itc-connect.sqlite` | SQLite database path, relative to `server/` unless absolute |
| `UPLOAD_DIR` | `storage/study-hub` | Private study-resource storage |
| `GALLERY_UPLOAD_DIR` | `storage/gallery` | Private class-photo storage |
| `REQUIRE_REGISTRATION_APPROVAL` | `false` | Require an admin to approve new student registrations |

When registration approval is enabled, new accounts remain pending and cannot sign in until approved. Existing accounts are not changed by toggling this option.

JWT sessions are stored in HttpOnly, SameSite=Lax cookies and tracked in SQLite for revocation. Passwords are bcrypt-hashed. Registration, login, and state-changing authentication requests have validation and rate limits. Uploaded files are stored outside the public web root, downloads and gallery photos require authentication, and image uploads are checked against file signatures. Admin APIs and the Admin Panel enforce the administrator role on the server and client.

### Google sign-in setup

Google sign-in uses Google Identity Services and server-side ID-token verification. To enable it:

1. In Google Cloud Console, create an OAuth 2.0 **Web application** client.
2. Add each app origin (for local development, `http://localhost:5173`) to its authorized JavaScript origins.
3. Set the same client ID in both `client/.env` as `VITE_GOOGLE_CLIENT_ID` and `server/.env` as `GOOGLE_CLIENT_ID`.
4. Restart the client and API.

No client secret is needed for this ID-token flow. Do not put a client secret in the frontend. Without these values, password sign-in remains available and the Google button explains that configuration is required. Existing accounts can sign in with Google using their verified account email; first-time Google users can enroll by confirming their name and entering their unique roll number. The normal registration-approval setting also applies to Google-created accounts.

Public registration creates student accounts only; promote an account using the command above. Email and roll-number uniqueness is enforced by SQLite. The frontend checks standard email syntax; no specific college email domain is enforced.

## Features

- **Authentication:** public home/feature preview, registration, password and Google sign-in, Google enrollment with roll-number validation, logout, protected routes, JWT session cookies, and student/admin roles. The dashboard and class content require sign-in.
- **Dashboard:** live class statistics, announcements, recent study resources, upcoming assignments/events, a recent activity feed, recent class photos, and a weekly contribution leaderboard (posts, replies, resources, and photos). “Resource of the week” is the newest resource shared in the last seven days.
- **Announcements:** view class updates; admins can publish, edit, pin, and remove notices.
- **Study Hub:** subject browsing, search and filters, PDF/DOCX/PPTX/image uploads, bookmarks, authenticated downloads, PDF/image previews, and a recently viewed list kept only in the current page session. DOCX/PPTX files offer a download fallback. Files are limited to 20 MB.
- **Assignments:** admin-created assignments, subject filtering, deadlines, and per-student completion tracking.
- **Events & polls:** admin-created events and polls, student event registration, poll voting, and results.
- **Discussions:** searchable posts, replies, and persistent per-student reactions, with admin removal and student reporting.
- **Class gallery:** authenticated photo uploads and viewing, report submission, and admin moderation. Supported types are JPEG, PNG, GIF, and WebP; maximum size is 20 MB.
- **Classmates:** searchable approved-student directory and editable student bio/skills profiles.
- **Placement Hub:** categorized preparation links; administrators can add, edit, and remove resources.
- **Admin Panel:** student directory and approval actions, registration-approval status, content management, and reported-post/photo review.
- **Responsive shell:** collapsible desktop navigation, mobile drawer, global navigation search, class updates menu, and profile/sign-out menu.
- **Community UI:** reusable toast notifications, skeleton loading states, responsive pastel subject and activity cards, and subtle page transitions. Birthday details are not collected; the birthday card is explicitly a prototype until an opt-in feature is designed.

## Technology stack

- **Client:** React, Vite, JavaScript, Tailwind CSS, React Router DOM, Axios, Lucide React, and Google Identity Services.
- **Server:** Node.js, Express, SQLite via `better-sqlite3`, JWT sessions, bcrypt password hashing, Google ID-token verification, and Multer uploads.
- **Validation:** Node.js integration tests and a Vite production build.

## Routes and API overview

The public introduction is at `/`. Sign in at `/login` or register at `/register`; after authentication, the dashboard is at `/dashboard` and class modules remain protected.

All API routes are under `/api`. Except for `GET /health` and the authentication endpoints, module APIs require an approved signed-in account.

| Area | Routes |
| --- | --- |
| Health | `GET /api/health` |
| Authentication | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Dashboard | `GET /api/dashboard` |
| Announcements | `GET /api/announcements`; admin `POST`, `PUT /:id`, `DELETE /:id` |
| Study Hub | `GET /api/study-hub/subjects`, `GET /api/study-hub/resources`, student `POST /api/study-hub/resources`, authenticated `GET /resources/:id/download`, bookmark `PUT`/`DELETE /resources/:id/bookmark`, admin `DELETE /resources/:id` |
| Assignments | `GET /api/assignments`, `GET /api/assignments/subjects`, admin `POST`/`PUT`/`DELETE /:id`, student `PUT /:id/completion` |
| Events and polls | `GET /api/events`, admin `POST`/`PUT`/`DELETE /api/events/:id`, student `PUT /:id/registration`, `GET /api/events/polls`, admin `POST`/`DELETE /api/events/polls/:id`, student `POST /api/events/polls/:id/votes` |
| Discussions | `GET`/`POST /api/discussions`, `POST /api/discussions/:id/replies`, signed-in `PUT /api/discussions/:id/reaction` (`{ "reacted": true|false }`), admin `DELETE /api/discussions/:id` |
| Gallery | `GET`/`POST /api/gallery`, authenticated `GET /api/gallery/:id/file`, admin `DELETE /api/gallery/:id` |
| Classmates | `GET /api/classmates`, `GET`/`PUT /api/classmates/profile` |
| Placement | `GET /api/placement`, admin `POST`/`PUT`/`DELETE /api/placement/:id` |
| Reports | signed-in `POST /api/reports`; admin `GET /api/admin/reports`, `PATCH /api/admin/reports/:id` |
| Administration | admin `GET /api/admin/summary`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/approval`, `GET /api/admin/content` |

The module routes validate user input and return JSON errors with appropriate HTTP status codes. Gallery and study uploads use multipart form data.

## Project structure

```text
client/
  src/
    auth/          Authentication context and route guards
    components/    Shared dashboard and UI components
    data/          Navigation configuration
    layouts/       Authenticated shell and auth layout
    pages/         Dashboard and module pages
    routes/        React Router configuration
    services/      Axios API client and endpoint functions
server/
  src/
    config/        Authentication and upload configuration
    controllers/   Module request handlers and validation
    database/      SQLite connection, schema, and migrations
    middleware/    Authentication, role checks, errors, and uploads
    routes/        Express REST routers
    scripts/       Admin promotion and demo seeding commands
  test/            Node integration tests
```

## Validation

Run the backend integration tests and frontend production build:

```powershell
npm test
npm run build
```
