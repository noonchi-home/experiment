# Writing the 157 Charades actions with 9 relations (2026-12-05)

Earlier copy of [`../charades-coverage.md`](../charades-coverage.md), kept with its original commits; the Korean originals differed only in naming who reviewed and decided.

## Conclusion

- **92 written, 46 partly, 19 not.**
- Of the 92 written, 5 are written with something other than a relation: 4 are appliance signals (light on and off, fridge open and close) and 1 is a room attribute (walking through a door).
- Counting what is missing in the 65 that are not or only partly written:

| Missing | Count | Examples |
|---|---|---|
| Objects opening and closing | 13 | opening a door, closing a book, opening a laptop |
| Speed of movement (telling throwing from putting) | 11 | throwing a pillow |
| Rubbing movements (wiping, washing) | 9 | washing a cup, wiping a window, washing hands |
| Relations between objects (on, in, touching) | 9 | pouring into a cup, taking something out of a box, fixing with a tool |
| Facial expressions | 6 | laughing, smiling |
| Wearing on the body | 5 | dressing, putting on shoes, covering with a blanket |
| Change of shape (folding) | 3 | folding clothes, folding towels |
| Held to the ear or head | 2 | talking on the phone, fixing hair |
| Waking (opening eyes) | 2 | waking up in bed |
| Body-only movements | 2 | running, sneezing |
| Standing on top of | 1 | standing on a chair |
| Sitting in front of something | 1 | sitting at a table |
| An object pointed at something | 1 | taking a photo |

## The 9 relations

Every relation is one line `{subject}{relation}{target}`; when the line appears it "starts", and when it disappears it "ends". Each of these starts and ends is an atomic action.

| No. | Relation | Meaning | Subject → target | Example |
|---|---|---|---|---|
| 1 | `holding` | holding | person → object | `{person}{holding}{cup_1}` holding a cup |
| 2 | `touching` | touching (the hand touches, but the object stays in place) | person → object | `{person}{touching}{laptop_1}` hands on the laptop keyboard |
| 3 | `mouth_on` | mouth on | person → object | `{person}{mouth_on}{cup_1}` cup at the mouth |
| 4 | `looking_at` | looking at | person → object or appliance | `{person}{looking_at}{tv}` watching TV |
| 5 | `sitting_on` | sitting | person → furniture | `{person}{sitting_on}{sofa}` |
| 6 | `lying_on` | lying | person → furniture | `{person}{lying_on}{bed}` |
| 7 | `standing_at` | standing in front of | person → furniture | `{person}{standing_at}{sink}` |
| 8 | `placed_on` | placed on | object → furniture | `{cup_1}{placed_on}{table}` |
| 9 | `inside` | inside | object → furniture | `{cup_1}{inside}{sink}` |

Used alongside the relations: the room the person is in (an attribute) and appliance signals (TV, fridge, lights, air conditioner).

## Criteria

- Objects are assumed to be always found (decided 2026-12-04).
- **Written (○):** all the atomic actions making up the action are written as starts and ends of relation lines. Naming such as "tidying" or "working" is the judge AI's job and was not considered.
- **Partly (△):** some are written, but the key that tells this action apart from others is missing. For example, "throwing" is written as far as "holding ends + placed starts", but that alone is the same as "putting".
- **Not (×):** the key is not written at all.
- The line between △ and × involves judgment.

## The 157, one by one

