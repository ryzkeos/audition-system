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

const PRIVATE_HOST = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local)$/i;

export function origin_allowed(origin: string, host: string | undefined): boolean {
  if (config.frontendOrigins.includes(origin) || same_host(origin, host)) return true;
  if (!config.allowLanOrigins) return false;
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && PRIVATE_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

export const cors: RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || !origin_allowed(origin, req.headers.host)) return next();
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');
    res.status(204).end();
    return;
  }
  next();
};

export const origin_check: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !origin_allowed(origin, req.headers.host)) {
    return next(forbidden());
  }
  next();
};
