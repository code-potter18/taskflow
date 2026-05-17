# ⚡ TaskFlow — Team Task Manager

A full-stack team task management app with role-based access control, built with Node.js + Express + LowDB.

## 🚀 Live Demo
Deploy to Railway and share the link.

---

## ✨ Features

- **Authentication** — Signup/Login with JWT tokens (7-day expiry)
- **Projects** — Create projects with custom colors, descriptions
- **Team Management** — Invite members by email, assign Admin/Member roles
- **Tasks** — Create, assign, update, delete tasks with full CRUD
- **Task Board** — Kanban-style board view (To Do / In Progress / Review / Done)
- **Task List** — Table view with sortable columns
- **Priorities** — Low / Medium / High / Urgent
- **Due Dates** — With overdue detection and relative date display
- **Comments** — Per-task comment threads
- **Dashboard** — Stats, project progress, recent activity, overdue alerts
- **RBAC** — Admins can manage members and all tasks; Members can manage their own
- **Rate Limiting** — 200 req/15min globally, 20 for auth endpoints
- **Input Validation** — All inputs validated with express-validator

---

## 🏗️ Architecture

```
taskflow/
├── src/
│   ├── server.js          # Express app, routes, middleware setup
│   ├── db.js              # LowDB JSON database
│   ├── middleware/
│   │   └── auth.js        # JWT auth + RBAC middleware
│   └── routes/
│       ├── auth.js        # POST /signup, /login, GET /me
│       ├── projects.js    # Full project + member CRUD
│       ├── tasks.js       # Full task + comment CRUD
│       └── dashboard.js   # Aggregated stats
├── public/
│   └── index.html         # Full SPA frontend (Vanilla JS)
├── data/                  # Auto-created — stores db.json
├── railway.toml
├── Procfile
└── package.json
```

**Stack:**
- **Runtime**: Node.js 18+
- **Framework**: Express 4
- **Database**: LowDB (JSON file — persisted via Railway volume or ephemeral)
- **Auth**: JWT (jsonwebtoken) + bcryptjs
- **Validation**: express-validator
- **Security**: helmet, cors, express-rate-limit
- **Frontend**: Vanilla JS SPA (no build step)

---

## 🗄️ Data Models

### Users
```json
{ "id", "name", "email", "password" (hashed), "avatar", "created_at" }
```

### Projects
```json
{ "id", "name", "description", "color", "created_by", "created_at", "updated_at" }
```

### Project Members
```json
{ "id", "project_id", "user_id", "role" ("admin"|"member"), "joined_at" }
```

### Tasks
```json
{ "id", "project_id", "title", "description", "status", "priority", "due_date", "assigned_to", "created_by", "created_at", "updated_at" }
```

### Task Comments
```json
{ "id", "task_id", "user_id", "content", "created_at" }
```

---

## 🔌 REST API

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/signup` | Register new user |
| POST | `/api/auth/login` | Login, get JWT |
| GET | `/api/auth/me` | Get current user |
| PUT | `/api/auth/profile` | Update profile |

### Projects
| Method | Endpoint | Description | Role Required |
|--------|----------|-------------|---------------|
| GET | `/api/projects` | List my projects | Authenticated |
| POST | `/api/projects` | Create project | Authenticated |
| GET | `/api/projects/:id` | Project details + members | Member |
| PUT | `/api/projects/:id` | Update project | Admin |
| DELETE | `/api/projects/:id` | Delete project + tasks | Admin |
| POST | `/api/projects/:id/members` | Invite member | Admin |
| PUT | `/api/projects/:id/members/:uid` | Change member role | Admin |
| DELETE | `/api/projects/:id/members/:uid` | Remove member | Admin |

### Tasks
| Method | Endpoint | Description | Role Required |
|--------|----------|-------------|---------------|
| GET | `/api/projects/:id/tasks` | List tasks (filterable) | Member |
| POST | `/api/projects/:id/tasks` | Create task | Member |
| GET | `/api/projects/:id/tasks/:tid` | Task details | Member |
| PUT | `/api/projects/:id/tasks/:tid` | Update task | Admin/Creator/Assignee |
| DELETE | `/api/projects/:id/tasks/:tid` | Delete task | Admin/Creator |
| GET | `/api/projects/:id/tasks/:tid/comments` | List comments | Member |
| POST | `/api/projects/:id/tasks/:tid/comments` | Add comment | Member |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard` | Aggregated stats for user |

---

## 🚂 Deploy to Railway

### Option 1: GitHub (Recommended)

1. Push this project to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit — TaskFlow"
   git remote add origin https://github.com/YOUR_USERNAME/taskflow.git
   git push -u origin main
   ```

2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub

3. Select your repository

4. Add environment variables in Railway dashboard → Variables:
   ```
   JWT_SECRET=your-random-64-char-secret-here
   NODE_ENV=production
   ```

5. Railway auto-detects Node.js and deploys. Your app will be live at `https://yourapp.up.railway.app`

### Option 2: Railway CLI

```bash
npm install -g @railway/cli
railway login
railway init
railway up
```

### ⚠️ Persistent Storage Note

LowDB stores data in `data/db.json`. Railway containers are ephemeral — data resets on redeploy.

**For production persistence**, add a Railway Volume:
1. Railway dashboard → Your service → Volumes
2. Add volume mounted at `/app/data`
3. This persists `db.json` across deploys/restarts

Or migrate to Railway's managed PostgreSQL (upgrade the db layer to use `pg`).

---

## 💻 Local Development

```bash
# Clone and install
npm install

# Create .env
cp .env.example .env
# Edit .env and set JWT_SECRET

# Start
npm start
# → http://localhost:3000
```

---

## 🔐 Security

- Passwords hashed with bcryptjs (salt rounds: 12)
- JWT tokens expire in 7 days
- Rate limiting on all API routes (auth routes: 20/15min)
- Helmet.js for HTTP security headers
- Input validation and sanitization on all endpoints
- RBAC enforced at middleware level (not just frontend)
- SQL injection not applicable (JSON DB), XSS mitigated by no server-side HTML rendering

---

## 🎨 Frontend

Single-file SPA (`public/index.html`) with:
- No framework, no build step, no external JS dependencies
- Google Fonts (Syne + DM Sans) loaded via CDN
- Dark theme with CSS custom properties
- Responsive design (mobile-friendly)
- Keyboard navigation (Enter to submit forms)
- Toast notifications
- Animated modals
- Board & List task views
- Real-time comment updates within session