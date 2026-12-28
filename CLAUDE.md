# Movie Reviews (assignment 2: review analysis with an LLM)

REST API from assignment 1 (tag `A-1`), now extended with automatic analysis of reviews.
The brief is `a2-brief.docx`, our spec and decisions are in `SPEC.md`. Read both before you write code.
The brief is not in git (`*.docx` is ignored). If it is missing, ask.
If anything disagrees, the brief wins, then `SPEC.md`. Say where they differ.

## Stack

- Node, Express 5, TypeScript, Mongoose, zod 4, JWT, Swagger. Tests: Vitest, supertest, mongodb-memory-server.
- The model runs locally in Ollama. Call it with `fetch`: no SDK, no LangChain, no queue library.

## Commands

- `npm run dev`
- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:coverage`, `npm run build`: what CI runs
- `npm run test:atlas`: all tests on Atlas, in temporary databases
- `npm run eval`: compares the analyzers on the labelled reviews (from stage 5; the LLM versions need Ollama)

## Architecture

- `src/core` is generic and knows nothing about movies. `src/modules` holds the resources: model, schemas (zod), service, routes.
- Routes and controllers handle HTTP, services hold the rules, repositories are the only code that talks to Mongoose.
- `src/container.ts` creates everything and passes dependencies in. Tests replace the LLM there.
- All analyzers implement the same `ReviewAnalyzer` interface. `ANALYZER` in the environment picks one: nothing else in the code asks which one is running.
- Analyzers know nothing about the database or HTTP. Only `OllamaClient` knows about Ollama.
- The model's answer is untrusted input: parse it with zod before using it.
- Compute in code whatever code can compute. The model only reads text.
- Saving a review never waits for the analysis and never fails because of it.

## Tests

- Every change comes with tests. They never call a real model: use a fake `LlmClient`.
- Evals are separate from tests: they need Ollama and are not part of CI.
- Never use a review from the eval dataset as an example in a prompt.
- Never change a label to make a version look better. Labels are decided by us, by reading the review.

## Never

- push to `main`: it is protected, everything goes through a PR
- move the tag `A-1`: it marks what was submitted
- Docker
- secrets or connection strings in git, output or logs
- libraries or features that are not in `SPEC.md`

## How to work

- Work on one task at a time, each on its own branch with its own PR. Before starting, fetch and check that the other partner has not already pushed it.
- **Before writing code, show how you are going to implement the task, and wait for our approval.**
- Keep it simple: we must be able to explain every line. Prefer the shorter solution, and add nothing "for later".
- Code, comments, README and commits are in English. Talk to us in Hebrew.
- When done, list the files you changed, and say what you ran and what you did not.
- Numbers in the report come only from a real `npm run eval` run.
- When unsure, ask. Do not guess.
