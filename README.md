# Movie Reviews API

A REST API for movies, reviews and ratings, built with Node.js, Express 5, TypeScript, MongoDB (Mongoose), JWT, Swagger and Vitest.

## Getting started

```bash
npm install
cp .env.example .env          # then set MONGO_URI (MongoDB Atlas) and JWT_SECRET
npm run load-data             # optional: 52 movies with 543 reviews, into an empty database
npm run dev
```

- API: http://localhost:3000/api
- Swagger: http://localhost:3000/api-docs (JSON: `/api-docs.json`)

## Scripts

| Command                           | What it does                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------- |
| `npm run dev`                     | Dev server with reload on change                                                   |
| `npm run build` / `start`         | Compile to `dist` and run it                                                       |
| `npm test`                        | All tests (in-memory MongoDB, nothing to install)                                  |
| `npm run test:atlas`              | All tests on the Atlas cluster from `.env`, in temporary databases                 |
| `npm run test:unit`               | Unit tests only                                                                    |
| `npm run test:integration`        | Integration tests only                                                             |
| `npm run test:api`                | API tests only                                                                     |
| `npm run test:coverage`           | All tests with a coverage report; fails below the minimum                          |
| `npm run load-data`               | Loads the movies and reviews of `data/`, only into an empty database               |
| `npm run analyze-data`            | Analyzes the reviews in `data/` that have no analysis yet. Needs Ollama            |
| `npm run seed`                    | **Deletes** all users, movies and reviews, and adds a few small examples           |
| `npm run eval`                    | Compares the analyzers with our labels and writes `evals/results.md`. Needs Ollama |
| `npm run typecheck`               | Type check                                                                         |
| `npm run lint` / `lint:fix`       | ESLint (typescript-eslint), optionally auto-fixing                                 |
| `npm run format` / `format:check` | Format with Prettier, or only check it                                             |

CI (GitHub Actions) runs lint, format check, typecheck, tests with minimum coverage, and build on every push and pull request.

How to write a test, and which kind to pick: [tests/README.md](tests/README.md).

## Data

`npm run load-data` fills an empty database with 52 real movies and 543 reviews. Ten of the movies have a plot of more than 800 words. **The reviews and the texts were written with an AI tool (Claude) for this project, and are not opinions of real people.** More about the source, and what the texts say about each movie: [data/README.md](data/README.md).

The script stops if the database already has users, movies or reviews. To load the data next to an existing database, change the database name in `MONGO_URI`. All loaded users have the password `password123` (the admin is `admin@example.com`), so use the data only for development.

## Environment variables

| Variable                    | Default                  | Notes                                                                                                                                                                                            |
| --------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MONGO_URI`                 | (required)               | The server refuses to start without it                                                                                                                                                           |
| `JWT_SECRET`                | (required)               | The server refuses to start without it                                                                                                                                                           |
| `JWT_EXPIRES_IN`            | `1d`                     | Token lifetime                                                                                                                                                                                   |
| `PORT`                      | `3000`                   |                                                                                                                                                                                                  |
| `AUTH_RATE_LIMIT_MAX`       | `20`                     | Requests per window to `/auth/login` and `/auth/register`, per IP; over it, 429                                                                                                                  |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000`                 | Rate limit window (15 minutes)                                                                                                                                                                   |
| `ANALYZER`                  | `llm-improved`           | How reviews are analyzed. `llm-improved`: a local model in Ollama, with analysis steps and examples in the prompt. `llm-basic`: the same model with a simple prompt. `rules`: keywords, no model |
| `RETRIEVER`                 | `none`                   | How to search for the answer to a question. `none`: no search, the model answers from what it knows                                                                                              |
| `OLLAMA_URL`                | `http://localhost:11434` | Used by the LLM versions of the analysis, and to answer questions                                                                                                                                |
| `OLLAMA_MODEL`              | `gemma3:4b`              | Used by the LLM versions of the analysis, and to answer questions                                                                                                                                |

## Analyzing reviews with a model

