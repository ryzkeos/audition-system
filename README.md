# Audisys Talent

A school audition platform built around a clean linked list design.

## About

This is a school audition platform. Applicants sign up, apply to a talent category, and get scored live by an admin who doubles as the judge. The whole ordering is built on real doubly linked lists: stages inside a category and applicants inside a stage are stored with prev_id and next_id, and one backend module, linked_list, handles every insert, move and unlink. The admin board shows each stage as a chain of nodes.

The landing page is a black wall with a lamp beam that comes up and reveals the title, while the word Talent cycles through ten fonts and a glint sweeps across it. From there the app splits in two. The admin side has the stage board, the applicants table with search, filters, sorting and CSV export, the overview with quota progress, the events, the audit log, the link check and the users. The applicant side has the dashboard with the open events, the application form with a reason and a media dropzone, the list of applications with scores, slots and messages, and the profile.

Roles are checked on the backend only, the frontend never decides access. Each stage has a play button that opens its queue: the judge sees one applicant at a time with their talent entry, approves, schedules the physical audition, scores on or after that date, and moves the applicant to the next stage once the score meets the stage pass score. every one of those actions is written to the audit log. The database is SQLite through the built in node:sqlite module, the backend runs on port 4003 and the frontend on 6003, and both answer requests from other devices on the local network.

This is a local school project, there is no deployment or hosting config. The detailed reference for the linked list module, the api routes, the scoring rules and the screens lives in docs/audisys-reference.md.

## Credits

- Author: ryzkeos
- Published: November 22, 2026
- Built with: Node.js, TypeScript, React, Vite, SQLite

## Version history

### v0.1 (2026-11-22) Project Setup And Backend Domain

- Set up the project, the data model and the linked list module.
- Added auth with roles, the backend domain for events, stages, applicants, scoring, notes, messages, notifications, the overview, the CSV exports, the audit log and the uploads.
- Added the admin ui and the applicant ui.

### v0.2 (2026-11-26) Landing, Dashboards And Applications

- Added the landing page with the lamp beam, the wall texture and the font cycle, and the logo, the profile menu and the tabs bar under the header.
- Added the dashboard with the active events and their descriptions, and the apply form with the reason and the media dropzone.
- Added the search bars with the filter panel, the centered table columns and the profile page.
- Added the full signup form and the cors for local network origins.

### v0.3 (2026-11-27) Queue And Profile Pictures

- Added the stage queue view with the talent entry, applicant details, approve, schedule, score and advance steps.
- Scoring now needs an approved applicant whose audition date has come, and advancing needs a score at or above the pass score.
- Added profile pictures that replace the initial circles, and renamed the apply media to talent entry.
- Hid the native browser controls in every browser and added a custom calendar and date time field.
- Remastered the applicant detail view and fixed the status tags.

### v0.4 (2026-11-29) Seed Scripts

- Added `npm run seed` for the admin, `npm run seed:info` for mockup information and `npm run seed:reset` to wipe everything.
- Moved all sample records out of the app code, they now only come from the seed scripts.

### v0.5 (2026-12-07) Stage Board Redesign

- Redesigned the stage board: stages now sit in a connected chain, each with a slot meter, pending, approved and rejected counts, and a labeled start queue button.
- Added a totals row above the board, status rails on applicant cards, scroll snapping and a more compact layout on phones.

### v0.6 (2026-12-07) Gold And Velvet Theme

- Switched the app accent from blue to the brass gold of the home page, with a deeper gold in light mode and warmer neutral surfaces.
- Added a velvet red brand edge under the header, and moved the warning color to orange so it stays apart from the gold accent.
