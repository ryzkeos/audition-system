import express, { type ErrorRequestHandler } from 'express';
import { config } from './config';
import type { Db } from './db';
import { AppError, error_body } from './errors';
import { attach_user, cors, origin_check, require_auth } from './auth/middleware';
import { admin_routes } from './routes/admin';
import { auth_routes } from './routes/auth';
import { password_reset_insecure_stub } from './routes/password_reset_insecure_stub';
import { user_routes } from './routes/user';
import { list_public_events } from './services/events';

const handle_errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json(error_body(err.code, err.message, err.details));
    return;
  }
  const typed = err as { type?: string; code?: string; message?: string };
  if (typed.type === 'entity.parse.failed') {
    res.status(400).json(error_body('invalid_json', 'request body is not valid json'));
    return;
  }
  if (typed.type === 'entity.too.large') {
    res.status(413).json(error_body('payload_too_large', 'request body is too large'));
    return;
  }
  if (typed.code === 'ERR_SQLITE_ERROR' && /UNIQUE constraint/.test(typed.message ?? '')) {
    res.status(409).json(error_body('conflict', 'this change conflicts with existing data'));
    return;
  }
  console.error(err instanceof Error ? err.stack : err);
  res.status(500).json(error_body('internal_error', 'something went wrong, please try again'));
};

export function create_app(db: Db): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(cors);
  app.use(express.json({ limit: '100kb' }));
  app.use(origin_check);
  app.use(attach_user(db));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/api/config', (_req, res) => {
    res.json({ password_reset_enabled: config.passwordResetEnabled });
  });

  app.get('/api/events/open', (_req, res) => {
    res.json({ events: list_public_events(db) });
  });

  app.use('/api/auth/password-reset', password_reset_insecure_stub(db));
  app.use('/api/auth', auth_routes(db));
  app.use('/api/admin', require_auth, admin_routes(db));
  app.use('/api', require_auth, user_routes(db));

  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'not_found', 'route not found'));
  });
  app.use(handle_errors);
  return app;
}
