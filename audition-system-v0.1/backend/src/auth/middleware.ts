import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { config } from '../config';
import type { Db } from '../db';
import { forbidden, unauthorized } from '../errors';
import { find_session_user, type AuthUser, type Role } from './sessions';

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
    session_token?: string;
  }
}

export function read_cookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function attach_user(db: Db): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = read_cookie(req.headers.cookie, config.cookieName);
    if (token) {
      const user = find_session_user(db, token);
      if (user) {
        req.user = user;
        req.session_token = token;
      }
    }
    next();
  };
}

export const require_auth: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  next();
};

export function require_role(role: Role): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (req.user.role !== role) return next(forbidden());
    next();
  };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function same_host(origin: string, host: string | undefined): boolean {
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const origin_check: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !config.frontendOrigins.includes(origin) && !same_host(origin, req.headers.host)) {
    return next(forbidden());
  }
  next();
};
