import { mkdirSync } from 'node:fs';
import { create_app } from './app';
import { purge_expired_sessions } from './auth/sessions';
import { config } from './config';
import { open_db } from './db';

mkdirSync(config.uploadDir, { recursive: true });
const db = open_db(config.dbPath);
purge_expired_sessions(db);

if (config.passwordResetEnabled) {
  console.warn('warning: password reset is enabled. it is an insecure stub, do not use it for real accounts');
}

create_app(db).listen(config.port, config.host, () => {
  console.log(`audition-system api listening on http://${config.host}:${config.port}`);
});
