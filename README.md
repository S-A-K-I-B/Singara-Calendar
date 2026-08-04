# Singara Log 🥟

A shared calendar for your team's daily Singara rotation. Everyone can view who's up
(with their photo) and the status of each day (Pending / Done / Missed / Rescheduled,
color-coded right on the calendar). Only the admin (one shared password) can edit
the schedule. Marking a day "Missed" automatically pushes that person's duty — and
everyone after them — forward by a day.

The rotation is calculated automatically from whoever is currently on the team
(up to 10 people) — no need to manually assign each day.

## How it's built

- **`/frontend`** — React app (Vite). Static, builds with `npm run build`.
- **`/backend`** — Node/Express API with a small JSON-file data store (no
  database engine, no native dependencies to compile). Holds the team list,
  rotation settings, and day statuses. Required because the site is live and
  shared: everyone sees the same data, and only the admin password can change it.

The frontend talks to the backend over a small REST API. They can be hosted
separately (see deployment below).

---

## 1. Run it locally

You need [Node.js](https://nodejs.org) 18+ installed.

### Backend

```bash
cd backend
npm install
cp .env.example .env      # edit if you want a custom admin password / secret
npm start
```

The API runs at `http://localhost:4000`.

**First run:** since there's no admin account yet, the server creates one
automatically and prints a default password to the terminal, e.g.:

```
Default admin password: singara-admin
Please log in and change it immediately (Admin > Change Password).
```

Log in with that password once the frontend is running, then go to
**Admin → Change admin password** and set your own. (Or set
`INITIAL_ADMIN_PASSWORD` in `backend/.env` *before* the first run to skip the
default entirely.)

### Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env      # points the app at your backend URL
npm run dev
```

Open `http://localhost:5173`. You should see an empty roster — log in as admin
and add your team members (up to 10) to get started.

### Building for production locally

```bash
cd frontend
npm run build
```

This outputs a static site into `frontend/dist/`, which you can preview with
`npm run preview` or deploy anywhere that serves static files.

---

## 2. Using the app

- **Everyone (no login):** sees the current month's calendar, today's assigned
  person (with their photo), and each day's status — colored on the calendar
  itself (green = Done, red = Missed, purple = Rescheduled). Read-only.
- **Admin (password required):** click **Admin login**, enter the password, then:
  - Click any day to mark it **Done / Missed / Pending**, or **Reschedule** it —
    picking another date **swaps** the two days' assignees: whoever was due on
    the date you pick trades places with whoever was due on the original date.
    Each day always shows exactly one person; both days get flagged
    "Rescheduled." An **Undo swap** button reverts both days back to their
    normal rotation-computed person.
  - **Marking a day "Missed" cascades the schedule forward by one day**, starting
    the day after. Example: if Aug 3's person misses, their duty carries over to
    Aug 4, whoever was originally due on Aug 4 shifts to Aug 5, Aug 5's person
    shifts to Aug 6, and so on — indefinitely, until compensated by another shift.
    Un-marking "Missed" (switching it back to Pending or Done) undoes that
    cascade cleanly, so a misclick is easy to fix.
  - Open the **Admin** panel to add/remove/reorder team members (each can have
    a photo — click a member's avatar to upload/change it, JPEG/PNG/WEBP/GIF
    up to 3MB; members without a photo show colored initials instead), change
    the rotation's start date, toggle whether weekends are skipped, and change
    the admin password.
- If a member is removed, only **future, unmarked** days are recalculated —
  anything already marked Done/Missed/Rescheduled stays exactly as it was, so
  history is never rewritten.
- Team size is capped at 10 active members, per the original brief — this is
  enforced by the backend, not just the UI.
- Uploaded photos are saved to `backend/uploads/` and served at
  `<backend-url>/uploads/<filename>`. See the **deployment** section below for
  an important note about this folder surviving restarts on free hosting tiers.

---

## 3. Deploying it live

You need to host two things: the backend (API + data file) and the frontend
(static site). Here's a straightforward, low-cost path:

### Backend → Render (or Railway / Fly.io — similar steps)

1. Push this project to a GitHub repo (or upload directly if your host supports it).
2. On [Render](https://render.com), create a **New Web Service**, point it at the
   `backend/` folder of your repo.
3. Build command: `npm install`
   Start command: `npm start`
4. Add environment variables (Render dashboard → Environment):
   - `JWT_SECRET` — a long random string (used to sign admin login sessions)
   - `INITIAL_ADMIN_PASSWORD` — the admin password you want on first boot
   - `PORT` — Render sets this automatically, no need to set it yourself
5. Deploy. Note the live URL Render gives you, e.g. `https://singara-api.onrender.com`.

There's no database engine to provision — the backend has zero native
dependencies, so `npm install` on the host just works without any build tools.

**Note on data persistence:** the app stores its data in `backend/data.json`
(written on every change) and uploaded member photos in `backend/uploads/`.
Most free-tier hosting (including Render's free web services) uses an
*ephemeral* disk — both can be wiped on restart/redeploy. For a small internal
tool this is often fine to start with, but if you want the schedule history
and photos to survive restarts long-term:
- upgrade to a Render plan with a persistent disk and mount it over
  `backend/data.json`'s directory and `backend/uploads/` (set the `DATA_FILE`
  and `UPLOADS_DIR` env vars to point at the mounted paths), or
- ask me to swap these for a small managed database + object storage (e.g. a
  free Render/Railway Postgres instance plus something like Cloudinary or S3
  for photos) if you outgrow this — it's a contained change limited to
  `backend/src/store.js` and the upload endpoint in `backend/src/server.js`.

### Frontend → Vercel or Netlify

1. In the same repo, point Vercel/Netlify at the `frontend/` folder.
2. Build command: `npm run build`
   Output directory: `dist`
3. Add an environment variable:
   - `VITE_API_URL` = the backend URL from the step above, e.g.
     `https://singara-api.onrender.com`
4. Deploy. You'll get a live URL like `https://singara-log.vercel.app` — this is
   what you share with the team.

### After deploying

- Visit the live frontend URL, log in as admin with your `INITIAL_ADMIN_PASSWORD`,
  and immediately change it via **Admin → Change admin password**.
- Add your team members and confirm the rotation start date is correct.
- Bookmark the URL on the team's phones — no login needed for regular viewing.

---

## Project structure

```
singara-calendar/
├── backend/
│   ├── src/
│   │   ├── server.js      # Express app & all API routes
│   │   ├── store.js       # JSON-file data store, schema, seed admin
│   │   ├── rotation.js    # Rotation math (who's up on which date)
│   │   └── auth.js        # JWT auth middleware
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/
    │   ├── App.jsx
    │   ├── api.js                    # talks to the backend
    │   └── components/
    │       ├── CalendarGrid.jsx
    │       ├── DayModal.jsx
    │       ├── AdminLoginModal.jsx
    │       ├── AdminPanel.jsx
    │       ├── Avatar.jsx            # photo (or initials fallback) for a member
    │       └── SingaraStamp.jsx      # the status icon
    ├── .env.example
    └── package.json
```

## API reference (quick)

All endpoints are prefixed with the backend URL.

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/login` | — | `{ password }` → `{ token }` |
| POST | `/api/auth/change-password` | admin | `{ newPassword }` |
| GET | `/api/members` | — | list active members (`?all=1` for admin to include removed) |
| POST | `/api/members` | admin | `{ name, photo_url? }` add a member |
| PUT | `/api/members/:id` | admin | `{ name?, active?, photo_url? }` edit/remove |
| PUT | `/api/members/reorder` | admin | `{ orderedIds: [...] }` |
| POST | `/api/uploads` | admin | multipart form, field `photo` → `{ url }` — upload a member photo (JPEG/PNG/WEBP/GIF, max 3MB) |
| GET | `/api/settings` | — | `{ start_date, skip_weekends }` |
| PUT | `/api/settings` | admin | update rotation settings |
| GET | `/api/calendar?year=&month=` | — | full month of assignments/statuses |
| GET | `/api/calendar/:date` | — | one day's detail |
| PUT | `/api/calendar/:date/status` | admin | `{ status, note? }` |
| POST | `/api/calendar/:date/reschedule` | admin | `{ to_date, note? }` — swaps assignees of the two dates |
| POST | `/api/calendar/:date/undo-reschedule` | admin | reverts a swap on this date back to normal |

Admin routes need `Authorization: Bearer <token>` from the login response.
