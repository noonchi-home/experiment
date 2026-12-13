# Sources and what is ours

This project is not the authors' official implementation. It is a separate Python implementation written with reference to the paper we were given and public material.

- Paper: Dohyun Lee, Minho Park, Jeonghoon Park, Dongyoon Hwang, Junha Hyung, Sungwon Hwang, Byungkun Lee, Jaegul Choo (KAIST AI), **An Agentic Framework for Proactive Robots with Procedural Assistance Memory**, arXiv:2610.21211v1. https://arxiv.org/abs/2610.21211
- Authors' repository: [the authors' public repository](https://github.com/DAVIAN-Robotics/PAM) · project page: https://DAVIAN-Robotics.github.io/PAM
- Citation (BibTeX): [`references/pam.bib`](references/pam.bib)
- "Self-reflection FSM" is the name we use for our re-implementation of the paper's method (PAM, Procedural Assistance Memory).
- Repository version reviewed: `656a63ef4607177dd3b404042086486531a573f4`
- SHA-256 of the PDF we were given and reviewed: `1fe0e4954d4fefaffb1e9d1619a2e52e1918b2872ca789485ec437e95f82a364`
- The seven prompts in `prompts/paper/` were transcribed from Appendices E and F of the paper. Their source, section and hash are in `prompts/source_map.json`. We do not present this wording as our own work.
- `reflect_fsm/`, the checking tools, the tests and the morning scenario settings were implemented in this project.
- The 3D images of `experiments/breakfast_2026-10-25/` were generated with this project's Blender script. The API responses are real experiment records, not a guarantee of model performance.

The original paper PDF, a full copy of the authors' repository with its figures and videos, copies of past documents, and the local presentation HTML are left out of Git by default. They are kept locally in `papers/`, `reference/` and `presentation/`. In particular, the presentation HTML embeds figures from the original paper.

In the authors' repository as archived for this review, there was no LICENSE file at the root. We have not attached MIT or any other license to outside material, and this file does not grant any right to redistribute. The license for publishing our code must be decided separately.
