import * as Sentry from '@sentry/node';
import env from '@/globals/env';

Sentry.init({
  dsn: env.SENTRY_URL,
  environment: process.env.NODE_ENV === 'development' ? 'development' : 'production',
  tracesSampleRate: 0.5,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: {
      request: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
      response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
    },
    httpBodies: [],
    urlQueryParams: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    graphQL: { document: false, variables: false },
  },
});
