import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { destroy_user_sessions } from '../auth/sessions';
import { change_password } from '../auth/service';
import { write_audit } from '../audit';
import { config } from '../config';
import { transaction, type Db } from '../db';
import { AppError } from '../errors';
import { clean_text, valid_email, valid_password } from '../validate';
import { body_of, wrap } from './wrap';

const TOKEN_TTL_MS = 15 * 60 * 1000;

export function password_reset_insecure_stub(db: Db): Router {
  const router = Router();

  router.use((_req, _res, next) => {
    if (!config.passwordResetEnabled) {
      return next(new AppError(404, 'feature_disabled', 'password reset is turned off'));
    }
    next();
  });

  router.post(
    '/request',
    wrap((req, res) => {
      const email = valid_email(body_of(req).email);
      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as unknown as
        | { id: number }
        | undefined;
      let token: string | undefined;
      if (user) {
        token = randomBytes(24).toString('base64url');
        db.prepare('INSERT INTO password_reset (user_id, token, expires_at) VALUES (?, ?, ?)').run(
          user.id,
          token,
          new Date(Date.now() + TOKEN_TTL_MS).toISOString(),
        );
      }
      res.status(202).json({
        insecure_stub: true,
        warning: 'not secure: the token is returned in the response because there is no email delivery',
        token: token ?? null,
      });
    }),
  );

  router.post(
    '/confirm',
    wrap(async (req, res) => {
      const body = body_of(req);
      const token = clean_text(body.token, 'token', { max: 200 });
      const password = valid_password(body.password);
      const row = db
        .prepare('SELECT id, user_id, expires_at, used FROM password_reset WHERE token = ?')
        .get(token) as unknown as
        | { id: number; user_id: number; expires_at: string; used: number }
        | undefined;
      if (!row || row.used === 1 || new Date(row.expires_at).getTime() <= Date.now()) {
        throw new AppError(400, 'invalid_token', 'this reset token is invalid or has expired');
      }
      await change_password(db, row.user_id, password);
      transaction(db, () => {
        db.prepare('UPDATE password_reset SET used = 1 WHERE id = ?').run(row.id);
        destroy_user_sessions(db, row.user_id);
        write_audit(db, { actor_id: row.user_id, action: 'auth.password_reset' });
      });
      res.json({ insecure_stub: true, ok: true });
    }),
  );

  return router;
}
