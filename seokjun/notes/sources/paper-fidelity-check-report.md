# Paper fidelity check before GitHub release

Reviewed: 2026-10-25. The references are the provided PDF `2610.21211v1` and the authors' repository at the fixed version `656a63ef4607177dd3b404042086486531a573f4`. This does not mean the whole latest remote repository was reviewed.

## Conclusion

**It is a scenario-changed implementation that reflects the reflect FSM's core judgement and memory update structure. It is not a same-condition reproduction of the original paper's full experiments or a reproduction of its performance.** The public name was set as "Breakfast action judgement experiment based on the reflect FSM".

The 7 original prompts and the core of the input and memory structures were confirmed. The real model still fails in the scene where milk is already there. This failure was not changed to a manual answer or hidden. It can be released as research code and limited observation results; there is no ground to claim general accuracy or achievement of the paper's performance.

## Comparison results

| Requirement · paper location | Code · material | Verdict and scope |
|---|---|---|
| §3.1, A.2: 5 time points over the last 8 seconds, 2-second spacing | `reflect_fsm/observations.py::select_predictor_window`, `reflect_fsm/messages.py` | matches. Error if an exact time is missing; not filled by duplicating photos |
| A.2: left and right cameras joined horizontally, wrist camera excluded | `compose_observations` | matches. Original RGB size kept. The difference of 3D synthetic material instead of real cameras is separate |
| A.2: Qwen3.5-27B, temperature 0.3, judgement thinking OFF / reflection ON | `config/paper.json`, `reflect_fsm/openrouter.py` | request settings match. Actual response model name and Alibaba provider confirmed. Sameness of the original authors' weight revision, quantisation and preprocessing unconfirmed |
| §3.2: the VLM refers to the whole FSM | `build_predictor_messages` | matches. No manual FSM interpreter fixing the current state, no separate action conditionals |
| Appendix E: observation, short reasoning, action number, -1 to wait | `reflect_fsm/contracts.py`, `reflect_fsm/inference.py` | structure matches. Errors and truncated responses are not turned into waiting |
| Appendix F: `initial_state`, `states`, `rules`, `next` | `validate_memory` | structure matches. Checks a single start state and existing transition targets. Correctness of natural-language meaning is separate |
| F.3: initial creation has no existing memory, summary or feedback | `build_reflector_messages(operation='build')` | input contract implemented and tested. The current experiment's initial habits are provided manually, so initial creation performance is unchecked |
| F.4: update from existing memory, photos, action summary and optional feedback | `build_reflector_messages(operation='update')` | implemented and tested. Evidence of a past real update over 100 time points confirmed |
| F.3–F.4: based on real object moves, no signals of manipulating the same object, signals that remain after help | `prompts/paper/reflector_*.txt` | original guidance kept. No automatic guarantee that the model always follows all semantic constraints |
| F.4: don't delete rules for not being observed, feedback first | the same original prompts | kept. Guidance-based generation; no independent reward optimisation or learning formula added |
| §3.3: memory fixed for the day, applied the next day | `reflect_fsm/memory_store.py` | implemented and tested. Byte match between the real response text and the stored memory, and application on the next virtual date, confirmed |
| A.2: 200 reflection time points chosen evenly | `select_reflector_frames`, default setting | default implementation matches. The actual successful record used an explicit change to 100. The index rounding method is our own decision where the paper does not specify |
| A.2: vLLM serving | OpenRouter, fixed to a single provider | a specified change. Not automatically replaced by another model or provider |
| the original paper's 6 actions, real robot execution by VLA | original list kept in `config/paper_tasks.json`; currently 3 actions and text output | a specified change. The original action space and robot execution success rate are not reproduced |
| judgement every second, automatic daily operation | single-call CLI and per-date experiment tools | always-on 1 Hz scheduler, latency and duplicate execution policy, and automatic nightly scheduler not implemented |
| 5-day comparison, no memory / list / FSM performance, habit transfer, robot comparison | input formats supported | the original paper's full evaluation, Precision/Recall/F1 and latency statistics not reproduced |

The original appendix instructions contain the wording `1 fps`, but the descriptions in A.2 and E state that the supplied photo spacing is 2 seconds. The transcription was not edited; the fact that the actual chosen spacing is kept at 2 seconds was recorded. Leftover printed TeX strings are also kept to match the original.

## Problems found and actions

