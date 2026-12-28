# Assignment 2: review analysis

Goal: when a review is saved or changed, analyze its text and store the result. Build this in several ways, measure them, and choose one.

## Must have

1. **Aspects:** acting, plot, directing, cinematography and music. Each is `positive`, `negative`, `mixed` or `not_mentioned`, with a supporting quote from the review.
2. **Spoiler:** whether the review reveals an important plot detail, with a one-sentence reason.
3. **Mismatch:** whether the rating contradicts the text.
4. **Movie details** show a summary of the aspects over all its reviews, e.g. acting: 14 positive, 3 negative.
5. A review is saved even when the model is down or returns an invalid answer.
6. **Versions behind one interface,** switched by a setting only:
   - A `rules`: keywords in code, no LLM
   - B `llm-basic`: one call, schema, no examples
   - C `llm-improved`: the same call plus examples (few-shot)
7. A local model in Ollama behind a replaceable LLM client, structured output by schema, answer checked with zod.
8. Unit, integration and API tests without a real model, and evals with one.
9. A comparison report of up to 3 pages: one table of all versions and metrics, failure analysis, decision.

## Decisions (the brief left these open)

| Question                               | Decision                                                                                                                                                                              | Why                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| When does the analysis run?            | In the background, after the review is saved                                                                                                                                          | A local model takes seconds, and the writer should not wait or get an error                      |
| How?                                   | One at a time, in memory                                                                                                                                                              | One GPU; no extra library or service                                                             |
| Server stopped, or the model was down? | On start, analyze every review with text that has no finished analysis                                                                                                                | One rule also covers reviews from assignment 1                                                   |
| Review edited?                         | The old analysis is removed and a new one runs. A result is stored only if the rating and text are still the ones that were analyzed                                                  | An old result never appears next to a new text                                                   |
| Computed in code                       | Mismatch, checking the quotes, the movie summary                                                                                                                                      | Exact, free and easy to test                                                                     |
| Read by the model                      | Aspects with quotes, spoiler with reason, overall sentiment of the text                                                                                                               | Needs understanding of language                                                                  |
| Mismatch rule (1-10 scale)             | Negative text with a rating of 5 or more, or positive text with 5 or less. Mixed or neutral text never mismatches                                                                     | Follows the brief's example: a 5 for a review that is all complaints                             |
| Quote not found in the text?           | That aspect becomes `not_mentioned`                                                                                                                                                   | A claim without evidence is not shown                                                            |
| Invalid answer or timeout?             | Status `failed`, no retry                                                                                                                                                             | At temperature 0 the same question gives nearly the same answer                                  |
| What does the user see?                | `analysis.status`: `none` (no text), `pending`, `done`, `failed`. Results only when `done`                                                                                            | A missing analysis is never confused with "nothing found"                                        |
| Movie summary                          | Stored on the movie and recalculated together with `avgRating`                                                                                                                        | Reuses the existing safe calculation                                                             |
| Language                               | Reviews in English                                                                                                                                                                    | Small local models are weaker in Hebrew, and the rules need word lists                           |
| Model                                  | `gemma3:4b`, temperature 0                                                                                                                                                            | Should fit a 6 GB GPU; confirmed in stage 6                                                      |
| Dataset                                | 40 reviews labelled by us: 10 for improving the prompt, 30 only for the final results                                                                                                 | Measuring on the reviews used for tuning would flatter version C                                 |
| Hard cases in the dataset              | Very short and very long reviews, irony, negation, and a review that tries to give the model instructions                                                                             | Average reviews alone would hide the failures (lecture 04)                                       |
| Model answers vary                     | Each review runs 3 times per version, and we also report how often the 3 answers agree                                                                                                | One run can be luck (lecture 04)                                                                 |
| Pass threshold                         | Written down before the first run with a model; `npm run eval` fails below it                                                                                                         | A threshold chosen after seeing the results proves nothing (lecture 04)                          |
| Metrics                                | Aspect accuracy (all, and only the mentioned ones), precision and recall for spoiler and mismatch, valid answers, real quotes, agreement between runs, time (average and p95), tokens | Checked in code, no LLM as a judge: every answer here has a label to compare with                |
| Eval tool                              | Our own short script, not Promptfoo                                                                                                                                                   | The metrics are a few lines each, we can explain all of them, and there is no new tool to set up |
| Prompt structure                       | Role, task, what to rely on (only the review text), context, output                                                                                                                   | The structure from lecture 03; B and C differ only in the examples                               |
| Answer length                          | Limited with `num_predict`                                                                                                                                                            | A model that keeps writing cannot block the queue                                                |

## Out of scope

A user interface, cloud models, fine-tuning, a job queue service, reanalyzing old reviews when the setting changes.

## Done when

- Changing `ANALYZER` is enough to switch versions.
- With Ollama stopped, reviews can still be added and edited.
- All tests pass without Ollama, and `npm run eval` produces the table in the report.
- We can both explain every line.
