import { Router } from 'express';
import { require_role } from '../auth/middleware';
import { list_users, promote_user } from '../auth/service';
import type { Db } from '../db';
import { verify_links } from '../linked_list';
import { valid_id } from '../validate';
import { applicant_admin_routes } from './admin_applicants';
import { catalog_routes } from './admin_catalog';
import { wrap } from './wrap';

export function admin_routes(db: Db): Router {
  const router = Router();
  router.use(require_role('admin'));
  router.use(catalog_routes(db));
  router.use(applicant_admin_routes(db));

  router.get('/users', (_req, res) => {
    res.json({ users: list_users(db) });
  });

  router.post(
    '/users/:id/promote',
    wrap((req, res) => {
      const user = promote_user(db, req.user!.id, valid_id(req.params.id));
      res.json({ user });
    }),
  );

  router.get('/link-check', (_req, res) => {
    res.json({ report: verify_links(db) });
  });

  return router;
}