1. **Mismatch between the current requirement and the run's starting point:** the presentation started from the table, but the initial memory in `scenarios/morning` still had the old wake-up condition. The old original's hash and results were kept, and the current settings were split into `scenarios/breakfast`. The current start state is `meal_preparation`, with four states. The README and the new run tool point to the current settings.
2. **Overstated reproduction scope:** the README's "reproduced as is" wording was fixed. Manual memory, synthetic material, action list and destinations, provider, 100 time points and omitted robot execution are stated.
3. **Results with a failure:** a real rerun with the current initial memory got only one of two scenes right. The failure is included as is in the public example.
4. **Shared path problem:** the old preparation results contain absolute paths of the original computer. No claim is made that they can be reused as is on another computer. The chosen original photos, an observation list with relative paths, a memory copy and the real responses were assembled separately in `experiments/breakfast_2026-10-25/`, and a request reconstruction tool was added.
5. **Git line endings and hashes:** `.gitattributes` blocks automatic conversion of evidence bytes and specifies LF for the transcribed prompts. This prevents original and response hashes from breaking through Git line-ending conversion.
6. **Mixed public targets:** the virtual environment, tool binaries, all past material, logs with personal paths and presentation files embedding the authors' figures were separated as default Git exclusions. `.env.*` and key file extensions are also excluded. No arbitrary licence was attached to external material.

## Checks run

- Automatic tests before the changes: **141 passed**, 81.664 s.
- Automatic tests after the changes: **143 passed**, 76.530 s. The new tests check that the current scenario has no wake-up condition and that the milk and dish rules correspond to the action list.
- Independent comparison with and re-extraction from the PDF: **the 7 prompts in Appendices E and F match**. The PDF SHA-256, regions, full text excluding whitespace and the stored file bytes were checked.
- 7 past real responses: requests rebuilt from the photos and compared with the stored requests; original responses and results match; model name, provider, number of photos and reasoning settings checked. Kept distinct so they are not mistaken for records run with the new four-state initial memory.
- Past reflection over 100 time points: the new memory file **matches byte for byte** the original response `content`. Three pairs of the same photos before and after compared. Not a check with new API calls.
- Current table-start setting: **2 real API calls**. No milk: providing succeeded; milk present: providing was wrong. Total reported cost **$0.001271790**. The reflection API was not rerun this time.
- Public example: the joined PNG and the full request were rebuilt from the original left and right photos and confirmed to match the stored real request. The original response, result, expected action and verdict were compared. Can be rechecked with `python tools/verify_saved_evidence.py`.

The automatic tests are program tests using mock responses, kept distinct from real model performance. The source and material scan uses known API key, GitHub token and private key patterns and is not proof that no secrets exist. Use the public copy rather than zipping the whole work folder.

## Moving and Git checks of the public copy

The public copy's 103 files were added and committed to a temporary local Git repository, then cloned to a different path. All 103 matched their original SHA-256. Git exclusion of eight kinds of paths was confirmed: `.env`, `.env.local`, key files, generated results, records, PDFs, author copies and presentation files. Nothing was committed or uploaded to the real project or GitHub.

In the moved copy, `verify_saved_evidence.py` reconfirmed that requests and original responses match, and `run_breakfast_checks.py` also succeeded in preparing input for the two scenes. This move check makes no API calls. A scan of the public copy's 104 files (including the list file) found no known secret key patterns or absolute Windows user paths. This check description and summary JSON, added afterwards, are reflected in a separate final file list.

## Remaining limits

- Current real checks: two conditions, once each, a single synthetic house. No independent generalisation test or repeated statistics.
- A response misdescribing the milk's location is observed, but the internal cause cannot be pinned to either the vision model or a memory bias.
- Synthetic observations, action summaries and initial habits were designed by people. Not evidence of autonomous habit discovery.
- Creating memory from first-day observation, new reflection on the current four-state memory, and the whole dish-tidying flow were not checked in this real rerun.
- No separate long-term state tracker was added. If the short photo window lacks evidence of the meal ending or leaving, there is no guarantee that the whole memory alone can settle that fact.
- OpenRouter's internal model settings are not proven identical to the paper's vLLM environment. No real success at 200 time points, real-time 1 Hz or robot execution.
- Running the full tests without the original PDF makes the comparison with the original fail. This is not skipped and shown as complete success of original-text verification.

Passing in this report concerns **input construction, preservation of the originals and consistency of execution evidence**. It is not certification that the model judges every scene correctly.
