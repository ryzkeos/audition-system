import { Router } from 'express';
import type { Db } from '../db';
import * as ev from '../services/events';
import { parse_stage_query, stage_applicants } from '../services/applicants';
import * as st from '../services/stages';
import { clean_text, valid_date, valid_id, valid_int } from '../validate';
import { body_of, wrap } from './wrap';

function optional_description(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  return clean_text(value, 'description', { max: 600 });
}

function optional_date(value: unknown, field: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  return valid_date(value, field);
}

export function catalog_routes(db: Db): Router {
  const router = Router();

  router.get('/events', (_req, res) => {
    res.json({ events: ev.list_events(db) });
  });

  router.post(
    '/events',
    wrap((req, res) => {
      const body = body_of(req);
      const event = ev.create_event(db, req.user!.id, {
        name: clean_text(body.name, 'name', { max: 120 }),
        open_date: optional_date(body.open_date, 'open_date') ?? null,
        close_date: optional_date(body.close_date, 'close_date') ?? null,
        description: optional_description(body.description) ?? null,
      });
      res.status(201).json({ event });
    }),
  );

  router.patch(
    '/events/:id',
    wrap((req, res) => {
      const body = body_of(req);
      const patch: Partial<ev.EventInput> = {};
      if (body.name !== undefined) patch.name = clean_text(body.name, 'name', { max: 120 });
      const open_date = optional_date(body.open_date, 'open_date');
      const close_date = optional_date(body.close_date, 'close_date');
      if (open_date !== undefined) patch.open_date = open_date;
      if (close_date !== undefined) patch.close_date = close_date;
      const description = optional_description(body.description);
      if (description !== undefined) patch.description = description;
      res.json({ event: ev.update_event(db, req.user!.id, valid_id(req.params.id), patch) });
    }),
  );

  router.post(
    '/events/:id/open',
    wrap((req, res) => {
      res.json({ event: ev.set_event_open(db, req.user!.id, valid_id(req.params.id), true) });
    }),
  );

  router.post(
    '/events/:id/close',
    wrap((req, res) => {
      res.json({ event: ev.set_event_open(db, req.user!.id, valid_id(req.params.id), false) });
    }),
  );

  router.get(
    '/categories',
    wrap((req, res) => {
      const event_id = req.query.event_id === undefined ? undefined : valid_id(req.query.event_id, 'event_id');
      res.json({ categories: ev.list_categories(db, event_id) });
    }),
  );

  router.post(
    '/events/:id/categories',
    wrap((req, res) => {
      const name = clean_text(body_of(req).name, 'name', { max: 80 });
      const category = ev.create_category(db, req.user!.id, valid_id(req.params.id), name);
      res.status(201).json({ category });
    }),
  );

  router.patch(
    '/categories/:id',
    wrap((req, res) => {
      const name = clean_text(body_of(req).name, 'name', { max: 80 });
      res.json({ category: ev.rename_category(db, req.user!.id, valid_id(req.params.id), name) });
    }),
  );

  router.get(
    '/categories/:id/board',
    wrap((req, res) => {
      res.json({ stages: st.board(db, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/categories/:id/stages',
    wrap((req, res) => {
      const body = body_of(req);
      const stages = st.create_stage(db, req.user!.id, valid_id(req.params.id), {
        name: clean_text(body.name, 'name', { max: 80 }),
        quota: valid_int(body.quota ?? 0, 'quota', 0, 10000),
        pass_score: valid_int(body.pass_score ?? 0, 'pass_score', 0, 100),
      });
      res.status(201).json({ stages });
    }),
  );

  router.patch(
    '/stages/:id',
    wrap((req, res) => {
      const body = body_of(req);
      const patch: Partial<st.StageInput> = {};
      if (body.name !== undefined) patch.name = clean_text(body.name, 'name', { max: 80 });
      if (body.quota !== undefined) patch.quota = valid_int(body.quota, 'quota', 0, 10000);
      if (body.pass_score !== undefined) patch.pass_score = valid_int(body.pass_score, 'pass_score', 0, 100);
      res.json({ stages: st.update_stage(db, req.user!.id, valid_id(req.params.id), patch) });
    }),
  );

  router.delete(
    '/stages/:id',
    wrap((req, res) => {
      res.json({ stages: st.delete_stage(db, req.user!.id, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/stages/:id/reorder',
    wrap((req, res) => {
      const position = valid_int(body_of(req).position, 'position', 1, 100000);
      res.json({ stages: st.reorder_stage(db, req.user!.id, valid_id(req.params.id), position) });
    }),
  );

  router.get(
    '/stages/:id/applicants',
    wrap((req, res) => {
      const query = parse_stage_query(req.query as Record<string, unknown>);
      res.json(stage_applicants(db, valid_id(req.params.id), query, query.paging));
    }),
  );

  return router;
}
