import { Router } from 'express';
import { write_audit } from '../audit';
import type { Db } from '../db';
import * as ap from '../services/applicants';
import { list_audit, parse_audit_query } from '../services/audit_view';
import { add_note, list_messages, list_notes, send_message } from '../services/collab';
import { applicants_csv, overview_csv } from '../services/csv';
import { overview } from '../services/overview';
import { clean_text, parse_paging, valid_bool, valid_id, valid_int, valid_slot } from '../validate';
import { body_of, wrap } from './wrap';

export function applicant_admin_routes(db: Db): Router {
  const router = Router();

  router.get(
    '/applicants',
    wrap((req, res) => {
      const query = req.query as Record<string, unknown>;
      const filters = ap.parse_list_query(query);
      res.json(ap.list_applicants(db, filters, parse_paging(query)));
    }),
  );

  router.post(
    '/applicants/bulk',
    wrap((req, res) => {
      const input = ap.parse_bulk_input(body_of(req));
      res.json(ap.bulk_action(db, req.user!.id, input));
    }),
  );

  router.get(
    '/applicants/:id',
    wrap((req, res) => {
      const id = valid_id(req.params.id);
      const applicant = ap.admin_applicant(db, id);
      const user = req.user!;
      res.json({
        applicant,
        notes: list_notes(db, id),
        messages: list_messages(db, user, id),
        history: list_audit(db, { applicant_id: id }, { page: 1, page_size: 100, offset: 0 }).items,
      });
    }),
  );

  router.post(
    '/applicants/:id/approve',
    wrap((req, res) => {
      res.json({ applicant: ap.approve(db, req.user!.id, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/applicants/:id/reject',
    wrap((req, res) => {
      const reason = clean_text(body_of(req).reason, 'reason', { max: 500 });
      res.json({ applicant: ap.reject(db, req.user!.id, valid_id(req.params.id), reason) });
    }),
  );

  router.post(
    '/applicants/:id/callback',
    wrap((req, res) => {
      res.json({ applicant: ap.call_back(db, req.user!.id, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/applicants/:id/score',
    wrap((req, res) => {
      const score = valid_int(body_of(req).score, 'score', 0, 100);
      res.json(ap.set_score(db, req.user!.id, valid_id(req.params.id), score));
    }),
  );

  router.post(
    '/applicants/:id/advance',
    wrap((req, res) => {
      res.json({ applicant: ap.advance(db, req.user!.id, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/applicants/:id/flag',
    wrap((req, res) => {
      const flagged = valid_bool(body_of(req).flagged, 'flagged');
      res.json({ applicant: ap.set_flag(db, req.user!.id, valid_id(req.params.id), flagged) });
    }),
  );

  router.post(
    '/applicants/:id/slot',
    wrap((req, res) => {
      const raw = body_of(req).slot;
      const slot = raw === null || raw === '' ? null : valid_slot(raw, 'slot');
      res.json({ applicant: ap.set_slot(db, req.user!.id, valid_id(req.params.id), slot) });
    }),
  );

  router.post(
    '/applicants/:id/move',
    wrap((req, res) => {
      const body = body_of(req);
      const position = body.position === undefined ? null : valid_int(body.position, 'position', 1, 100000);
      const applicant = ap.move_applicant(
        db,
        req.user!.id,
        valid_id(req.params.id),
        valid_id(body.stage_id, 'stage_id'),
        position,
      );
      res.json({ applicant });
    }),
  );

  router.post(
    '/applicants/:id/reorder',
    wrap((req, res) => {
      const position = valid_int(body_of(req).position, 'position', 1, 100000);
      res.json({ applicant: ap.reorder_applicant(db, req.user!.id, valid_id(req.params.id), position) });
    }),
  );

  router.get(
    '/applicants/:id/notes',
    wrap((req, res) => {
      res.json({ notes: list_notes(db, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/applicants/:id/notes',
    wrap((req, res) => {
      const body = clean_text(body_of(req).body, 'body', { max: 2000 });
      res.status(201).json({ notes: add_note(db, req.user!.id, valid_id(req.params.id), body) });
    }),
  );

  router.get(
    '/applicants/:id/messages',
    wrap((req, res) => {
      res.json({ messages: list_messages(db, req.user!, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/applicants/:id/messages',
    wrap((req, res) => {
      const body = clean_text(body_of(req).body, 'body', { max: 2000 });
      res.status(201).json({ messages: send_message(db, req.user!, valid_id(req.params.id), body) });
    }),
  );

  router.get('/overview', (_req, res) => {
    res.json({ overview: overview(db) });
  });

  router.get(
    '/export/applicants.csv',
    wrap((req, res) => {
      const filters = ap.parse_list_query(req.query as Record<string, unknown>);
      const text = applicants_csv(db, filters);
      write_audit(db, { actor_id: req.user!.id, action: 'export.applicants' });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="applicants.csv"');
      res.send(text);
    }),
  );

  router.get(
    '/export/overview.csv',
    wrap((req, res) => {
      const text = overview_csv(db);
      write_audit(db, { actor_id: req.user!.id, action: 'export.overview' });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="overview.csv"');
      res.send(text);
    }),
  );

  router.get(
    '/audit',
    wrap((req, res) => {
      const query = req.query as Record<string, unknown>;
      res.json(list_audit(db, parse_audit_query(query), parse_paging(query)));
    }),
  );

  return router;
}