Source list: [Hugging Face HuggingFaceM4/charades classes.py](https://huggingface.co/datasets/HuggingFaceM4/charades/blob/refs%2Fpr%2F1/classes.py) (c000–c156, 157)

| No. | Original | As relations | Verdict | Missing |
|---|---|---|---|---|
| c000 | Holding some clothes | holding (clothes) | ○ | |
| c001 | Putting clothes somewhere | holding (clothes) ends + clothes placed on (furniture) starts | ○ | |
| c002 | Taking some clothes from somewhere | clothes placed on ends + holding (clothes) starts | ○ | |
| c003 | Throwing clothes somewhere | holding ends + placed somewhere far starts | △ | speed |
| c004 | Tidying some clothes | holding and placing repeated | △ | folding (change of shape) |
| c005 | Washing some clothes | holding (clothes) + clothes inside (basin, washing machine) | △ | rubbing |
| c006 | Closing a door | touching (door) | × | open/close |
| c007 | Fixing a door | touching (door) + holding (tool) | △ | the tool touches the door (object–furniture contact) |
| c008 | Opening a door | touching (door) | × | open/close |
| c009 | Putting something on a table | holding ends + placed on (table) starts | ○ | |
| c010 | Sitting on a table | sitting (table) | ○ | |
| c011 | Sitting at a table | sitting (chair) | △ | sitting in front of the table |
| c012 | Tidying up a table | placed on (table) ends + holding, repeated | ○ | |
| c013 | Washing a table | holding (cloth) + touching (table) | △ | rubbing |
| c014 | Working at a table | sitting (chair) + looking at and touching (objects on the table) | ○ | |
| c015 | Holding a phone/camera | holding (phone) | ○ | |
| c016 | Playing with a phone/camera | holding + looking at + touching (phone) | ○ | |
| c017 | Putting a phone/camera somewhere | holding ends + placed on starts | ○ | |
| c018 | Taking a phone/camera from somewhere | placed on ends + holding starts | ○ | |
| c019 | Talking on a phone/camera | holding (phone) | △ | held to the ear |
| c020 | Holding a bag | holding (bag) | ○ | |
| c021 | Opening a bag | touching (bag) | × | open/close |
| c022 | Putting a bag somewhere | holding ends + placed on starts | ○ | |
| c023 | Taking a bag from somewhere | placed on ends + holding starts | ○ | |
| c024 | Throwing a bag somewhere | holding ends + placed somewhere far | △ | speed |
| c025 | Closing a book | touching (book) | × | open/close |
| c026 | Holding a book | holding (book) | ○ | |
| c027 | Opening a book | touching (book) | × | open/close |
| c028 | Putting a book somewhere | holding ends + placed on starts | ○ | |
| c029 | Smiling at a book | looking at (book) | △ | expression |
| c030 | Taking a book from somewhere | placed on ends + holding starts | ○ | |
| c031 | Throwing a book somewhere | holding ends + placed somewhere far | △ | speed |
| c032 | Watching/Reading/Looking at a book | looking at (book) | ○ | |
| c033 | Holding a towel/s | holding (towel) | ○ | |
| c034 | Putting a towel/s somewhere | holding ends + placed on starts | ○ | |
| c035 | Taking a towel/s from somewhere | placed on ends + holding starts | ○ | |
| c036 | Throwing a towel/s somewhere | holding ends + placed somewhere far | △ | speed |
| c037 | Tidying up a towel/s | holding and placing repeated | △ | folding (change of shape) |
| c038 | Washing something with a towel | holding (towel) | △ | the towel touches an object (object–object), rubbing |
| c039 | Closing a box | touching (box) | × | open/close |
| c040 | Holding a box | holding (box) | ○ | |
| c041 | Opening a box | touching (box) | × | open/close |
| c042 | Putting a box somewhere | holding ends + placed on starts | ○ | |
| c043 | Taking a box from somewhere | placed on ends + holding starts | ○ | |
| c044 | Taking something from a box | holding starts | △ | the object is inside the box (object–object) |
| c045 | Throwing a box somewhere | holding ends + placed somewhere far | △ | speed |
| c046 | Closing a laptop | touching (laptop) | × | open/close |
| c047 | Holding a laptop | holding (laptop) | ○ | |
| c048 | Opening a laptop | touching (laptop) | × | open/close |
| c049 | Putting a laptop somewhere | holding ends + placed on starts | ○ | |
| c050 | Taking a laptop from somewhere | placed on ends + holding starts | ○ | |
| c051 | Watching a laptop or something on a laptop | looking at (laptop) | ○ | |
| c052 | Working/Playing on a laptop | looking at + touching (laptop) | ○ | |
| c053 | Holding a shoe/shoes | holding (shoes) | ○ | |
| c054 | Putting shoes somewhere | holding ends + placed on starts | ○ | |
| c055 | Putting on shoe/shoes | holding (shoes) ends | △ | wearing |
| c056 | Taking shoes from somewhere | placed on ends + holding starts | ○ | |
| c057 | Taking off some shoes | holding (shoes) starts | △ | wearing |
| c058 | Throwing shoes somewhere | holding ends + placed somewhere far | △ | speed |
| c059 | Sitting in a chair | sitting (chair) | ○ | |
| c060 | Standing on a chair | (none: standing at means standing beside) | × | standing on top |
| c061 | Holding some food | holding (food) | ○ | |
| c062 | Putting some food somewhere | holding ends + placed on starts | ○ | |
| c063 | Taking food from somewhere | placed on ends + holding starts | ○ | |
| c064 | Throwing food somewhere | holding ends + placed somewhere far | △ | speed |
| c065 | Eating a sandwich | holding + mouth on (sandwich) | ○ | |
| c066 | Making a sandwich | holding (ingredients) | △ | ingredients placed on the bread (object–object) |
| c067 | Holding a sandwich | holding (sandwich) | ○ | |
| c068 | Putting a sandwich somewhere | holding ends + placed on starts | ○ | |
| c069 | Taking a sandwich from somewhere | placed on ends + holding starts | ○ | |
| c070 | Holding a blanket | holding (blanket) | ○ | |
| c071 | Putting a blanket somewhere | holding ends + placed on starts | ○ | |
| c072 | Snuggling with a blanket | lying or sitting + touching (blanket) | △ | wearing (covered) |
| c073 | Taking a blanket from somewhere | placed on ends + holding starts | ○ | |
| c074 | Throwing a blanket somewhere | holding ends + placed somewhere far | △ | speed |
| c075 | Tidying up a blanket/s | holding and placing | △ | folding (change of shape) |
| c076 | Holding a pillow | holding (pillow) | ○ | |
| c077 | Putting a pillow somewhere | holding ends + placed on starts | ○ | |
| c078 | Snuggling with a pillow | holding (pillow) + sitting or lying | ○ | |
| c079 | Taking a pillow from somewhere | placed on ends + holding starts | ○ | |
| c080 | Throwing a pillow somewhere | holding ends + placed somewhere far | △ | speed |
| c081 | Putting something on a shelf | holding ends + placed on (shelf) starts | ○ | |
| c082 | Tidying a shelf or something on a shelf | placed on (shelf) ends and starts + holding, repeated | ○ | |
| c083 | Reaching for and grabbing a picture | touching → holding (picture) starts | ○ | |
| c084 | Holding a picture | holding (picture) | ○ | |
| c085 | Laughing at a picture | looking at (picture) | △ | expression |
| c086 | Putting a picture somewhere | holding ends + placed on starts | ○ | |
| c087 | Taking a picture of something | holding (phone) + looking at (phone) | △ | the phone points at something |
| c088 | Watching/looking at a picture | looking at (picture) | ○ | |
| c089 | Closing a window | touching (window) | × | open/close |
| c090 | Opening a window | touching (window) | × | open/close |
| c091 | Washing a window | holding (cloth) + touching (window) | △ | rubbing |
| c092 | Watching/Looking outside of a window | looking at (window) | ○ | |
| c093 | Holding a mirror | holding (mirror) | ○ | |
| c094 | Smiling in a mirror | looking at (mirror) | △ | expression |
| c095 | Washing a mirror | holding (cloth) + touching (mirror) | △ | rubbing |
| c096 | Watching something/someone/themselves in a mirror | looking at (mirror) | ○ | |
| c097 | Walking through a doorway | room changes (room attribute) | ○ | (a room attribute, not a relation) |
| c098 | Holding a broom | holding (broom) | ○ | |
| c099 | Putting a broom somewhere | holding ends + placed on starts | ○ | |
| c100 | Taking a broom from somewhere | placed on ends + holding starts | ○ | |
| c101 | Throwing a broom somewhere | holding ends + placed somewhere far | △ | speed |
| c102 | Tidying up with a broom | holding (broom) | △ | the broom touches the floor (object–furniture contact), rubbing |
| c103 | Fixing a light | touching (light) | △ | the tool touches the light (object–furniture contact) |
| c104 | Turning on a light | appliance signal "light on" | ○ | (an appliance signal, not a relation) |
| c105 | Turning off a light | appliance signal "light off" | ○ | (an appliance signal, not a relation) |
| c106 | Drinking from a cup/glass/bottle | holding + mouth on (cup) | ○ | |
| c107 | Holding a cup/glass/bottle of something | holding (cup) | ○ | |
| c108 | Pouring something into a cup/glass/bottle | holding (bottle) | △ | the bottle tilted over the cup (object–object) |
| c109 | Putting a cup/glass/bottle somewhere | holding ends + placed on starts | ○ | |
| c110 | Taking a cup/glass/bottle from somewhere | placed on ends + holding starts | ○ | |
| c111 | Washing a cup/glass/bottle | standing at (sink) + holding (cup) + cup inside (sink) | △ | rubbing |
| c112 | Closing a closet/cabinet | touching (closet) | × | open/close |
| c113 | Opening a closet/cabinet | touching (closet) | × | open/close |
| c114 | Tidying up a closet/cabinet | inside (closet) ends and starts + holding, repeated | ○ | |
| c115 | Someone is holding a paper/notebook | holding (paper) | ○ | |
| c116 | Putting their paper/notebook somewhere | holding ends + placed on starts | ○ | |
| c117 | Taking paper/notebook from somewhere | placed on ends + holding starts | ○ | |
| c118 | Holding a dish | holding (dish) | ○ | |
| c119 | Putting a dish/es somewhere | holding ends + placed on starts | ○ | |
| c120 | Taking a dish/es from somewhere | placed on ends + holding starts | ○ | |
| c121 | Wash a dish/dishes | standing at (sink) + holding (dish) + inside (sink) | △ | rubbing |
| c122 | Lying on a sofa/couch | lying (sofa) | ○ | |
| c123 | Sitting on sofa/couch | sitting (sofa) | ○ | |
| c124 | Lying on the floor | lying (floor) | ○ | |
| c125 | Sitting on the floor | sitting (floor) | ○ | |
| c126 | Throwing something on the floor | holding ends + placed on (floor) | △ | speed |
| c127 | Tidying something on the floor | placed on (floor) ends + holding | ○ | |
| c128 | Holding some medicine | holding (medicine) | ○ | |
| c129 | Taking/consuming some medicine | holding + mouth on (medicine) | ○ | |
| c130 | Putting groceries somewhere | holding ends + inside (fridge) or placed on (shelf) | ○ | |
| c131 | Laughing at television | looking at (TV) | △ | expression |
| c132 | Watching television | looking at (TV) | ○ | |
| c133 | Someone is awakening in bed | lying (bed) ends + sitting (bed) starts | △ | waking (opening eyes) |
| c134 | Lying on a bed | lying (bed) | ○ | |
| c135 | Sitting in a bed | sitting (bed) | ○ | |
| c136 | Fixing a vacuum | touching (vacuum) + holding (tool) | △ | the tool touches the vacuum (object–object) |
| c137 | Holding a vacuum | holding (vacuum) | ○ | |
| c138 | Taking a vacuum from somewhere | placed on ends + holding starts | ○ | |
| c139 | Washing their hands | standing at (sink) | △ | hands in the sink, rubbing |
| c140 | Fixing a doorknob | touching (doorknob) + holding (tool) | △ | the tool touches the doorknob (object–furniture contact) |
| c141 | Grasping onto a doorknob | holding or touching (doorknob) | ○ | |
| c142 | Closing a refrigerator | touching (fridge) + appliance signal "fridge closed" | ○ | (an appliance signal, not a relation) |
| c143 | Opening a refrigerator | touching (fridge) + appliance signal "fridge opened" | ○ | (an appliance signal, not a relation) |
| c144 | Fixing their hair | (none) | × | hand touches the head |
| c145 | Working on paper/notebook | holding (pen) + looking at (paper) | △ | the pen touches the paper (object–object) |
| c146 | Someone is awakening somewhere | lying ends + sitting starts | △ | waking (opening eyes) |
| c147 | Someone is cooking something | standing at (stove) + holding (cooking tool) | △ | the tool is in the pot (object–object) |
| c148 | Someone is dressing | holding (clothes) ends | △ | wearing |
| c149 | Someone is laughing | (none) | × | expression |
| c150 | Someone is running somewhere | (none) | × | body movement (speed) |
| c151 | Someone is going from standing to sitting | sitting starts | ○ | |
| c152 | Someone is smiling | (none) | × | expression |
| c153 | Someone is sneezing | (none) | × | body movement |
| c154 | Someone is standing up from somewhere | sitting or lying ends | ○ | |
| c155 | Someone is undressing | holding (clothes) starts | △ | wearing |
| c156 | Someone is eating something | mouth on (food) | ○ | |
