import 'express-session';

declare module 'express-session' {
  interface SessionData {
    authenticated?: boolean;
    user?: {
      name: string;
      role: 'admin' | 'user';
    };
  }
}
