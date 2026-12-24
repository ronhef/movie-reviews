import { Types } from 'mongoose';
import { BaseService } from '../../src/core/crud/BaseService';
import type { BaseRepository } from '../../src/core/crud/BaseRepository';

type Doc = { _id: string; createdBy: string; get: (f: string) => unknown };

function fakeDoc(ownerId: string): Doc {
  const doc = { _id: new Types.ObjectId().toString(), createdBy: ownerId } as Doc;
  doc.get = (f: string) => (doc as unknown as Record<string, unknown>)[f];
  return doc;
}

function setup(existing: Doc | null = null) {
  const matches = (filter: { createdBy?: string }) =>
    existing !== null && (filter.createdBy ?? existing.createdBy) === existing.createdBy;
  const repo = {
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 }),
    findOne: vi.fn().mockResolvedValue(existing),
    create: vi.fn(async (data) => data),
    // Like the database: matches only when the filter names the right owner (or no owner)
    updateOne: vi.fn(async (filter, data) => (matches(filter) ? { ...existing, ...data } : null)),
    deleteOne: vi.fn(async (filter) => (matches(filter) ? existing : null)),
  };
  const service = new BaseService(repo as unknown as BaseRepository<unknown>, {
    resourceName: 'Thing',
    ownerField: 'createdBy',
  });
  return { repo, service };
}

const owner = { id: 'owner-id', role: 'user' as const };
const stranger = { id: 'other-id', role: 'user' as const };
const admin = { id: 'admin-id', role: 'admin' as const };

describe('BaseService', () => {
  it('create() sets the owner field from the current user', async () => {
    const { service, repo } = setup();
    await service.create({ name: 'x', createdBy: 'spoofed' }, { user: owner });
    expect(repo.create).toHaveBeenCalledWith({ name: 'x', createdBy: 'owner-id' });
  });

  it('create() refuses an owner who no longer exists', async () => {
    const { repo } = setup();
    const service = new BaseService(repo as unknown as BaseRepository<unknown>, {
      resourceName: 'Thing',
      ownerField: 'createdBy',
      ownerExists: async (id) => id === owner.id,
    });
    await expect(service.create({}, { user: stranger })).rejects.toMatchObject({ statusCode: 401 });
    expect(repo.create).not.toHaveBeenCalled();
    await service.create({}, { user: owner });
    expect(repo.create).toHaveBeenCalledOnce();
  });

  it('create() and list() apply the parent scope', async () => {
    const { service, repo } = setup();
    await service.create({ name: 'x' }, { scope: { movie: 'm1' } });
    expect(repo.create).toHaveBeenCalledWith({ name: 'x', movie: 'm1' });

    await service.list(
      { filter: { a: 1 }, sort: {}, page: 1, limit: 20 },
      { scope: { movie: 'm1' } },
    );
    expect(repo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ filter: { a: 1, movie: 'm1' } }),
    );
  });

  it('getById() throws 404 with the resource name', async () => {
    const { service } = setup(null);
    await expect(service.getById('id')).rejects.toMatchObject({
      statusCode: 404,
      message: 'Thing not found',
    });
  });

  describe('ownership', () => {
    const doc = fakeDoc('owner-id');

    it('lets the owner update, in a single database call', async () => {
      const { service, repo } = setup(doc);
      await service.update(doc._id, { name: 'y' }, { user: owner, enforceOwnership: true });
      expect(repo.updateOne).toHaveBeenCalledWith(
        { _id: doc._id, createdBy: 'owner-id' },
        { name: 'y' },
      );
      expect(repo.findOne).not.toHaveBeenCalled();
    });

    it('lets an admin delete', async () => {
      const { service, repo } = setup(doc);
      await service.remove(doc._id, { user: admin, enforceOwnership: true });
      expect(repo.deleteOne).toHaveBeenCalledWith({ _id: doc._id });
    });

    it('blocks other users with 403', async () => {
      const { service } = setup(doc);
      const ctx = { user: stranger, enforceOwnership: true };
      await expect(service.update(doc._id, {}, ctx)).rejects.toMatchObject({ statusCode: 403 });
      await expect(service.remove(doc._id, ctx)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('treats an admin like anyone else when only the owner may change it', async () => {
      const { service } = setup(doc);
      const ctx = { enforceOwnership: true, ownerOnly: true };
      await expect(service.update(doc._id, {}, { ...ctx, user: admin })).rejects.toMatchObject({
        statusCode: 403,
      });
      await expect(service.update(doc._id, {}, { ...ctx, user: owner })).resolves.toBeDefined();
    });

    it('reports a missing document as 404, not 403', async () => {
      const { service } = setup(null);
      const ctx = { user: stranger, enforceOwnership: true };
      await expect(service.update('id', {}, ctx)).rejects.toMatchObject({ statusCode: 404 });
      await expect(service.remove('id', ctx)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('requires a user', async () => {
      const { service, repo } = setup(doc);
      await expect(service.remove(doc._id, { enforceOwnership: true })).rejects.toMatchObject({
        statusCode: 401,
      });
      expect(repo.deleteOne).not.toHaveBeenCalled();
    });

    it('allows only admins when the resource has no owner field', async () => {
      const { repo } = setup(doc);
      const service = new BaseService(repo as unknown as BaseRepository<unknown>, {
        resourceName: 'Thing',
      });
      await expect(
        service.remove(doc._id, { user: owner, enforceOwnership: true }),
      ).rejects.toMatchObject({ statusCode: 403 });
      expect(repo.deleteOne).not.toHaveBeenCalled();
      await service.remove(doc._id, { user: admin, enforceOwnership: true });
      expect(repo.deleteOne).toHaveBeenCalled();
    });

    it('is skipped when the route does not enforce it', async () => {
      const { service, repo } = setup(doc);
      await service.remove(doc._id, { user: stranger });
      expect(repo.deleteOne).toHaveBeenCalledWith({ _id: doc._id });
    });
  });

  it('update() ignores the owner field and immutable fields', async () => {
    const { repo } = setup(fakeDoc('owner-id'));
    const service = new BaseService(repo as unknown as BaseRepository<unknown>, {
      resourceName: 'Thing',
      ownerField: 'createdBy',
      immutableFields: ['movie'],
    });
    await service.update('id', { name: 'y', createdBy: 'spoofed', movie: 'other' });
    expect(repo.updateOne).toHaveBeenCalledWith({ _id: 'id' }, { name: 'y' });
  });
});
