import type { Request, Response } from 'express';
import { parseListQuery, type ListQueryConfig } from '../query/listQuery';
import type { BaseService, RequestContext } from './BaseService';

/** Translates HTTP <-> service calls. Knows nothing about any specific resource. */
export class CrudController<T> {
  constructor(
    private readonly service: BaseService<T>,
    private readonly listConfig: ListQueryConfig = {},
  ) {}

  private ctx(req: Request, res: Response): RequestContext {
    return {
      user: req.user,
      scope: res.locals.scope,
      enforceOwnership: res.locals.enforceOwnership === true,
      ownerOnly: res.locals.ownerOnly === true,
    };
  }

  private id(req: Request): string {
    return String(req.params.id);
  }

  list = async (req: Request, res: Response) => {
    const query = parseListQuery(req.query as Record<string, unknown>, this.listConfig);
    const { items, ...meta } = await this.service.list(query, this.ctx(req, res));
    res.json({ data: items, meta });
  };

  get = async (req: Request, res: Response) => {
    res.json({ data: await this.service.getById(this.id(req), this.ctx(req, res)) });
  };

  create = async (req: Request, res: Response) => {
    res.status(201).json({ data: await this.service.create(req.body, this.ctx(req, res)) });
  };

  update = async (req: Request, res: Response) => {
    res.json({ data: await this.service.update(this.id(req), req.body, this.ctx(req, res)) });
  };

  remove = async (req: Request, res: Response) => {
    await this.service.remove(this.id(req), this.ctx(req, res));
    res.status(204).send();
  };
}
