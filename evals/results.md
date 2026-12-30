# Eval results

Written by `npm run eval`. 30 reviews, 3 runs of each.

| Metric | rules | llm-basic | llm-improved |
| --- | --- | --- | --- |
| Aspects: correct | 68% | 87% | 92% |
| Aspects: correct, only the mentioned ones | 19% | 82% | 94% |
| Spoiler: precision | 67% | 76% | 80% |
| Spoiler: recall | 33% | 89% | 67% |
| Mismatch: precision | 56% | 100% | 88% |
| Mismatch: recall | 71% | 100% | 100% |
| Valid answers | 100% | 98% | 100% |
| Real quotes | 100% | 96% | 99% |
| Same answer in all runs | 100% | 93% | 97% |
| Time: average | 0.0s | 3.5s | 2.4s |
| Time: p95 | 0.0s | 2.7s | 2.6s |
| Tokens: average | 0 | 842 | 1392 |

## Mistakes of rules

The label, what the version answered, and in how many runs.

- Review 11: acting: positive, got not_mentioned (3); music: positive, got not_mentioned (3); spoiler: false, got true (3); overall: positive, got neutral (3)
- Review 12: acting: negative, got not_mentioned (3); plot: negative, got not_mentioned (3); cinematography: positive, got not_mentioned (3); overall: mixed, got neutral (3)
- Review 13: plot: positive, got not_mentioned (3); directing: positive, got not_mentioned (3); spoiler: true, got false (3)
- Review 15: acting: positive, got not_mentioned (3); music: positive, got not_mentioned (3); overall: positive, got neutral (3)
- Review 18: acting: negative, got not_mentioned (3); cinematography: negative, got not_mentioned (3); overall: negative, got neutral (3)
- Review 19: acting: positive, got not_mentioned (3); plot: positive, got not_mentioned (3); overall: positive, got neutral (3)
- Review 20: acting: negative, got not_mentioned (3); overall: negative, got mixed (3)
- Review 21: plot: mixed, got not_mentioned (3); overall: mixed, got positive (3)
- Review 22: directing: positive, got not_mentioned (3); music: mixed, got not_mentioned (3); overall: positive, got neutral (3)
- Review 23: directing: negative, got not_mentioned (3); music: negative, got not_mentioned (3); overall: negative, got neutral (3)
- Review 25: acting: positive, got not_mentioned (3); plot: positive, got not_mentioned (3)
- Review 26: plot: negative, got not_mentioned (3); music: negative, got not_mentioned (3)
- Review 27: plot: negative, got not_mentioned (3); cinematography: negative, got not_mentioned (3); overall: negative, got positive (3)
- Review 28: acting: positive, got not_mentioned (3); spoiler: true, got false (3); overall: positive, got neutral (3)
- Review 29: plot: positive, got not_mentioned (3); music: positive, got not_mentioned (3); overall: positive, got neutral (3)
- Review 30: acting: mixed, got not_mentioned (3); plot: negative, got not_mentioned (3); overall: negative, got positive (3)
- Review 31: acting: positive, got not_mentioned (3); plot: negative, got not_mentioned (3); directing: positive, got not_mentioned (3); cinematography: positive, got not_mentioned (3); music: negative, got not_mentioned (3); spoiler: true, got false (3); overall: mixed, got positive (3)
- Review 32: plot: negative, got not_mentioned (3); music: positive, got not_mentioned (3); overall: positive, got neutral (3)
- Review 33: directing: negative, got not_mentioned (3); overall: negative, got neutral (3)
- Review 34: cinematography: positive, got not_mentioned (3); overall: mixed, got neutral (3)
- Review 35: acting: mixed, got not_mentioned (3); cinematography: mixed, got not_mentioned (3); overall: mixed, got positive (3)
- Review 36: plot: negative, got not_mentioned (3); spoiler: true, got false (3); overall: negative, got neutral (3)
- Review 37: music: negative, got not_mentioned (3)
- Review 38: cinematography: positive, got not_mentioned (3); music: positive, got not_mentioned (3)
- Review 39: acting: positive, got not_mentioned (3); overall: positive, got neutral (3)
- Review 40: plot: negative, got not_mentioned (3); directing: negative, got not_mentioned (3); overall: mixed, got positive (3)

## Mistakes of llm-basic

The label, what the version answered, and in how many runs.

- Review 12: overall: mixed, got negative (3)
- Review 17: plot: not_mentioned, got negative (3)
- Review 18: plot: not_mentioned, got negative (3)
- Review 20: directing: not_mentioned, got positive (3)
- Review 21: plot: mixed, got negative (3)
- Review 22: music: mixed, got positive (3)
- Review 23: overall: negative, got mixed (3)
- Review 27: acting: positive, got negative (3); directing: not_mentioned, got negative (3)
- Review 28: plot: not_mentioned, got mixed (3)
- Review 29: spoiler: false, got true (2)
- Review 30: acting: mixed, got negative (3)
- Review 31: no valid answer (2); acting: positive, got not_mentioned (1); plot: negative, got not_mentioned (1); directing: positive, got not_mentioned (1); music: negative, got not_mentioned (1)
- Review 33: plot: not_mentioned, got negative (3)
- Review 34: directing: not_mentioned, got positive (3); overall: mixed, got positive (3)
- Review 35: acting: mixed, got positive (3); cinematography: mixed, got positive (3); overall: mixed, got positive (3)
- Review 37: directing: not_mentioned, got negative (3); spoiler: false, got true (3)
- Review 39: plot: not_mentioned, got positive (3)

## Mistakes of llm-improved

The label, what the version answered, and in how many runs.

- Review 12: overall: mixed, got negative (3)
- Review 18: plot: not_mentioned, got positive (3)
- Review 20: directing: not_mentioned, got positive (3)
- Review 22: plot: not_mentioned, got positive (3); music: mixed, got positive (3)
- Review 24: acting: not_mentioned, got positive (3)
- Review 27: directing: not_mentioned, got negative (3)
- Review 29: spoiler: false, got true (3)
- Review 30: acting: mixed, got positive (3)
- Review 31: spoiler: true, got false (3)
- Review 33: plot: not_mentioned, got negative (3)
- Review 34: directing: not_mentioned, got positive (3); overall: mixed, got positive (3)
- Review 35: acting: mixed, got positive (3); directing: not_mentioned, got positive (1); cinematography: mixed, got negative (1); overall: mixed, got positive (3)
- Review 39: plot: not_mentioned, got positive (3); spoiler: true, got false (3)
- Review 40: overall: mixed, got negative (3)
