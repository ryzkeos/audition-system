# audition-system

a school audition platform built around a clean linked list design.

## about

applicants sign up, apply to a talent category, and get scored live by an admin who doubles as the judge. stages inside a category and applicants inside a stage are real doubly linked lists stored with `prev_id` and `next_id`, all handled by one backend module, `linked_list`. the admin ui shows each stage as a visible chain of nodes.

this is a local school project. there is no deployment or hosting config.

status: phase 1 of the plan (setup, data model, linked list, auth). admin and user screens come in later phases.

## installation

needs node 22.13 or newer. the database uses the built in `node:sqlite`, so there is nothing native to compile.

```
cd backend
npm install
cp .env.example .env
```

edit `.env` and set `SEED_ADMIN_PASSWORD` to a real password. then:

```
npm run seed
npm run seed:demo
npm run dev
```

`seed` creates the first admin. `seed:demo` does the same and adds a demo event with two categories and three stages each. both are safe to run again.

in a second terminal:

```
cd frontend
npm install
npm run dev
```

open http://localhost:5173. vite proxies `/api` to the backend on port 4000.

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

### tests

```
cd backend
npm test
```

## credits

author: ryzkeos
published: 2026-11-22

## version history

- v0.1: project setup, data model, linked_list module, auth
