# NeoExam answer-sheet evaluation performance report

## Result and measurement limits

The answer-evaluation flow now acknowledges validated submissions as bounded,
owner-scoped background jobs. It records server timings on each job:

- `imageValidation`
- `requestPreparation`
- `queueWait`
- `modelEvaluation`
- `reconciliation`
- `persistence`
- `totalWorker`
- `requestToResult` (or `requestToFailure`; starts after JSON body parsing and middleware)

No live Gemini key or Firebase service credentials were available in this
workspace. Consequently, no representative upload-to-result benchmark, model
quality comparison, token count, production failure rate, or before/after
average can be reported truthfully. The local paper unit suite exercises
validation, marks reconciliation, ownership, idempotency primitives, and bounded
queue behavior; it is not an AI latency benchmark.

| Measure | Before | After | Evidence |
| --- | --- | --- | --- |
| Average upload-to-result | Not measured | Not measured | Requires representative Gemini + Firestore runs |
| Upload-to-acknowledgement | Blocked by complete evaluation | Job ID returned after validation and job persistence | Route behavior; production timing still unmeasured |
| Gemini requests | Normally one; transient 5xx can retry/fallback | Same policy; one combined multimodal call retained | No split/batch expansion |
| AI token usage | Provider usage captured on synchronous response | Worker usage recorded and user token reservation settled after work | Runtime metrics available in AI usage events |
| Evaluation accuracy | Existing reconciliation tests | Existing reconciliation retained; no real handwriting comparison run | Tests cover partial, incorrect, unanswered, unreadable, and unknown-ID cases |

## Pipeline audit

1. The browser reads selected files and sends base64 JSON. The server accepts a
   request body up to 24 MB.
2. The route authenticates the owner, loads the question paper, validates image
   signatures/page order/size, and checks for a saved evaluation.
3. Before this change, the route built one prompt containing the whole paper,
   attached all page images, called Gemini, parsed and reconciled the response,
   wrote Firestore, and only then replied to the student. The upload request
   therefore waited on provider inference and persistence.
4. Gemini performs handwriting extraction and grading together in that one
   request. There is no independent OCR stage, repeated per-question model
   request, or safe per-question result to resume after a failed all-paper call.
5. A transient provider 5xx may cause one delayed retry on the primary model
   and then one fallback-model attempt. This existing resilience behavior was
   retained.
6. Results are saved in `paper_evaluations`; question IDs and totals are
   reconciled server-side. A Firestore evaluation write failure now fails the
   job instead of returning an apparent successful result.

## Changes made

- Added a bounded in-process evaluation queue (two workers and four waiting
  jobs by default; configurable with `PAPER_EVAL_WORKERS` and
  `PAPER_EVAL_MAX_QUEUED`). No external queue or new dependency was added.
- The upload endpoint returns a job ID after validation and persisted job
  metadata. An authenticated status endpoint reports backend stages, failure,
  timings, and the final result. Firestore transaction claims and deterministic
  owner/paper job IDs prevent duplicate evaluation across request retries.
- Successful paper evaluations are returned from storage on repeat submission;
  failed jobs can be retried by resubmitting pages. A stale job is marked
  interrupted after the configured 15-minute default and can be retried.
- Job status is owner-checked along with the underlying paper. Job metadata
  remains backend-only under existing deny-by-default Firestore rules.
- The frontend polls with a 0.9-second initial interval and bounded exponential
  backoff to five seconds, preserves the job ID in `sessionStorage`, and
  restores progress for a reopened paper. It exposes a retry path for failures.
- Large or high-resolution browser images are conditionally resized to a
  3000-pixel maximum edge and JPEG quality 0.94. The optimized payload is used
  only if it is at least 10% smaller; otherwise the original bytes are sent.
  Original files remain available for history and preview.
- Evaluation now uses the existing handwriting-specific model setting. Its
  default remains the previously effective vision model; no faster model was
  selected without representative quality evidence.
- The grading prompt was compacted and question JSON is minified. The single
  combined question-and-pages request, low temperature, strict JSON output,
  unreadable-answer review behavior, partial marking, and server-side marks
  reconciliation remain in place.

## Slow stages and expected effect

- Gemini inference remains the dominant unverified stage and has not been
  artificially shortened. A completed evaluation still waits for the same
  multimodal grading call.
- Conditional image sizing can reduce upload bytes, JSON parsing work, and image
  payload transfer for large source photos while retaining original files.
- The asynchronous contract removes provider latency from the initial HTTP
  response and lets the student leave and return. It does not by itself prove a
  lower total upload-to-result time.
- Firestore job status writes and polling add some persistence/read work. Poll
  backoff bounds the frequency; no tight polling loop is used.

## Reliability and remaining limits

- Job metadata is stored in Firestore when configured; uploaded image bytes are
  intentionally not written to Firestore. Work runs in the current Node process.
  If that process stops mid-evaluation, the job is eventually marked
  interrupted and the student must re-upload to retry.
- The queue limit is per server process, not a global distributed concurrency
  limit. A deployment with multiple instances should set a low per-instance
  worker count and monitor Gemini quotas; a durable shared worker queue would be
  needed for guaranteed cross-instance scheduling and automatic recovery.
- The extraction and grading work is intentionally not split into parallel
  model calls: the present single multimodal call has shared page/question
  matching context, and no representative quality benchmark justifies more
  requests or a model switch.
- Run short/medium/long and unclear-handwriting tests against the configured
  live model and Firebase deployment before claiming a numerical speedup or
  academic-quality equivalence. Compare recorded stage timings and provider
  token metrics across the same test corpus.
