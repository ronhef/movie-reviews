import type { Request, Response } from 'express';
import type { AuthService } from './auth.service';

export class AuthController {
  constructor(private readonly auth: AuthService) {}

  register = async (req: Request, res: Response) => {
    res.status(201).json({ data: await this.auth.register(req.body) });
  };

  login = async (req: Request, res: Response) => {
    res.json({ data: await this.auth.login(req.body) });
  };

  me = async (req: Request, res: Response) => {
    res.json({ data: await this.auth.me(req.user!.id) });
  };
}
