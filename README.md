# IT-C Crew

### One class. One community. Everything in one place.

IT-C Crew is a student-community platform built to bring an entire college class together in one place. It provides a common space for students to share study materials, follow class announcements, track assignments, discuss questions, explore classmates, share memories, and prepare for placements.

The idea came from a simple observation: important class information is often scattered across different WhatsApp groups, messages, and platforms. I wanted to build something that could bring all of it together and make everyday college life more organized.

## The Story Behind IT-C Crew

IT-C Crew started with an idea that I felt would be genuinely useful for my own class.

I wanted to create a platform where students could find everything related to their class without having to search through multiple groups and conversations.

With the help of **GitHub Copilot**, I turned that idea into a working application in approximately **2 hours**.

This was an opportunity to experiment with AI-assisted development, explore how quickly an idea could become a product, and build something with a practical purpose.

It started as a simple idea, but the goal was to create something that my classmates could actually use.

## Features

- **Authentication:** Student registration, login, Google sign-in, protected routes, and role-based access.
- **Dashboard:** Class statistics, announcements, recent resources, upcoming assignments, events, activity feed, and contribution leaderboard.
- **Announcements:** View class updates and important notices. Administrators can publish, edit, pin, and remove announcements.
- **Study Hub:** Browse subjects, search resources, upload and download study materials, bookmark resources, and preview supported files.
- **Assignments:** View assignments, filter by subject, track deadlines, and update completion status.
- **Events and Polls:** Explore class events, register for events, participate in polls, and view results.
- **Discussions:** Create posts, ask questions, reply to discussions, react to posts, and report inappropriate content.
- **Class Gallery:** Upload and explore class photos with reporting and administrator moderation.
- **Classmates:** Browse the student directory and explore classmates' profiles, skills, and interests.
- **Placement Hub:** Access categorized placement preparation resources and useful learning links.
- **Admin Panel:** Manage students, approve registrations, manage class content, and review reported posts and photos.
- **Responsive Interface:** Desktop navigation, mobile drawer, global search, profile menu, and responsive layouts.

## The Vision

The goal of IT-C Crew is to make class communication, collaboration, and resource sharing easier.

Instead of switching between different platforms to find notes, announcements, assignments, or updates, students can access everything through one application.

Less searching through chats. Less scattered information. More collaboration.

## Technology Stack

**Client**
- React
- Vite
- JavaScript
- Tailwind CSS
- React Router DOM
- Axios
- Lucide React
- Google Identity Services

**Server**
- Node.js
- Express.js
- SQLite with better-sqlite3
- JWT sessions
- bcrypt password hashing
- Google ID-token verification
- Multer file uploads

**Validation**
- Node.js integration tests
- Vite production build

## Requirements

- Node.js 20.19 or newer
- npm 10 or newer

## Installation and Setup

Clone the repository:

```bash
git clone https://github.com/SunkiSanjali/IT-C-Crew.git
cd IT-C-Crew
```

Install dependencies:

```powershell
npm install
```

Create the environment files:

```powershell
Copy-Item client\.env.example client\.env
Copy-Item server\.env.example server\.env
```

Generate a secure JWT secret:

```powershell
$secret = node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
(Get-Content server\.env) -replace '^JWT_SECRET=.*$', "JWT_SECRET=$secret" | Set-Content server\.env
```

Start the application:

```bash
npm run dev
```

The application will be available at:

- Client: http://localhost:5173
- Server: http://localhost:5000

Vite proxies `/api` requests to the backend. SQLite automatically creates the database at `server\data\itc-connect.sqlite` when the server starts.

To run individual services:

```bash
npm run dev:client
npm run dev:server
```

Production scripts:

```bash
npm run start:client
npm run start:server
```

Build the production client:

```bash
npm run build
```

## Creating an Administrator Account

1. Register a student account through the application.
2. From the project root, promote the account to administrator:

```powershell
npm run promote-admin -w server -- student@college.edu
```

3. Sign out and sign back in to refresh the account role.

To optionally load demonstration content:

```powershell
npm run seed:demo -w server -- student@college.edu
```

This creates example announcements, assignments, an event, a poll, a discussion, and a placement link.

Demo seeding requires an existing administrator account. It does not create sample users or fake uploaded files and can safely be run more than once.

## Configuration and Security

