import type { Request, Response } from 'express';
import type { UserService } from '../users/user.service';
import type { AuthService } from './auth.service';

export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UserService,
  ) {}

  register = async (req: Request, res: Response) => {
    res.status(201).json({ data: await this.auth.register(req.body) });
  };

  login = async (req: Request, res: Response) => {
    res.json({ data: await this.auth.login(req.body) });
  };

  me = async (req: Request, res: Response) => {
    res.json({ data: await this.auth.me(req.user!.id) });
  };

  removeMe = async (req: Request, res: Response) => {
    await this.users.removeSelf(req.user!.id);
    res.status(204).end();
  };
}
