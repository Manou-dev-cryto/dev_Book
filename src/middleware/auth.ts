import type { NextFunction, Request, Response } from 'express';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createRequestSupabaseClient } from '../lib/supabase/server.ts';
import type { Database } from '../types/database.ts';

export interface AuthRequest extends Request {
  user?: User;
  supabase?: SupabaseClient<Database>;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  const accessToken = authHeader.slice('Bearer '.length).trim();
  if (!accessToken) {
    res.status(401).json({ error: 'Jeton d’authentification manquant.' });
    return;
  }

  try {
    const supabase = createRequestSupabaseClient(accessToken);
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user) {
      res.status(401).json({
        error: 'Session invalide ou expirée. Reconnecte-toi.',
      });
      return;
    }

    req.supabase = supabase;
    req.user = data.user;
    next();
  } catch (error) {
    console.error('Supabase authentication failed:', error);
    res.status(503).json({
      error: 'Le service d’authentification est momentanément indisponible.',
    });
  }
};
