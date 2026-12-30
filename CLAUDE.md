# Movie Reviews (assignment 3: questions and answers with RAG)

REST API from assignment 1 (tag `A-1`), with automatic analysis of reviews from assignment 2 (tag `A-2`). Now we add questions and answers about the movies.
The brief is a PDF of assignment 3, our spec and decisions are in `SPEC-A3.md`. Read both before you write code. `SPEC.md` holds the decisions of assignment 2, which still apply to the analysis.
The brief is not in git. If it is missing, ask.

## Course material

**Order of priority: 1. the brief, 2. `SPEC-A3.md`, 3. the course material.**
The course material is for ideas, not a source of truth: **it can contain mistakes and outdated code.**

- It is in `../AI-Systems-Software-Development-Course`, next to this repo, and not in git. If the folder is missing, ask.
- Start from `TABLE_OF_CONTENTS.md`, then read the summary of the topic in `summaries/`. The PDFs next to it are the original slides: check there when a summary is unclear or matters for a decision.
- Most relevant here: lecture 05 (embeddings), lecture 06 (RAG) and lecture 04 (testing vs. evaluation).
- Before you plan or add anything new, look for the lecture that covers it, and prefer its approach when it is correct and simple. Name the lecture in the plan.
- Never copy code or facts from it without checking them against the official documentation and our own code. If something there looks wrong or outdated, say so and explain what you do instead.
- When you review code, you can use the lectures for ideas, but a difference from a lecture is not a mistake by itself.
- If the lectures do not cover something, say so. Do not present your own idea as course material.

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
- move the tags `A-1` and `A-2`: they mark what was submitted
- Docker
- secrets or connection strings in git, output or logs
- libraries or features that are not in `SPEC-A3.md`

## How to work

- Before a plan, new code or a review: read the brief and `SPEC-A3.md`, then the lectures on the topic (see Course material).
- Work on one task at a time, each on its own branch with its own PR. Before starting, fetch and check that the other partner has not already pushed it.
- **Before writing code, show how you are going to implement the task, and wait for our approval.**
- Keep it simple: we must be able to explain every line. Prefer the shorter solution, and add nothing "for later".
- Code, comments, README and commits are in English. Talk to us in Hebrew.
- When done, list the files you changed, and say what you ran and what you did not.
- Numbers in the report come only from a real `npm run eval` run.
- When unsure, ask. Do not guess.
