# Writing tests

Run everything with `npm test`. No MongoDB installation or `.env` file is needed: the tests start an in-memory MongoDB, whose binary is downloaded on the first run.

## Which kind of test?

| Folder         | Use it for                                                 | Database | Example                             |
| -------------- | ---------------------------------------------------------- | -------- | ----------------------------------- |
| `unit/`        | Logic in one function or class, with fake dependencies     | No       | Ownership rules in `BaseService`    |
| `integration/` | Models and repositories: validation, indexes, aggregations | Yes      | One review per user per movie       |
| `api/`         | What a client sees: status codes, permissions, full flows  | Yes      | A stranger editing a movie gets 403 |

Pick the simplest kind that can catch the bug. Every endpoint also needs an API test.

## Adding a test

1. Create `tests/<kind>/<name>.test.ts`. API tests end in `.api.test.ts`.
2. If it needs the database, call `useTestDb()` once at the top of the file.
3. Write the test first and watch it fail, then write the code that makes it pass (TDD).

```ts
import request from 'supertest';
import { createApp } from '../../src/app';
import { auth, createMovie, createUser } from '../helpers/factories';
import { useTestDb } from '../setup/db';

useTestDb();
const app = createApp();

it("does not let a user delete someone else's movie", async () => {
  const owner = await createUser();
  const stranger = await createUser();
  const movie = await createMovie(app, owner.token);

  const res = await request(app).delete(`/api/movies/${movie.id}`).set(auth(stranger.token));

  expect(res.status).toBe(403);
});
```

`describe`, `it`, `expect` and `vi` are global, so they need no import.

## Helpers (`helpers/factories.ts`)

- `createUser(role?)` inserts a user and returns `{ user, token }`. The role is `'user'` by default.
- `auth(token)` builds the `Authorization` header.
- `movieInput(overrides?)` returns a valid movie body with a unique title.
- `createMovie(app, token, overrides?)` creates a movie through the API and returns it.

## Keeping tests independent

Test files run in parallel, each with its own database, and all collections are emptied after every test. So create the data a test needs inside that test (or in `beforeEach`), and never rely on another test having run first. To check, run the tests in random order:

```bash
npm test -- --sequence.shuffle
```

## Coverage

`npm run test:coverage` prints a report and fails below 90% of statements, lines or functions, or 80% of branches. CI runs it on every push. The limits are in `vitest.config.mts` and apply to the full suite, so running only some of the tests with coverage will fail.
