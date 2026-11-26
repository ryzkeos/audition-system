import { existsSync } from 'node:fs';
import express, { Router } from 'express';
import { config } from '../config';
import type { Db } from '../db';
import { AppError } from '../errors';
import { ALLOWED_MIME, media_file, save_upload } from '../uploads';
import * as ap from '../services/applicants';
import { list_messages, send_message } from '../services/collab';
import {
  change_own_password,
  get_profile,
  parse_avatar_input,
  parse_profile_input,
  set_avatar,
  update_profile,
} from '../services/profile';
import {
  list_notifications,
  mark_all_read,
  mark_read,
  unread_count,
} from '../services/notifications';
import { clean_text, parse_paging, valid_bool, valid_id } from '../validate';
import { body_of, wrap } from './wrap';

export function user_routes(db: Db): Router {
  const router = Router();

  router.get('/profile', (req, res) => {
    res.json({ profile: get_profile(db, req.user!.id) });
  });

  router.put(
    '/profile',
    wrap((req, res) => {
      res.json({ profile: update_profile(db, req.user!.id, parse_profile_input(body_of(req))) });
    }),
  );

  router.put(
    '/profile/avatar',
    wrap((req, res) => {
      const url = parse_avatar_input(body_of(req));
      if (url && !existsSync(media_file(config.uploadDir, url.split('/').pop() ?? '')?.file ?? '')) {
        throw new AppError(400, 'validation_error', 'uploaded image was not found', { field: 'avatar_url' });
      }
      res.json({ profile: set_avatar(db, req.user!.id, url) });
    }),
  );

  router.put(
    '/profile/password',
    wrap(async (req, res) => {
      const body = body_of(req);
      await change_own_password(db, req.user!.id, body.current_password, body.new_password);
      res.json({ ok: true });
    }),
  );

  router.get('/applications', (req, res) => {
    res.json({ applications: ap.user_applications(db, req.user!.id) });
  });

  router.post(
    '/applications',
    wrap((req, res) => {
      const input = ap.parse_apply_input(body_of(req));
      if (input.media_url) {
        const name = input.media_url.split('/').pop() ?? '';
        const found = media_file(config.uploadDir, name);
        if (!found || !existsSync(found.file)) {
          throw new AppError(400, 'validation_error', 'uploaded media was not found', { field: 'media_url' });
        }
      }
      res.status(201).json({ application: ap.apply(db, req.user!.id, input) });
    }),
  );

  router.post(
    '/applications/:id/withdraw',
    wrap((req, res) => {
      res.json({ application: ap.withdraw(db, req.user!.id, valid_id(req.params.id)) });
    }),
  );

  router.get(
    '/applications/:id/messages',
    wrap((req, res) => {
      res.json({ messages: list_messages(db, req.user!, valid_id(req.params.id)) });
    }),
  );

  router.post(
    '/applications/:id/messages',
    wrap((req, res) => {
      const body = clean_text(body_of(req).body, 'body', { max: 2000 });
      res.status(201).json({ messages: send_message(db, req.user!, valid_id(req.params.id), body) });
    }),
  );

  router.get(
    '/notifications',
    wrap((req, res) => {
      const query = req.query as Record<string, unknown>;
      const unread_only = query.unread === undefined ? false : valid_bool(query.unread, 'unread');
      res.json({
        ...list_notifications(db, req.user!.id, parse_paging(query), unread_only),
        unread: unread_count(db, req.user!.id),
      });
    }),
  );

  router.post('/notifications/read-all', (req, res) => {
    res.json({ updated: mark_all_read(db, req.user!.id) });
  });

  router.post(
    '/notifications/:id/read',
    wrap((req, res) => {
      mark_read(db, req.user!.id, valid_id(req.params.id));
      res.json({ ok: true });
    }),
  );

  router.post(
    '/uploads',
    express.raw({ type: ALLOWED_MIME, limit: config.maxUploadMb * 1024 * 1024 }),
    wrap((req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new AppError(415, 'unsupported_media', 'upload a jpeg, png, webp, mp4 or webm file');
      }
      const declared = (req.headers['content-type'] ?? '').split(';')[0]?.trim() ?? '';
      const url = save_upload(req.body, config.uploadDir, declared);
      if (!url) {
        throw new AppError(415, 'unsupported_media', 'file content does not match an allowed type');
      }
      res.status(201).json({ media_url: url });
    }),
  );

  router.get('/media/:name', (req, res, next) => {
    const found = media_file(config.uploadDir, req.params.name ?? '');
    if (!found || !existsSync(found.file)) return next(new AppError(404, 'not_found', 'file not found'));
    res.setHeader('Content-Type', found.mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(found.file, { dotfiles: 'deny' });
  });

  return router;
}