Copy `server\.env.example` to `server\.env` and configure a random `JWT_SECRET` containing at least 32 characters.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5000` | Express listening port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed browser origin |
| `DATABASE_PATH` | `data/itc-connect.sqlite` | SQLite database path |
| `UPLOAD_DIR` | `storage/study-hub` | Private study-resource storage |
| `GALLERY_UPLOAD_DIR` | `storage/gallery` | Private class-photo storage |
| `REQUIRE_REGISTRATION_APPROVAL` | `false` | Require administrator approval for new registrations |

When registration approval is enabled, new accounts remain pending until approved. Existing accounts are not affected by changing this setting.

Security features include:

- JWT sessions stored in HttpOnly, SameSite=Lax cookies.
- SQLite session tracking and session revocation.
- bcrypt password hashing.
- Input validation and authentication rate limits.
- Uploaded files stored outside the public web root.
- Authenticated access to downloads and gallery photos.
- File signature validation for image uploads.
- Server-side administrator role enforcement.

## Google Sign-In Setup

Google sign-in uses Google Identity Services and server-side ID-token verification.

To enable it:

1. Open Google Cloud Console.
2. Create an OAuth 2.0 Web application client.
3. Add your application origin to authorized JavaScript origins. For local development, use `http://localhost:5173`.
4. Add the same client ID to both environment files.

In `client/.env`:

```env
VITE_GOOGLE_CLIENT_ID=your_google_client_id
```

In `server/.env`:

```env
GOOGLE_CLIENT_ID=your_google_client_id
```

5. Restart the client and server.

No client secret is required for this ID-token flow. Do not place a client secret in the frontend.

Without Google configuration, password-based sign-in remains available.

Existing accounts can sign in using their verified Google account email. First-time Google users can enroll by confirming their name and entering their unique roll number.

The normal registration-approval setting also applies to Google-created accounts.

Public registration creates student accounts only. Administrator privileges must be assigned separately.

Email and roll-number uniqueness is enforced by SQLite. No specific college email domain is enforced.

## Routes and API Overview

The public introduction page is available at `/`.

- Sign in: `/login`
- Register: `/register`
- Dashboard: `/dashboard`

After authentication, class modules require an approved signed-in account.

All API routes are under `/api`. Except for `GET /health` and authentication endpoints, module APIs require an approved signed-in account.

| Area | Routes |
|---|---|
| Health | `GET /api/health` |
| Authentication | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Dashboard | `GET /api/dashboard` |
| Announcements | `GET /api/announcements`; admin `POST`, `PUT /:id`, `DELETE /:id` |
| Study Hub | `GET /api/study-hub/subjects`, `GET /api/study-hub/resources`, student `POST /api/study-hub/resources`, authenticated `GET /resources/:id/download`, bookmark `PUT`/`DELETE /resources/:id/bookmark`, admin `DELETE /resources/:id` |
| Assignments | `GET /api/assignments`, `GET /api/assignments/subjects`, admin `POST`/`PUT`/`DELETE /:id`, student `PUT /:id/completion` |
| Events and Polls | `GET /api/events`, admin `POST`/`PUT`/`DELETE /api/events/:id`, student `PUT /:id/registration`, `GET /api/events/polls`, admin `POST`/`DELETE /api/events/polls/:id`, student `POST /api/events/polls/:id/votes` |
| Discussions | `GET`/`POST /api/discussions`, `POST /api/discussions/:id/replies`, signed-in `PUT /api/discussions/:id/reaction`, admin `DELETE /api/discussions/:id` |
| Gallery | `GET`/`POST /api/gallery`, authenticated `GET /api/gallery/:id/file`, admin `DELETE /api/gallery/:id` |
| Classmates | `GET /api/classmates`, `GET`/`PUT /api/classmates/profile` |
| Placement | `GET /api/placement`, admin `POST`/`PUT`/`DELETE /api/placement/:id` |
| Reports | Signed-in `POST /api/reports`, admin `GET /api/admin/reports`, `PATCH /api/admin/reports/:id` |
| Administration | Admin `GET /api/admin/summary`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/approval`, `GET /api/admin/content` |

Module routes validate user input and return JSON errors with appropriate HTTP status codes. Gallery and study uploads use multipart form data.

## Project Structure

```text
IT-C-Crew/
│
├── client/
│   └── src/
│       ├── auth/          Authentication context and route guards
│       ├── components/    Shared dashboard and UI components
│       ├── data/          Navigation configuration
│       ├── layouts/       Authenticated shell and auth layout
│       ├── pages/         Dashboard and module pages
│       ├── routes/        React Router configuration
│       └── services/      Axios API client and endpoint functions
│
├── server/
│   ├── src/
│   │   ├── config/        Authentication and upload configuration
│   │   ├── controllers/   Module request handlers and validation
│   │   ├── database/      SQLite connection, schema, and migrations
│   │   ├── middleware/    Authentication, role checks, errors, and uploads
│   │   ├── routes/        Express REST routers
│   │   └── scripts/       Admin promotion and demo seeding commands
│   │
│   └── test/              Node integration tests
│
└── README.md
```

## Validation

Run the backend integration tests:

```bash
npm test
```

Create a frontend production build:

```bash
npm run build
```

## Development

IT-C Crew was developed with the assistance of GitHub Copilot.

The project began as an idea to solve a practical problem within a college class and became a working application through rapid, AI-assisted development.

**Built by Sunki Sanjali Reddy.**

GitHub: https://github.com/SunkiSanjali

Repository: https://github.com/SunkiSanjali/IT-C-Crew
