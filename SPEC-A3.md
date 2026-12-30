# Assignment 3: questions and answers about movies (RAG)

**Draft, until both of us approve it.** Assignment 2 is in [SPEC.md](SPEC.md).

Goal: a user asks a free question, and the system answers from the movies and reviews in the database, with its sources. Build this in five versions that differ only in how they search, and measure what each change adds.

## Must have

1. **An answer with sources:** the ids of the movies or reviews it is based on. When the database does not have enough information, say so.
2. **The search follows the data:** adding, editing or deleting a movie or a review changes the search too.
3. **Data:** at least 50 movies, 500 reviews, and 10 movies with a text of 800 words or more. A script loads it, and we name the source.
4. **Five versions behind one interface,** with the same answer model. B to E also share the prompt and the token budget of the context:
   - A `none`: no search, the question goes straight to the model
   - B `keyword`: search by words
   - C `movie-vector`: one embedding for a movie with all its reviews
   - D `chunk-vector`: an embedding for each review and each chunk of a long text, with metadata of the movie
   - E `improved`: D with one or two improvements, chosen by the failures of D. If there are two, each is also measured alone
5. The retriever and the generator are separate components. The embedding model and the language model run in Ollama.
6. **Eval:** at least 25 questions, at least 5 of each type: exact name, meaning in other words, several movies or content with year or genre, and no answer in the database. One script runs everything and saves the results to a file.
7. **Metrics:** Precision@5 and Recall@5 by movie (B to E), faithfulness (B to E), correctness, how often the system admits that it has no answer, time, tokens, number of vectors, time to build the index.
8. If a model judges the answers, we compare it with our own judgement on at least 10 answers.
9. Show what happens when a review contains instructions for the model.
10. Unit, integration and API tests without a real model. Swagger is up to date.
11. **A report:** hypothesis (committed before the measurement), results in general and by question type, three wrong answers, design decisions, and the decision, also for a million reviews.

## Decisions the brief left open

| Question                                           | Decision                                                                                                         | Why                                                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Text too long for the embedding model?             | Split into chunks. We send `truncate: false`, so a text that is still too long is an error                       | By default Ollama cuts a long text without telling, and part of it would be missing from the search         |
| One vector for a movie with a lot of text (C)?     | The vector is the average of the vectors of its parts, normalized                                                | Nothing is left out. It also shows the weakness of C: many opinions become one blurred point                |
| Is the movie title inside each chunk?              | Yes, with the year, before the text                                                                              | "The acting was weak" does not say which movie it is about                                                  |
| When are embeddings calculated again?              | When the text changes, or the title or year inside it. A change of rating only does not need it                  | Only what the vector is made of matters                                                                     |
| A question in Hebrew?                              | The model translates it to English before the search, in the same way in all versions, and answers in Hebrew     | The reviews are in English, and search by words cannot find anything in another language                    |
| Vector search in code or a vector index?           | In our own code, comparing with every vector (brute force, cosine)                                               | Exact, a few lines, and fast for about 600 vectors. The report explains what changes with a million reviews |
| Chunk size, overlap, threshold, number of results? | Chunk size and threshold are chosen by an experiment on the improvement questions. Start: 200 words, 15% overlap | Lecture 06: no size is best for everything, so measure. Overlap of 10-20% is its advice                     |

## Decisions about what the brief does not mention

