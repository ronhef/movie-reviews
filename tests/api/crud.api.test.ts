import express, { Router } from 'express';
import request from 'supertest';
import { Schema, Types, model } from 'mongoose';
import { z } from 'zod';
import { BaseRepository } from '../../src/core/crud/BaseRepository';
import { BaseService } from '../../src/core/crud/BaseService';
import { createCrudRouter, mountCrud } from '../../src/core/crud/createCrudRouter';
import { toJSONOptions } from '../../src/core/db/toJSON';
import { errorHandler, notFoundHandler } from '../../src/core/middlewares/errorHandler';
import { auth, createUser } from '../helpers/factories';
import { useTestDb } from '../setup/db';

// A resource that exists only here, so the generic layer is tested without movies or reviews.
const NoteModel = model(
  'TestNote',
  new Schema(
    {
      text: { type: String, required: true },
      folder: { type: Schema.Types.ObjectId },
      author: { type: Schema.Types.ObjectId, required: true },
    },
    { toJSON: toJSONOptions() },
  ),
);

const service = new BaseService(new BaseRepository(NoteModel), {
  resourceName: 'Note',
  ownerField: 'author',
  immutableFields: ['folder'],
});

// Deliberately lets the protected fields through, to show the service itself guards them.
const body = z.object({
  text: z.string().min(1),
  author: z.string().optional(),
  folder: z.string().optional(),
});
const schemas = { create: body, update: body.partial() };
const existingFolder = new Types.ObjectId().toString();

function buildApp() {
  const api = Router();
  mountCrud(api, '/notes', { service, schemas });
  mountCrud(api, '/read-only', { service, schemas, actions: ['list', 'get'] });
  mountCrud(api, '/admin-notes', { service, schemas, access: { list: ['admin'] } });
  mountCrud(api, '/folders/:folderId/notes', {
    service,
    schemas,
    parent: {
      param: 'folderId',
      field: 'folder',
      name: 'Folder',
      exists: async (id) => id === existingFolder,
    },
  });
  return express().use(express.json()).use(api).use(notFoundHandler).use(errorHandler);
}

useTestDb();
const app = buildApp();

async function createNote(token: string, path = '/notes') {
  const res = await request(app).post(path).set(auth(token)).send({ text: 'hello' });
  expect(res.status).toBe(201);
  return res.body.data as { id: string; text: string; author: string; folder?: string };
}

describe('Generic CRUD layer', () => {
  it('gives a resource all five endpoints', async () => {
    const { user, token } = await createUser();
    const note = await createNote(token);
    expect(note).toMatchObject({ text: 'hello', author: user.id });

    const list = await request(app).get('/notes');
    expect(list.body).toEqual({
      data: [note],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });

    expect((await request(app).get(`/notes/${note.id}`)).body).toEqual({ data: note });

    const updated = await request(app)
      .patch(`/notes/${note.id}`)
      .set(auth(token))
      .send({ text: 'changed' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.text).toBe('changed');

    const removed = await request(app).delete(`/notes/${note.id}`).set(auth(token));
    expect(removed.status).toBe(204);
    expect((await request(app).get(`/notes/${note.id}`)).status).toBe(404);
  });

  describe('exposed actions', () => {
    it('returns 404 for actions that are not exposed', async () => {
      const { token } = await createUser();
      const note = await createNote(token);
      const url = `/read-only/${note.id}`;

      expect((await request(app).get(url)).status).toBe(200);
      const blocked = [
        request(app).post('/read-only').set(auth(token)).send({ text: 'x' }),
        request(app).patch(url).set(auth(token)).send({ text: 'x' }),
        request(app).delete(url).set(auth(token)),
      ];
      for (const res of await Promise.all(blocked)) expect(res.status).toBe(404);
    });

    it('does not support PUT', async () => {
      const { token } = await createUser();
      const note = await createNote(token);
      const res = await request(app).put(`/notes/${note.id}`).set(auth(token)).send({ text: 'x' });
      expect(res.status).toBe(404);
    });

    it('refuses to expose create or update without a schema', () => {
      expect(() => createCrudRouter({ service, schemas: {}, actions: ['create'] })).toThrow(
        /schemas.create/,
      );
      expect(() => createCrudRouter({ service, schemas: {}, actions: ['update'] })).toThrow(
        /schemas.update/,
      );
    });
  });

  describe('access', () => {
    it('requires a token for create, update and remove', async () => {
      const note = await createNote((await createUser()).token);
      expect((await request(app).post('/notes').send({ text: 'x' })).status).toBe(401);
      expect((await request(app).patch(`/notes/${note.id}`).send({ text: 'x' })).status).toBe(401);
      expect((await request(app).delete(`/notes/${note.id}`)).status).toBe(401);
    });

    it('blocks a stranger with 403, changes nothing, and lets an admin through', async () => {
      const note = await createNote((await createUser()).token);
      const url = `/notes/${note.id}`;
      const stranger = auth((await createUser()).token);
      const admin = auth((await createUser('admin')).token);

      expect((await request(app).patch(url).set(stranger).send({ text: 'x' })).status).toBe(403);
      expect((await request(app).delete(url).set(stranger)).status).toBe(403);
      expect((await request(app).get(url)).body.data).toEqual(note);

      expect((await request(app).patch(url).set(admin).send({ text: 'x' })).status).toBe(200);
      expect((await request(app).delete(url).set(admin)).status).toBe(204);
    });

    it('returns 404, not 403, when the item does not exist', async () => {
      const token = auth((await createUser()).token);
      const url = `/notes/${new Types.ObjectId()}`;
      expect((await request(app).patch(url).set(token).send({ text: 'x' })).status).toBe(404);
      expect((await request(app).delete(url).set(token)).status).toBe(404);
    });

    it('supports a list of roles per action', async () => {
      const user = auth((await createUser()).token);
      const admin = auth((await createUser('admin')).token);
      expect((await request(app).get('/admin-notes').set(user)).status).toBe(403);
      expect((await request(app).get('/admin-notes').set(admin)).status).toBe(200);
    });
  });

  it('never changes the owner or an immutable field on update', async () => {
    const { user, token } = await createUser();
    const note = await createNote(token, `/folders/${existingFolder}/notes`);
    const res = await request(app).patch(`/notes/${note.id}`).set(auth(token)).send({
      text: 'changed',
      author: new Types.ObjectId().toString(),
      folder: new Types.ObjectId().toString(),
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      text: 'changed',
      author: user.id,
      folder: existingFolder,
    });
  });

  describe('nested resource', () => {
    const url = `/folders/${existingFolder}/notes`;

    it('sets the parent from the URL and lists only its children', async () => {
      const { token } = await createUser();
      await createNote(token);
      const nested = await createNote(token, url);
      expect(nested.folder).toBe(existingFolder);
      expect((await request(app).get(url)).body.data).toEqual([nested]);
    });

    it('does not reach an item that belongs to another parent', async () => {
      const { token } = await createUser();
      const outside = await createNote(token);
      const res = await request(app).delete(`${url}/${outside.id}`).set(auth(token));
      expect(res.status).toBe(404);
      expect((await request(app).get(`/notes/${outside.id}`)).status).toBe(200);
    });

    it('returns 404 for an unknown parent and 400 for a malformed id', async () => {
      const unknown = await request(app).get(`/folders/${new Types.ObjectId()}/notes`);
      expect(unknown.status).toBe(404);
      expect(unknown.body.error.message).toBe('Folder not found');
      expect((await request(app).get('/folders/nope/notes')).status).toBe(400);
    });
  });
});
