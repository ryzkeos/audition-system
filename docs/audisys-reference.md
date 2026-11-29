# Audisys Talent

a school audition platform built around a clean linked list design.

## about

applicants sign up, apply to a talent category, and get scored live by an admin who doubles as the judge. stages inside a category and applicants inside a stage are real doubly linked lists stored with `prev_id` and `next_id`, all handled by one backend module, `linked_list`. the admin ui shows each stage as a visible chain of nodes.

this is a local school project. there is no deployment or hosting config.

status: phases 1 and 2 of the plan are done (setup, data model, linked list, auth, and the full backend domain). the admin and user screens come in phases 3 and 4.

## installation

needs node 22.13 or newer. the database uses the built in `node:sqlite`, so there is nothing native to compile.

```
cd backend
npm install
cp .env.example .env
```

the admin defaults are `admin@local.com`, `admin777` and `John Ruenz`, set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `SEED_ADMIN_NAME` in `.env` to change them. then:

```
npm run seed
npm run dev
```

`seed` creates the first admin and is safe to run again. `seed:info` also loads mockup information (three events, 18 applicants in every state, generated pictures and talent entries) for presentations, and the applicant accounts use the password `mockup777`. `seed:reset` wipes every table and every uploaded file, admin included, so run `seed` after it. no records are hardcoded in the app itself, everything comes from these scripts.

in a second terminal:

```
cd frontend
npm install
npm run dev
```

open http://localhost:6003. the frontend runs on port 6003 and the backend on port 4003, both hosted on 0.0.0.0 so other devices on the network can reach them at `http://<your ip>:6003`. vite proxies `/api` to the backend on 127.0.0.1, using the `PORT` from `backend/.env` when it exists, and answers with a clear error if the backend is not running. the backend answers cors preflights and sends credentials headers for the origins in `FRONTEND_ORIGIN` (comma separated), any origin matching the host it was sent to, and, while `ALLOW_LAN_ORIGINS` is not `false`, private network origins (localhost, 10.x, 172.16-31.x, 192.168.x, `*.local`), so a frontend on another device can read the backend directly. set `ALLOW_LAN_ORIGINS=false` in production. the browser tab shows the logo from `frontend/public/favicon.svg`.

## usage

- sign up creates a `user`. the seeded account is the first `admin`.
- admins promote other users with `POST /api/admin/users/:id/promote`.
- `GET /api/admin/link-check` runs `verify_links` and returns the report for the admin link check page.
- roles are checked on the backend only. the frontend never decides access.
- password reset is an insecure draft. it is off by default. set `PASSWORD_RESET_ENABLED=true` to try it. the token is returned in the response because there is no email, so never use it for real accounts.

### linked_list module

`backend/src/linked_list.ts` is the only code that reads or writes `prev_id` and `next_id`. list kinds are `stage` (scoped by category) and `applicant` (scoped by stage). every function runs in a transaction and returns the updated list as an array with a `position` number on each row.

| function | what it does |
| --- | --- |
| `insert_tail` | links an existing, unlinked row at the end of its list |
| `insert_at` | links an unlinked row at a 1 based position |
| `unlink` | removes a node from its chain and soft deletes the row |
| `move_within_list` | relinks a node to a new position in the same list |
| `move_to_list` | relinks a node to another list (tail by default) and updates `category_id` |
| `to_array` | returns the list in chain order, fails with `list_corrupt` if the chain is broken |
| `verify_links` | reports broken, duplicate, dangling or looping chains |

create a row and call `insert_tail` inside one `transaction()` so a half linked row never exists.

### api overview

all routes need a login except signup, login, `/api/health` and `/api/config`. admin routes live under `/api/admin` and need the admin role. lists take `page` and `page_size` (max 100). errors always look like `{ "error": { "code", "message", "details"? } }`.

| area | routes |
| --- | --- |
| auth | `POST /api/auth/signup`, `login`, `logout`, `GET /api/auth/me` |
| events | `GET/POST /api/admin/events`, `PATCH /events/:id`, `POST /events/:id/open`, `/close` |
| categories | `GET /api/admin/categories`, `POST /events/:id/categories`, `PATCH /categories/:id`, `GET /categories/:id/board` |
| stages | `POST /categories/:id/stages`, `PATCH`, `DELETE /stages/:id`, `POST /stages/:id/reorder`, `GET /stages/:id/applicants` |
| applicants | `GET /applicants` (search, filter, sort), `GET /applicants/:id`, then `approve`, `reject`, `callback`, `score`, `flag`, `slot`, `advance`, `move`, `reorder`, and `POST /applicants/bulk` |
| notes and messages | `/applicants/:id/notes` (admin only), `/applicants/:id/messages` |
| reports | `GET /overview`, `GET /export/applicants.csv`, `GET /export/overview.csv`, `GET /audit`, `GET /link-check` |
| user | `GET /api/events/open`, `GET/POST /api/applications`, `POST /applications/:id/withdraw`, `/applications/:id/messages` |
| notifications | `GET /api/notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` |
| profile picture | `PUT /api/profile/avatar` (an uploaded jpeg, png or webp, or null to remove) |
| media | `POST /api/uploads` (raw body: jpeg, png, webp, mp4, webm, size limited), `GET /api/media/:name` |