| Question                            | Decision                                                                                                                                                                  | Why                                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Which data?                         | Real movies. The reviews and the long texts are written with an AI tool, and the README says so                                                                           | We know what each text says, so we can label the questions. With real movies, version A has something to know by itself                |
| Where is the long text?             | In `description`. Its limit grows from 5000 to 20000 characters                                                                                                           | 800 words may not fit today, and no new field is needed                                                                                |
| How is the data loaded?             | `npm run load-data`, only into an empty database                                                                                                                          | It can never delete or mix with real data                                                                                              |
| Analysis of the 500 loaded reviews? | The script analyzes them with `rules`                                                                                                                                     | Otherwise the server would send all 500 to the model when it starts                                                                    |
| Embedding model                     | `nomic-embed-text`, with `search_document: ` and `search_query: ` before the text                                                                                         | The model of lecture 05, small, and the text is always in English                                                                      |
| Answer model                        | `gemma3:4b`, temperature 0, as in assignment 2                                                                                                                            | Already installed and measured, and it fits a 6 GB GPU                                                                                 |
| What does B search?                 | The same units as D (reviews and chunks), with BM25 in our own code                                                                                                       | The only difference between B and D is how they compare, by words or by meaning                                                        |
| How much context?                   | About 2000 tokens, the same for B to E, estimated as characters / 4. In C it is divided equally between the movies found. We set the context size of the model explicitly | The brief asks for the same budget. If the context does not fit, the model silently loses part of it                                   |
| Where are the vectors?              | In their own MongoDB collection, with the id of the movie or review and the name of the embedding model                                                                   | Vectors of different models cannot be compared, so changing the model means building again                                             |
| When is the search updated?         | In the background, as the analysis is. The old text leaves the search immediately, and missing vectors are added when the server starts                                   | Saving never waits for the model or fails because of it, and deleted text never appears in an answer                                   |
| Nothing passes the threshold?       | Answer that there is no information, without calling the model                                                                                                            | Nothing to base an answer on. B needs a threshold of its own, because its scores are on another scale                                  |
| Invented sources?                   | The code keeps only ids that were in the context. An answer left without sources becomes "no information"                                                                 | The answer of the model is untrusted input. In A the list is always empty                                                              |
| Instructions inside a review?       | The context is marked as data, not as instructions, and the model has no permissions or tools. A few such reviews are in the data                                         | Reviews are untrusted input (lecture 06)                                                                                               |
| Who can ask?                        | Logged-in users, with a rate limit                                                                                                                                        | Every question keeps the model busy                                                                                                    |
| Follow-up questions?                | No. Each question stands alone                                                                                                                                            | The brief asks for questions and answers, not for a chat                                                                               |
| How to switch versions?             | One setting, `RETRIEVER`                                                                                                                                                  | The same as `ANALYZER`                                                                                                                 |
| Ollama is down?                     | Status 503 with a clear message. Movies and reviews still work                                                                                                            | The user should not get an empty or invented answer                                                                                    |
| Several chunks of one movie?        | The metrics count each movie once, in the order found, up to 5                                                                                                            | The versions return different units, and the brief compares them by movie                                                              |
| Fewer than 5 relevant movies?       | Precision@5 still divides by 5, and the report explains that 100% is then impossible                                                                                      | The standard definition, the same for all versions                                                                                     |
| Questions without an answer?        | Not part of Precision and Recall. We only check whether the system admitted it                                                                                            | They have no relevant movies                                                                                                           |
| Which questions?                    | 35: 10 for improving, 25 only for the final results, with at least 5 of each type in the 25                                                                               | As in assignment 2: measuring on the questions used for tuning would flatter our own version                                           |
| Choosing the improvement in E       | By the failures of D on the 10 improvement questions, before the final run                                                                                                | Otherwise we would be fitting E to the test                                                                                            |
| Judge                               | `gemma3:4b` judges faithfulness and correctness. We judge 10 answers or more without seeing its answer first, and report the agreement                                    | A small model that judges itself can be wrong, so the check matters. If we agree on fewer than 8 of 10, we judge the answers ourselves |

## Still to confirm

1. Real movies with reviews written by an AI tool, or a public dataset?
2. Hebrew: translate, or support only English?
3. Only logged-in users, or everyone?

## Stages

| #   | What                                                                                       | Who (proposal)                   | Needs |
| --- | ------------------------------------------------------------------------------------------ | -------------------------------- | ----- |
| 1   | This document                                                                              | Both                             |       |
| 2   | The data and the script that loads it                                                      | Roei                             | 1     |
| 3   | The shared base (embedding client, interfaces, generator, endpoint, Swagger) and version A | Ron                              | 1     |
| 4   | The questions, the metrics and the eval script                                             | Roei                             | 2, 3  |
| 5   | Version B                                                                                  | Ron                              | 3     |
| 6   | Versions C and D, and keeping the search up to date                                        | Ron                              | 5     |
| 7   | Hypothesis, chunk experiment, version E, final measurement                                 | Roei, measured on Ron's computer | 4, 6  |
| 8   | Report, video, tag `A-3`, submission                                                       | Both                             | 7     |

## Out of scope

A user interface, cloud models, a vector database, a conversation, fine-tuning.
