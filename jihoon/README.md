# Jihun's Research — Connecting Real Devices and Making Planning Less Scripted

## Starting point

In our team project (a home where the LG CLOiD home robot helps people before they ask), I was responsible for connecting real home appliances to the noonchi server. The work started from scenario 1, the living-room TV. The scenario said "turn off the TV through ThinQ", and my first job was to check whether that actually works.

It did not. ThinQ and Matter cannot control a 2012 LG TV, so I built a path that fires infrared to switch the TV and reads Wi-Fi to confirm its power. After the 11/25 meeting with our professor, I moved on to a second question: the way "bring a beer" is split into steps looked fitted to the scenario. I tried to generalize it with the planning structure of EAI. Then I joined the comparison of how the photo AI should describe a scene (free text or an ontology) and checked it on a video.

## Terms to know first

| Term | Meaning |
|---|---|
| NetCast (ROAP) | The Wi-Fi control interface of 2012–2013 LG TVs. It can turn the TV off and answer queries, but cannot turn it on because the Wi-Fi chip is off in standby |
| NEC / IR raw | NEC is the infrared protocol of LG remotes (address 0x04, toggle 0x08, on 0xC4, off 0xC5). For remotes with unknown protocols, the on/off durations are recorded raw and replayed |
| Relay | A laptop at the TV's home that holds the Arduino and the TV's Wi-Fi. The noonchi server calls it over Tailscale |
| EAI | Embodied Agent Interface (Stanford, NeurIPS 2024). A benchmark that grades how well an LLM plans household tasks in four steps. I borrowed its structure, not its scores |
| PDDL / VirtualHome | PDDL is a format that writes each action's preconditions and effects. VirtualHome is the household simulator whose actions EAI wrote in PDDL |
| Ontology (scene graph) | The photo AI answers with words from a fixed vocabulary (posture, cup place, contact) instead of free sentences |
| Free text | The photo AI describes the photo in free sentences, and a second model turns that into the same fields |
| Trigger | The event the judging AI picks from the descriptions, for example "poured into cup" or "sat down" |

## How my thinking developed

### 1. Can the real TV be controlled? — infrared to fire, Wi-Fi to confirm (November 21–24)

- **The problem.** Scenario 1 needs the robot's home to turn a real TV on and off, and to notice when someone turns it on with the remote.
- **What I found.** ThinQ Connect has no TV device type. LG and Samsung TVs appear in Matter as controllers, not as controlled devices. NetCast Wi-Fi can turn the TV off and answer whether it is on, but cannot turn it on. Infrared works in standby but cannot read the state.
- **My thinking.** Fire infrared, then confirm by whether the TV's port answers. A power-on confirmation needs no brightness sensor this way.
- **Built.** A Python relay (Arduino serial, NetCast, port monitor, recorded raw remote signals, HTTP server with a bearer token) and the Arduino sketch. The noonchi side calls it through `src/devices/relay/`. Ran 22 tests against a fake TV and a fake Arduino.
- **What the hardware showed.** The "Uno" board had an LGT8F328 chip and needs its own board settings. The Arduino fired NEC and received a remote signal on 11-24.
- **Status.** Not yet tried on the real TV at my teammate's home.
- Folder: [2026-11-24_lg-tv-infrared-relay](2026-11-24_lg-tv-infrared-relay/). The code is maintained in `noonchi-home/Perception-lab`.

### 2. Can planning stop being scripted? — borrowing EAI's structure (November 25–27)

- **The problem.** The professor said the way "bring a beer" splits into steps looks fitted to the scenario. In noonchi, every scenario has its own task (about 12) and its own check rules, and the beer even has its own code.
- **My thinking.** Do not borrow EAI's scores. Borrow how it structures planning: goal interpretation, step planning, and a precondition-to-effect check before execution. Take the rules from existing research instead of writing them myself (v1 hand-written tables → v2 VirtualHome's PDDL used unchanged, plus 4 actions I added).
- **Experiment.** Build facts from the twin's coordinates in two homes, and grade 22 requests (2 inside the scenario, 19 outside it, 1 guidance) with the same code. An unseen object is kept as "unknown" and the plan must check it before picking it up.
- **Results.**
  - With VirtualHome's rules, auto-repair works across the whole domain. Claude Sonnet 5.5 reached 100% after repair in both prompts.
  - A small model is confused by raw PDDL: Flash-Lite's first plan dropped from 90% (v1 table) to 52%.
  - With the cheapest model (qwen3.7-flash) on 50 EAI tasks, the first plan was 20%, and auto-repair raised it to 84%. After removing my 4 actions it was 14% → 90% (45/50). Telling the model why it was wrong and asking again was worse than auto-repair (70%).
  - The same plans on EAI's own Python simulator: 38 of 42 were executable after repair (our checker: 39). The two checkers agreed on 149 of 168 plans (89%), and mine passed a wrong plan once.
- **Status.** Left as an experiment. It is not in noonchi.
- Folder: [2026-11-25_task-planning-improve](2026-11-25_task-planning-improve/)

### 3. Free text or ontology? — a 2×2 on one video (December 2)

