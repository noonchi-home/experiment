# Applying a personal preference model to the reflect FSM

> **With minimal explicit feedback, judging even help never seen before**

Research direction proposal · before implementation and effect checks

[See the research direction and check plan in detail](../personal-preference-model-research-direction.md)

---

## Reflect FSM review — a robot that remembers the order of daily life

```text
memory of daily routine + current situation
            ↓
     when · what to help with?
            ↓
         carry out help
            ↓
review the day's record → update memory for the next day
```

**Act by day · reflect by night**

Reflection = the process of revising help rules from the day's observations, actions and feedback.

<small>The existing reflect FSM also reflects daily habits and the person's feedback.</small>

---

## The first idea — people differ in how they like to be helped

| **h · preference for help** | **w · sensitivity to intrusion** |
| :---: | :---: |
| How welcome is help? | How sensitive to which kind of intervention? |
| preference for help itself | coming close · entering one's space · control · timing |

> **"I want help, but I don't like it coming close."**

**Reflect personal preferences → keep · revise · drop help the next day**

---

## Limit — the same reaction, several possible reasons

### Observation: the person moved the object the robot brought

| A possible reading | Another possible reading | Another possible reading |
| :---: | :---: | :---: |
| where it was put was inconvenient | needed workspace | moved it to a handier spot |

```text
observed action              the reason for it
"moved the object"     ≠     "dislikes being approached"
```

**One reaction → hard to link straight to a particular trait.**

---

## Limit — a wrongly learned trait spreads to other actions

```text
misread the reaction
       ↓
learn the personal trait wrongly
       ↓
apply it wrongly even to help never seen before
       ↓
needed help dropped / unwanted intervention repeated
```

| Asking for the reason every time | Judging from observation alone |
| :---: | :---: |
| more burden of answering | risk of estimating the preference wrongly |

> **The problem to solve: how to estimate personal traits without asking often?**

---

## Research direction — learning shared traits from several actions

### Goal: beyond per-action memory, apply to new help

**Keep the original goal of h (preference for help) and w (sensitivity to intrusion), and strengthen how reactions are read and what learning rests on.**

```text
reaction to tidying papers + reaction to tidying tools
                  ↓
           review the shared trait
       "changes the layout during work"
                  ↓
          personal preference model
   "how much does this person dislike this trait?"
                  ↓
       evaluate tidying cables, never seen before
```

**Example hypothesis:** if there is enough evidence of disliking layout changes during work,
can that trait be applied to tidying cables, never seen before?

| Examples of shared traits to review | What to estimate per person |
| --- | --- |
| saves effort | how much the benefit of help matters |
| changes the layout during work | how strong the preference to keep the current layout is |
| draws attention or comes close | how much such intervention is disliked |

<small>The trait list and the estimation method are to be checked. Causes are not settled from observation alone.</small>

---

## Research direction — applying the preference model in the reflect FSM's reflection

### Night: choose the next day's actions reflecting personal traits

```text
the day's record of actions · interventions · reactions
                ↓
update the personal preference model
estimate preference for help · sensitivity to intrusion

                ↓ apply

reflect FSM help candidates → compare traits → keep · revise · drop
                                      ↓
                             reflect FSM for the next day's runs
```

### Day: carry out proactive help with the updated rules

**current situation → reflect FSM for runs → carry out help → record the reaction**

| Role of the language model | Role of the personal preference model |
| --- | --- |
| extract shared traits and possible readings | estimate the weight of each trait from the records |
| review the evidence together with other explanations | apply to judging whether new help is appropriate |

**Traits with too few records stay unconfirmed · explicit refusals are reflected immediately**

<small>The existing view of h (preference for help) and w (sensitivity to intrusion) is kept. Reaction reading and learning rules are strengthened.</small>

---

## Check — is it right even for help never seen before?

| Records for learning personal traits | Actions used only for evaluation |
| :---: | :---: |
| reactions to tidying papers · tools | tidying cables, never seen before |
| **used for learning** | **excluded from learning** |

### Compare with the same records · the same action options

| Per-action memory | Language model judging directly | Personal model based on shared traits |
| :---: | :---: | :---: |
| refers to earlier cases | judges from records and prompt | applies personal traits to new actions |

**Measure together**

| What must be kept | What must be reduced |
| :---: | :---: |
| useful help | unwanted intervention |
| judgement accuracy on new actions | burden of questions · corrections by the person |

> **Helping less alone is not success.**

<small>Real discomfort is checked by the person's evaluation. Evaluation responses are kept separate from learning input.</small>

---

## Research goal

> **Estimate a person's traits,**
>
> **and apply them to keeping · revising · dropping help never seen before.**
>
> **Without asking the person often.**

Still to solve: **telling what a reaction means · estimating personal traits · checking on new actions**

---

## References

- [Reflect FSM — daily-routine memory and day-level reflection](https://arxiv.org/abs/2610.21211)
- [TAACo — personalising help through shared concepts](https://arxiv.org/abs/2410.19219)
- [ALGAE — discovering traits and learning their weights with language models](https://arxiv.org/abs/2409.08212)

<small>A proposal modelled on the structure of prior work. The effect of estimating personal preference from natural behaviour records alone needs a separate check.</small>
