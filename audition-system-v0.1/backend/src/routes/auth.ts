import { Router, type Response } from 'express';
import { config } from '../config';
import type { Db } from '../db';
import {
  check_login_allowed,
  clear_login_failures,
  record_login_failure,
} from '../auth/login_limiter';
import { require_auth } from '../auth/middleware';
import { login, record_logout, signup } from '../auth/service';
import { create_session, destroy_session } from '../auth/sessions';
import { AppError } from '../errors';
import { valid_email, valid_password } from '../validate';
import { body_of, wrap } from './wrap';

function start_session(db: Db, res: Response, user_id: number): void {
  const { token, expires_at } = create_session(db, user_id);
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
    expires: expires_at,
  });
}

export function auth_routes(db: Db): Router {
  const router = Router();

  router.post(
    '/signup',
    wrap(async (req, res) => {
      const body = body_of(req);
      const email = valid_email(body.email);
      const password = valid_password(body.password);
      const user = await signup(db, email, password);
      start_session(db, res, user.id);
      res.status(201).json({ user });
    }),
  );

  router.post(
    '/login',
    wrap(async (req, res) => {
      const body = body_of(req);
      const email = valid_email(body.email);
      if (typeof body.password !== 'string' || body.password.length === 0) {
        throw new AppError(400, 'validation_error', 'password is required', { field: 'password' });
      }
      const key = `${req.ip ?? 'unknown'}:${email}`;
      check_login_allowed(key);
      try {
        const user = await login(db, email, body.password);
        clear_login_failures(key);
        start_session(db, res, user.id);
        res.json({ user });
      } catch (err) {
        if (err instanceof AppError && err.code === 'invalid_credentials') {
          record_login_failure(key);
        }
        throw err;
      }
    }),
  );

  router.post(
    '/logout',
    require_auth,
    wrap((req, res) => {
      if (req.user) record_logout(db, req.user.id);
      if (req.session_token) destroy_session(db, req.session_token);
      res.clearCookie(config.cookieName, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.cookieSecure,
        path: '/',
      });
      res.json({ ok: true });
    }),
  );

  router.get('/me', (req, res) => {
    res.json({ user: req.user ?? null });
  });

  return router;
}