- **The problem.** The server's photo AI answers with a keyword ontology. Does it describe better, or cheaper, than plain free text?
- **Experiment.** One 49-second video (33 photos at 1.5-second intervals, 12 events), two models (Qwen3.5 27B and 9B), and two formats. The same judging AI picked triggers from each description.
- **Results.** I could not say the ontology is more accurate or cheaper. The server's ontology made the output 4–5 times longer, so one call on 27B cost 2.6 times as much. Triggers caught out of 12: free text 8 (27B) and 7 (9B); ontology between 3 and 9 depending on the prompt.
- **What I took from it.** The larger model picked a trigger right after the event; the smaller model often needed 1–4 more photos. But it varied by event and setting, so it is only a tendency.
- Folder: [2026-12-02_freetext-vs-ontology](2026-12-02_freetext-vs-ontology/)

### 4. Is it the ontology or the long instruction? — a thin ontology and stability (December 3)

- **The problem.** The 12-02 result could not separate "ontology is expensive" from "the server's instruction is long". The reason to use an ontology is not accuracy but getting the same facts for the same scene, so the user FSM does not flicker.
- **My thinking.** Make a thin ontology that keeps only the words this video's triggers use, and run the same photos three times to measure how much the answers change.
- **Results.**
  - On 27B, the thin ontology was best on accuracy (100% of answered cells), stability (1 of 149 cells changed across three runs) and triggers (10 of 12 events caught in all three runs; 9 if counted strictly), and it was cheaper than free text with an interpretation step.
  - On 9B, free text plus interpretation was better, and the thin ontology flickered the most.
  - The server's ontology was bad because its instruction is long, not because it is an ontology: the thin one, on the same vocabulary, outputs one seventh as much.
  - Speed is still a problem: about 20 seconds from an event to a confirmed trigger, and one GPU as configured cannot follow one camera in real time (my estimate: 1.4–2.2 times too slow).
- **Status.** One video, 12 events, three runs: a tendency, not evidence.
- Folder: [2026-12-03_ontology-vs-freetext-27b-9b](2026-12-03_ontology-vs-freetext-27b-9b/)

## What went into the final product (noonchi)

- **Moved to the team server (noonchi).** The relay link: `src/devices/relay/` (`RelayClient`, `RelayLink`, `recorded.ts`), which calls the relay server in Perception-lab. The relay server code itself is in `noonchi-home/Perception-lab`.
- **Not moved.** Wi-Fi power confirmation for the existing infrared path (the `ir-net` idea in the TV experiment) is not in noonchi `main`. The EAI-based planning (PDDL, VirtualHome tables) is not in noonchi either.
- **Used as input to discussion.** The 12-02 and 12-03 results were compared against the server's keyword ontology (noonchi PR #6).

## Open problems

- **Trying the real TV.** The TV experiment has not run against the real TV yet: how many seconds Wi-Fi takes to open, whether the dedicated on/off codes work, and pairing.
- **Speed of the photo-to-trigger path.** A trigger call on every photo does not keep up with the camera. Calling it only when the scene changes, and using fewer photos per call, are not yet measured.
- **Goals the model writes itself.** The planning experiment still uses 5 goal templates I made.
- **The trigger "picked up cup".** Free text on 27B never caught it even when the description was accurate. I do not know why.
- **More than one video.** Every photo experiment here uses one video.

## Experiment list

| Date | Experiment | Inputs | One-line result | Folder |
|---|---|---|---|---|
| **Real devices** | | | | |
| 11-24 | Turning a real LG TV on and off, reading its state | Fake TV and Arduino tests; real Arduino fire and receive | Infrared fires, Wi-Fi confirms; 22 tests pass; real TV not tried yet | [2026-11-24_lg-tv-infrared-relay](2026-11-24_lg-tv-infrared-relay/) |
| **Text and planning** | | | | |
| 11-25 | Generalizing task planning with EAI's structure | 22 requests, 2 homes, 50 EAI tasks, Sonnet 5.5, Flash-Lite, qwen3.7-flash | After auto-repair 90% (45/50) on EAI tasks; 38 of 42 plans also run on EAI's own simulator | [2026-11-25_task-planning-improve](2026-11-25_task-planning-improve/) |
| **Photos and video** | | | | |
| 12-02 | Photo descriptions: free text vs ontology (2×2) | 1 video, 33 photos, Qwen3.5 27B and 9B | Cannot say the ontology is more accurate or cheaper; larger model triggers right after the event | [2026-12-02_freetext-vs-ontology](2026-12-02_freetext-vs-ontology/) |
| 12-03 | Thin ontology and stability (6 methods × 3 runs) | Same video, one AWS L40S | Thin ontology best on 27B (1 of 149 cells changed; 10 of 12 events caught); free text better on 9B | [2026-12-03_ontology-vs-freetext-27b-9b](2026-12-03_ontology-vs-freetext-27b-9b/) |

## Also included

- **The relay code.** `2026-11-24_lg-tv-infrared-relay/code/` is a copy of the relay (`tvrelay/`) with its tests. The maintained version is `noonchi-home/Perception-lab`.
- **Photos not uploaded.** The 33 photos from the demo video can show faces, so they are not in the repo. The 12-02 README has the `ffmpeg` command that extracts them.
