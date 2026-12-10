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

### 1. Can the real TV be controlled? Infrared to fire, Wi-Fi to confirm (November 21–24)

Scenario 1 needs the robot's home to turn a real TV on and off, and to notice when someone turns it on with the remote. ThinQ Connect has no TV device type, and LG and Samsung TVs appear in Matter as controllers, not as controlled devices. NetCast Wi-Fi can turn the TV off and answer whether it is on, but cannot turn it on. Infrared works in standby but cannot read the state.

So I fire infrared and confirm by whether the TV's port answers. A power-on confirmation needs no brightness sensor this way. I built a Python relay (Arduino serial, NetCast, a port monitor, recorded raw remote signals, and an HTTP server with a bearer token) and the Arduino sketch. The noonchi side calls it through `src/devices/relay/`. Against a fake TV and a fake Arduino, 22 tests pass.

The hardware showed one surprise: the "Uno" board had an LGT8F328 chip and needs its own board settings. On 11-24 the Arduino fired NEC and received a remote signal. I have not yet tried it on the real TV at my teammate's home.

Folder: [2026-11-24_lg-tv-infrared-relay](2026-11-24_lg-tv-infrared-relay/). The code is maintained in `noonchi-home/Perception-lab`.

### 2. Can planning stop being scripted? Borrowing EAI's structure (November 25–27)

The professor said the way "bring a beer" splits into steps looks fitted to the scenario. In noonchi every scenario has its own task (about 12) and its own check rules, and the beer even has its own code. I did not borrow EAI's scores, only how it structures planning: goal interpretation, step planning, and a precondition-to-effect check before execution. I took the rules from existing research instead of writing them myself (v1 hand-written tables, then v2 with VirtualHome's PDDL used unchanged plus 4 actions I added).

I built facts from the twin's coordinates in two homes and graded 22 requests (2 inside the scenario, 19 outside it, 1 guidance) with the same code. An object whose place is unseen is kept as "unknown", and the plan must check it before picking it up.

With VirtualHome's rules, auto-repair works across the whole domain, and Claude Sonnet 5.5 reached 100% after repair with both prompts. A small model is confused by raw PDDL: Flash-Lite's first plan dropped from 90% (v1 table) to 52%. With the cheapest model (qwen3.7-flash) on 50 EAI tasks, the first plan was 20% and auto-repair raised it to 84%. After removing my 4 actions it was 14% to 90% (45/50). Telling the model why it was wrong and asking again was worse than auto-repair (70%).

I also ran the same plans on EAI's own Python simulator: 38 of 42 were executable after repair (my checker: 39). The two checkers agreed on 149 of 168 plans (89%), and mine passed a wrong plan once. I left this as an experiment; it is not in noonchi.

Folder: [2026-11-25_task-planning-improve](2026-11-25_task-planning-improve/)

### 3. Free text or ontology? A 2×2 on one video (December 2)

The server's photo AI answers with a keyword ontology. I wanted to know whether it describes better, or cheaper, than plain free text. I used one 49-second video (33 photos at 1.5-second intervals, 12 events), two models (Qwen3.5 27B and 9B) and two formats, and let the same judging AI pick triggers from each description.

I could not say the ontology is more accurate or cheaper. The server's ontology made the output 4–5 times longer, so one call on 27B cost 2.6 times as much. Triggers caught out of 12 were 8 (27B) and 7 (9B) for free text, and between 3 and 9 for the ontology depending on the prompt. The larger model picked a trigger right after the event while the smaller model often needed 1–4 more photos, but it varied by event and setting, so it is only a tendency.

Folder: [2026-12-02_freetext-vs-ontology](2026-12-02_freetext-vs-ontology/)

### 4. Is it the ontology or the long instruction? A thin ontology and stability (December 3)

The 12-02 result could not separate "the ontology is expensive" from "the server's instruction is long". The reason to use an ontology is not accuracy but getting the same facts for the same scene, so the user FSM does not flicker. So I kept only the words this video's triggers use (a thin ontology), ran the same photos three times, and measured how much the answers change.

**The thin ontology on 27B was the best of six methods on every axis.**

| | Thin ontology (27B) | Free text + interpretation (27B) | Server ontology (27B) |
|---|---|---|---|
| Accuracy (answered cells) | **100%** | 98.4% | 98.5% |
| Same answer in 3 runs | **99.3%** (1 of 149 cells changed) | 97.3% | not measured |
| Events caught (of 12) | **10** (9 if counted strictly) | 6.7 | 5 |
| Cost per photo | $0.0008 | $0.0012 | $0.0053 |

- **The problem was the instruction, not the ontology.** The thin one uses the same vocabulary as the server's and outputs one seventh as much, so it is both cheaper and steadier.
- **Stability is a separate axis.** Accuracy alone hid it. Measuring "same scene, same facts" is what showed that the thin ontology keeps the FSM from flickering.
- **On 9B, free text is the better choice.** Free text plus interpretation reaches 96.0% accuracy, within 2.4 points of 27B, so a smaller model is usable. Both formats caught 7 of 12 events, and the thin ontology flickered the most on 9B.

Limits: one video, 12 events and three runs, so this is a tendency, not proof. It takes about 20 seconds from an event to a confirmed trigger, and one GPU as configured is 1.4–2.2 times too slow for one camera in real time (my estimate).

Folder: [2026-12-03_ontology-vs-freetext-27b-9b](2026-12-03_ontology-vs-freetext-27b-9b/)

## What went into the final product (noonchi)

- Moved to the team server (noonchi): the relay link, `src/devices/relay/` (`RelayClient`, `RelayLink`, `recorded.ts`), which calls the relay server in Perception-lab. The relay server code itself is in `noonchi-home/Perception-lab`.
- Not moved: the Wi-Fi power confirmation for the existing infrared path (the `ir-net` idea in the TV experiment) is not in noonchi `main`. The EAI-based planning (PDDL, VirtualHome tables) is not in noonchi either.
- Used as input to discussion: the 12-02 and 12-03 results were compared against the server's keyword ontology (noonchi PR #6).

## Open problems

- Trying the real TV. The TV experiment has not run against the real TV yet: how many seconds Wi-Fi takes to open, whether the dedicated on/off codes work, and pairing.
- Speed of the photo-to-trigger path. A trigger call on every photo does not keep up with the camera. Calling it only when the scene changes, and using fewer photos per call, are not yet measured.
- Goals the model writes itself. The planning experiment still uses 5 goal templates I made.
- The trigger "picked up cup". Free text on 27B never caught it even when the description was accurate. I do not know why.
- More than one video. Every photo experiment here uses one video.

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

- The relay code. `2026-11-24_lg-tv-infrared-relay/code/` is a copy of the relay (`tvrelay/`) with its tests. The maintained version is `noonchi-home/Perception-lab`.
- Photos not uploaded. The 33 photos from the demo video can show faces, so they are not in the repo. The 12-02 README has the `ffmpeg` command that extracts them.
