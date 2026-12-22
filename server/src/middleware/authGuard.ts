import { Request, Response, NextFunction } from 'express';

export function authGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.session && req.session.authenticated) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized. Please login.' });
  }
}
