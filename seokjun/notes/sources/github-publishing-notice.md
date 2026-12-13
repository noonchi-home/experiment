# What goes on GitHub and how to reproduce it

The checked public scope is a research implementation and limited real results. It is not presented as the original authors' official program, a complete reproduction of the paper's performance, or completed 5-day learning.

## Included

- `reflect_fsm/`: photo preparation, prompts, API, format checks, per-date memory storage
- `prompts/`, `config/`: transcriptions of the original texts and their sources, public connection settings (no keys)
- `scenarios/breakfast/`: the current memory starting at the table; `scenarios/morning/`: past settings kept for reference
- `tests/`, `tools/`: tools for checks, runs and synthetic generation
- `experiments/breakfast_2026-10-25/`: 20 original photos, a relative-path list, the memory at run time, two real responses and their evidence
- README, source documents, the paper fidelity check report
- `docs/research/`, `docs/presentations/`: separately reviewed research direction documents and Markdown presentation material. They state that they are proposals before implementation and effect checks; the spoken script is not included

## Excluded by default

`.venv/`, `tmp/`, `artifacts/`, `records/`, `data/`, `reference/`, `papers/`, `presentation/`, `.env*`, key files and caches. HTML containing the original figures is not uploaded automatically with ordinary experiment code. All past material is kept locally. For the sources of the original prompts, see THIRD_PARTY.md.

A public copy can only be made in a new folder. Existing folders are not overwritten.

```powershell
python tools/prepare_github_snapshot.py --output publish/reflect_fsm_breakfast_reviewed
```

This command **does not create a Git repository, commit or upload to GitHub.** `snapshot_manifest.json` is a list of files and SHA-256 hashes. The new remote repository name, public scope and code licence are decided at the upload step.

## Checking that it runs in another folder

1. In the copy's root, create a Python 3.11+ environment and run `pip install -e '.[dev]'`.
2. `python tools/verify_saved_evidence.py` rebuilds the model requests from the included original photos and compares them with the original responses and results. No API calls or charges.
3. `python tools/run_breakfast_checks.py --dataset experiments/breakfast_2026-10-25 --output artifacts/prepared` prepares new input with the current initial memory. Also no API calls.
4. A real rerun sets the key in an environment variable and uses a new output path and `--execute`. Results may differ from before.
5. Comparison with the original text and the full automatic checks run after putting the reviewed PDF separately at `papers/2610.21211v1.pdf`, with `python tools/extract_paper_prompts.py --check` and `python -m unittest discover -s tests -v`.

Git line-ending conversion is managed with `.gitattributes` so that the recorded hashes of responses, photos and prompts do not change. Real response files must not be reformatted or edited and then called originals. The success and failure judgements in the public examples are also kept separate from the model input.

The full 3D records are generated separately with Blender 4.2 and `tools/render_morning_3d.py`. The two included scenes alone cannot run reflection over 200 time points. Tools that regenerate past reflection reports and presentations need the full local material, so it is not claimed that they run from the minimal public copy alone.