Reviews are analyzed by a local model. Install [Ollama](https://ollama.com/download) and download the model with `ollama pull gemma3:4b`. If Ollama is not running, reviews are still saved, with `analysis.status: "failed"`, and are analyzed again on the next start. To work without a model, set `ANALYZER=rules` in `.env` and restart the server.

- [docs/comparison-report.md](docs/comparison-report.md) (in Hebrew): the three versions compared, and why we chose `llm-improved`
- [SPEC.md](SPEC.md): what the analysis does, and the decisions the assignment left open

## Questions about the movies

`POST /api/questions` with `{ "question": "..." }`, in English or in Hebrew, returns `{ hasAnswer, answer, sources }`. It needs a login and Ollama (without it: 503). `RETRIEVER` chooses the version that searches for the answer. So far there is only `none`: the model answers from what it knows, so there are no sources, and it can be wrong. The decisions are in [SPEC-A3.md](SPEC-A3.md).

A question in Hebrew is translated to English before the search, and the answer is translated back, because the reviews are in English. The Hebrew of a small model is understandable but not perfect.

## Project structure

```
src/
  config/            env (validated), DB connection
  core/              generic infrastructure - knows nothing about movies
    crud/            BaseRepository, BaseService, CrudController, createCrudRouter, crudDocs
    query/           parseListQuery: filtering, search, sorting and pagination from config
    middlewares/     authenticate, authorize, access(policy), validate, errorHandler
    auth/            JWT, roles
    docs/            OpenAPI registry (Swagger is generated from the zod schemas)
    errors/          AppError
    llm/             LlmClient (interface), OllamaClient, and completeJson (a checked answer, JSON or text)
  modules/           resources: model, schemas (zod), service, routes
    auth/ users/ movies/ reviews/
    analysis/        background analysis of review texts
    questions/       answers to questions: Retriever (search), Generator (answer), translation
  container.ts       creates repositories/services and wires their dependencies
  routes.ts          mounts every module under /api
  app.ts             builds the Express app (no listen, so tests can use it)
  server.ts          connects to the DB and listens
data/                movies and reviews to load, and the scripts that load and analyze them
docs/                the comparison report
evals/               labelled reviews, metrics and `npm run eval` (separate from the tests)
tests/
  unit/ integration/ api/   setup/ helpers/
```

## The generic layer

Each resource gets five endpoints from a single `mountCrud` call, including validation, access control and Swagger docs:

```ts
mountCrud(api, '/movies', {
  service, // BaseService or a subclass of it
  schemas: { create, update, entity }, // zod: validation + Swagger
  list: {
    filterable: { genres: 'string', releaseYear: 'number' }, // ?genres=Drama&releaseYear=1999
    searchable: ['title', 'description'], // ?search=matrix
    sortable: ['title', 'releaseYear', 'avgRating'], // ?sort=-avgRating,title
  },
  actions: ['list', 'get', 'create', 'update', 'remove'], // default: all
  access: { remove: ['admin'] }, // 'public' | 'authenticated' | 'owner' | 'ownerOnly' | Role[]
  parent: { param: 'movieId', field: 'movie', name: 'Movie', exists }, // nested resource
  docs: { tag: 'Movies', resourceName: 'movie' },
});
```

| Action | Route         | Default access   |
| ------ | ------------- | ---------------- |
| list   | `GET /`       | public           |
| get    | `GET /:id`    | public           |
| create | `POST /`      | authenticated    |
| update | `PATCH /:id`  | owner (or admin) |
| remove | `DELETE /:id` | owner (or admin) |

Every list accepts these query parameters, and Swagger shows the exact fields for each one:

| Parameter          | Example                                    | Notes                                                                |
| ------------------ | ------------------------------------------ | -------------------------------------------------------------------- |
| `page`, `limit`    | `?page=2&limit=10`                         | Default 1 and 20; `limit` is capped at 100                           |
| `search`           | `?search=matr`                             | Case-insensitive, matches part of a word in any searchable field     |
| a filterable field | `?genres=drama`                            | Exact match, ignoring case; repeat it to match any of several values |
| `min…` / `max…`    | `?minReleaseYear=1990&maxReleaseYear=2000` | Inclusive range, for number fields                                   |
| `sort`             | `?sort=-avgRating,title`                   | `-` means descending; only the sortable fields                       |

Unknown parameters are ignored, and invalid values return 400.

An action that is not listed in `actions` has no route, so calling it returns 404.

**Adding a resource:** a model, zod schemas, `new BaseService(repo, { resourceName, ownerField })` and a `mountCrud` call.
**Resource-specific logic:** extend `BaseService` and override a method, calling `super` (see `MovieService`, `ReviewService`).
**Protected fields:** `update` ignores the `ownerField` and anything in `immutableFields` (such as a review's `movie`), even if a schema lets them through.

Response format: `{ data }` for a single item, `{ data: [...], meta: { total, page, limit, totalPages } }` for a list, `{ error: { message, details? } }` for an error.

## Swagger

The docs are generated from the zod schemas that validate the requests, so the two can't drift apart. To try protected routes, call register or login, copy the `token`, click **Authorize** and paste it.

`mountCrud` documents its own routes. `docs.notes` adds what it can't work out by itself: an explanation, or an error specific to the resource. Routes written by hand call `registry.registerPath` (see `auth.routes.ts`). A test fails if a route is missing from the docs.

## Permissions

| Endpoint                               | Anonymous | User | Creator | Admin |
| -------------------------------------- | --------- | ---- | ------- | ----- |
| Register, log in                       | yes       | yes  | -       | yes   |
| `GET /auth/me`                         | 401       | yes  | -       | yes   |
| Delete own account (`DELETE /auth/me`) | 401       | yes  | -       | 403   |
| Read movies and reviews                | yes       | yes  | yes     | yes   |
| Add a movie, review a movie            | 401       | yes  | -       | yes   |
| Ask a question                         | 401       | yes  | -       | yes   |
| Edit or delete a movie                 | 401       | 403  | yes     | yes   |
| Edit a review                          | 401       | 403  | yes     | 403   |
| Delete a review                        | 401       | 403  | yes     | yes   |
| List, view, edit or delete users       | 401       | 403  | -       | yes   |
| Remove own admin role, delete own user | -         | -    | -       | 403   |

Tested in `tests/api/permissions.api.test.ts`; the first row in `auth.api.test.ts`, asking a question in `questions.api.test.ts`, and the last in `users.api.test.ts`.

## Design decisions (details the assignment left open)

- **Reading is public**, creating requires login, and only the creator or an admin can edit or delete.
- **An admin can delete a review but not edit it**, because it would still appear under the user's name.
- **`createdBy` is stored on the movie** and **`user` on the review**. Both come from the token, never from the request body.
- **Updates use `PATCH` only, there is no `PUT`.** Clients send just the fields that change. A `PUT` replaces the whole item, so a forgotten field would be erased.
- **The ownership check is part of the update or delete query.** An allowed change takes one database call, and only a failed one needs a second, to tell 404 from 403.
- **The same title and year can't be added twice** (ignoring case), so one film's reviews aren't split between copies. A duplicate returns 409. The year keeps remakes apart: "Dune" (1984) and "Dune" (2021) can both exist.
- **Search uses a regex, not a MongoDB text index.** A text index matches only whole words, so `matr` would not find "The Matrix". The cost is that a search scans the whole collection, which is fine at this size but would need an index-based search for a very large one.
- **Lists always sort by `_id` last**, so items with equal values (such as the same rating) never repeat or go missing between pages.
- **Reviews include the writer's `id` and `username`**, so a client can show who wrote them. Email and role are never included.
- **One review per user per movie** (checked in the service and enforced by a unique DB index). A duplicate returns 409.
- **`avgRating`, `reviewsCount` and `aspects` are stored on the movie** and recalculated whenever a review is added, edited or deleted, and when its analysis is done, so showing and sorting by rating is fast. The average is rounded to one decimal. Reviews that arrive at the same moment are safe: each recalculation takes a numbered ticket before it reads the reviews, and only the newest one is saved.
- **`aspects` counts the opinions in the reviews of the movie**, e.g. acting: 14 positive, 3 negative, 1 mixed. Reviews that don't mention an aspect are not counted in it. The summaries of all movies are also recalculated when the server starts, in case it stopped before one was saved.
- **Deleting a movie deletes its reviews.**
- **Deleting a user deletes their reviews** and updates the ratings of those movies. **Movies they added stay**, because they also hold other people's reviews; once the deleted user's token expires, only an admin can edit them.
- **A user can delete their own account but not edit it.** `DELETE /api/auth/me` works exactly like a deletion by an admin. It takes no id, so nobody can delete someone else with it.
- **An admin can't remove their own admin role or delete their own account**, so the system isn't left without an admin. Changing or deleting users also checks in the database that the caller is still an admin.
- **A movie that isn't out yet can't be reviewed** (409). Only the release year is stored, so a movie counts as released from January 1 of that year.
- **Ratings are integers from 1 to 10.** Review text is optional.
- **Unknown body fields are ignored**, not rejected: they are dropped before the request reaches the service (so sending `role` on register or `createdBy` on a movie has no effect).
- **Passwords are 8 characters to 72 bytes**, because bcrypt ignores anything after 72 bytes.
- **A role is stored in the JWT**, so a role change takes effect at the user's next login. A deleted user's token can't add movies or reviews (401), but until it expires it can still edit or delete the movies they added.
- **Registration always creates a `user`.** Only an admin can change a role (`PATCH /api/users/:id`). The first admin is created by `npm run seed`.

## Endpoints

```
POST   /api/auth/register      POST /api/auth/login      GET /api/auth/me         DELETE /api/auth/me
GET    /api/movies             POST /api/movies
GET    /api/movies/:id         PATCH /api/movies/:id     DELETE /api/movies/:id
GET    /api/movies/:movieId/reviews                      POST /api/movies/:movieId/reviews
GET    /api/reviews            GET /api/reviews/:id      PATCH /api/reviews/:id   DELETE /api/reviews/:id
POST   /api/questions
GET    /api/users  (admin)     GET /api/users/:id        PATCH /api/users/:id     DELETE /api/users/:id
```