queue flow: the play button on a stage opens its queue, one applicant at a time with their talent entry (photo or video) and details. steps are approve, schedule the physical audition, score on or after the audition date, then advance to the next stage. scoring needs an approved applicant with a scheduled slot that has been reached, and advance needs a score at or above the stage `pass_score`. an advanced applicant starts the next stage as pending with no score or slot.

### home

- `/` shows a full screen landing page on a pure black surface with a faint halo near the lamp. the rough wall texture only shows where the light reaches. the page starts dark, then a narrow beam comes up pointing straight down, then slowly spreads its cone to light the title and the Get Started button, after which a slow glint sweeps across the title in a loop. the title is in title case and the word Talent cycles through 10 fonts every 0.1 seconds without changing the height of the title: 5 cursives from the @fontsource packages (installed by `npm install` in `frontend`) alternating with 5 fixed width fonts bundled in `frontend/public/fonts`. the subtitle is all capitals. signed in users are sent straight to their dashboard. the button opens the dashboard. reduced motion skips the animation.

### admin ui

- sign in as the seeded admin and you land on `/admin/board`.
- the header has the logo on the left and the bell, theme toggle and a profile menu (circle, name, chevron) on the right. the menu holds Home, Profile and Log Out. guests see Log In and Sign Up.
- the navigation tabs sit below the header and span the full width, scrolling sideways on narrow screens. admins see Stage Board, Applicants, Overview, Events, Audit Log, Link Check and Users. applicants see Dashboard, My Applications and Profile. guests get no tabs.
- native browser controls (date picker, number spinners, select arrows, search clear, password reveal, checkbox) are hidden in every browser and replaced by custom ones. search bars are full width with a search button on the right. pages with filters put a Filter button on the right of the search row, which opens the filter panel. table columns holding status, buttons, numbers, scores, dates and short values are centered, text columns stay left.
- stage board: pick an audition event, then a category of that event. every stage column has the same height and its cards scroll inside it. each category shows its stage chain with position and prev/next ids, then one column per stage. click a card for its action menu. drag a card, or focus it and press alt plus arrow up or down, to reorder. a stage can be moved earlier or later with its arrow buttons.
- other pages: applicants table with search, filters, sorting and csv export, overview with quota progress and call back, events, audit log, link check, users, and a notifications bell.

### applicant ui

- sign up or log in and you land on `/applications`.
- applicants and overview pages filter by audition event, and the move dialog lists categories with their event. tables never wrap, long cells end in an ellipsis with the full value on hover.
- signup (`/signup`) saves full name, email, optional phone, birthdate (age is worked out from it), gender and a re-entered password. password fields have a help button and an eye button. `POST /api/auth/signup` needs all of these, `GET /api/auth/me` also returns the full name.
- events have an optional description (up to 600 characters). the dashboard shows it under the dates in a three line box that scrolls, and every event card has the same height with its category tags stretched to the full width.
- profile (`/profile`, any signed in user): edit email, full name, phone, birthdate and gender, and change their password with the current one. `GET/PUT /api/profile`, `PUT /api/profile/password`.
- apply (`/apply?event=ID`, opened from Apply Now on that event): pick a category of that event, enter name, talent and why you would like to join (required, up to 500 characters), and optionally attach a talent entry, one photo or video the judges see in the queue (jpeg, png, webp, mp4, webm, up to the upload limit). the form is only usable while an event is open, and you can hold one active application per category.
- profile: details, a profile picture (jpeg, png or webp) shown in place of the initial circle everywhere, and password change.
- my applications: status, stage, score, audition slot and rejection reason, a message thread with the judges, and withdraw. a withdrawn application frees the category for a new one.
- the notifications bell shows status changes and messages.

### tests

```
cd backend
npm test
```

## credits

author: ryzkeos
published: 2026-11-22

## version history

- v0.1: project setup, data model, linked_list module, auth, backend domain (events, stages, applicants, scoring, notes, messages, notifications, overview, csv, audit, uploads), admin ui, applicant ui

### dashboard

- `/dashboard` lists every active audition event with a status (Open, Upcoming or Ended), its dates and talent categories. only open events can be applied to. guests and signed in users can both open it, guests see Log In to Apply, applicants see Apply Now, admins just browse. signed in applicants land here after login. `GET /api/events/open` is public.

### wall background

- every page sits on the same rough wall texture as the landing page, faint and strongest at the top. it adapts to the dark and light themes.
