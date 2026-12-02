# Secure Connect and Communication Platform

A from-scratch Web Dev III Unit 4 lab project. It demonstrates signup/login, bcrypt password hashes, JWT authentication, role checks, per-user Notes CRUD, authenticated Socket.IO chat, MongoDB persistence, and Node.js `EventEmitter` events. Its browser interface follows the request-history, method/URL, authorization, JSON-body, and response workflow shown in the assignment screenshots.

## Requirements and allowed packages

- Node.js 18 or later and MongoDB 6 or later (local or hosted)
- Runtime packages: `express`, `jsonwebtoken`, `bcrypt`, `dotenv`, `socket.io`, and the MongoDB driver `mongodb`
- No auth boilerplate or starter kit; the API and auth middleware are implemented in this project.

## Setup and run

```sh
npm install
cp .env.example .env
```

Edit `.env` and set `JWT_SECRET` to a unique random value of at least 32 characters. Keep `.env` private; it is ignored by Git. `MONGODB_URI` and `MONGODB_DB` select the database.

For local MongoDB, start it in another terminal (from the project folder):

```sh
mkdir -p data/db
mongod --dbpath ./data/db
```

Then start the app:

```sh
npm start
```

Open [http://localhost:3000](http://localhost:3000) for the API Workspace. The server creates a unique email index and a notes lookup index on startup. Use `npm run dev` for Node's watch mode.

## Browser API Workspace

The left History list contains sample requests for Login, Sign up, Current user, Get notes, Create note, Update note, Delete note, and Admin users. Select a request, edit the URL or JSON body, then select **Send**. For Update/Delete, replace `PASTE_NOTE_ID` in the URL with the `_id` returned by Create note. Open **Authorization** to paste a bearer token; a successful login or signup automatically applies its JWT to subsequent requests. The formatted response includes status, elapsed time, and response size. Requests stay on the local app origin.

Select **Live Chat** in the top bar to use Socket.IO. The chat view uses the current API token automatically; alternatively, paste a token in its field and select **Connect**.

## API

All request and response bodies are JSON. Signup assigns the `user` role; clients cannot choose a role. Protected endpoints require `Authorization: Bearer <JWT>`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Health check |
| POST | `/api/auth/signup` | Public | Create an account |
| POST | `/api/auth/login` | Public | Verify password and issue JWT |
| GET | `/api/me` | Signed-in | Current user profile |
| GET | `/api/notes` | Signed-in | List only the caller's notes |
| POST | `/api/notes` | Signed-in | Create a note |
| PATCH | `/api/notes/:id` | Owner | Update a note |
| DELETE | `/api/notes/:id` | Owner | Delete a note |
| GET | `/api/admin/users` | Admin | List users without password hashes |

Passwords must be 8–72 characters. Notes have a required 1–120 character title and content up to 10,000 characters. A note belonging to another user is returned as 404, so its existence is not disclosed.

## Quick curl walkthrough

In another terminal, set a local API address and create two users. `jq` is only a convenience for these examples; it is not a project dependency.

```sh
BASE=http://localhost:3000
curl -s "$BASE/api/health"
curl -s -X POST "$BASE/api/auth/signup" -H 'Content-Type: application/json' \
  -d '{"email":"first-user@example.com","password":"correct-horse-7"}' > /tmp/first-user.json
curl -s -X POST "$BASE/api/auth/signup" -H 'Content-Type: application/json' \
  -d '{"email":"second-user@example.com","password":"another-pass-8"}' > /tmp/second-user.json
FIRST_TOKEN=$(jq -r .token /tmp/first-user.json)
SECOND_TOKEN=$(jq -r .token /tmp/second-user.json)
```

Show a successful login and a protected profile request:

```sh
curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"first-user@example.com","password":"correct-horse-7"}'
curl -s "$BASE/api/me" -H "Authorization: Bearer $FIRST_TOKEN"
curl -i "$BASE/api/me"   # 401: no token
```

Create, list, edit, and delete a private note. The returned note has an `_id`; paste it into `NOTE_ID`.

```sh
curl -s -X POST "$BASE/api/notes" -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $FIRST_TOKEN" -d '{"title":"Lab idea","content":"Notes are private to their owner."}'
NOTE_ID='<paste the returned _id here>'
curl -s "$BASE/api/notes" -H "Authorization: Bearer $FIRST_TOKEN"
curl -i "$BASE/api/notes/$NOTE_ID" -H "Authorization: Bearer $SECOND_TOKEN" # 404: note belongs to another user
curl -s -X PATCH "$BASE/api/notes/$NOTE_ID" -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $FIRST_TOKEN" -d '{"content":"Updated securely"}'
curl -i -X DELETE "$BASE/api/notes/$NOTE_ID" -H "Authorization: Bearer $FIRST_TOKEN" # 204
```

Show role-based access control by trying the admin route as the first user, then promote that account from a local terminal and log in again to get a fresh token containing the new role:

```sh
curl -i "$BASE/api/admin/users" -H "Authorization: Bearer $FIRST_TOKEN" # 403
npm run promote-admin -- first-user@example.com
curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"first-user@example.com","password":"correct-horse-7"}' > /tmp/admin.json
ADMIN_TOKEN=$(jq -r .token /tmp/admin.json)
curl -s "$BASE/api/admin/users" -H "Authorization: Bearer $ADMIN_TOKEN"
```

## Real-time chat demo

1. In the API Workspace, choose **Sign up** to create a user, then choose **Login** and select **Send**. Successful login keeps the returned JWT in memory for protected requests and chat.
2. Select **Live Chat**, then select **Connect**. Open the app in another browser tab, log in there, and connect.
3. Send a chat message; it appears in both tabs. Try connecting without a token to see the handshake rejected.

Socket.IO authenticates the handshake using `auth.token`. Messages are limited to 500 characters and broadcast to the `chat:global` room. Chat history is intentionally not persisted. The browser client is served by Socket.IO itself; there is no extra frontend dependency.

## EventEmitter demonstration

Watch the server terminal while signing up, creating/updating/deleting notes, and chatting. The app's built-in `EventEmitter` logs `user:registered`, `note:created`, `note:updated`, `note:deleted`, and `chat:message` events. These are separate from Socket.IO's client broadcasts.

## Checks and a 30–40 minute lab plan

`npm test` runs the project's runnable checks. For a live end-to-end check, start MongoDB and the server, then follow the curl walkthrough. Confirm the expected statuses: health 200, signup 201, missing token 401, note owner mismatch 404, ordinary-user admin access 403, and admin access 200. Repeat login with a wrong password and signup with a duplicate email to see 401 and 409.

Suggested in-class timing:

| Time | Demonstration |
| --- | --- |
| 0–5 min | Start MongoDB/server; show health and project dependencies |
| 5–12 min | Sign up, inspect stored user fields, explain bcrypt and JWT |
| 12–20 min | Show protected profile and missing/invalid token behavior |
| 20–27 min | CRUD notes with two users; demonstrate ownership isolation |
| 27–32 min | Promote a user and demonstrate 403 then admin 200 |
| 32–38 min | Connect two chat tabs; show event logs and authenticated messages |

## Implementation notes

- Password hashes are created with bcrypt cost factor 12 and are never returned from API responses.
- JWTs expire according to `JWT_EXPIRES_IN` (default `1h`); the role is read from the signed token. Log in again after changing a role.
- MongoDB indexes enforce unique email addresses and speed per-user note reads.
- Configure HTTPS and a strong secret for deployment. This lab uses a local HTTP server for the classroom demo.
