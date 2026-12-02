/** 고정 목록: 활동 40개(도움 있는 것 25개), 로봇 행동, 마무리 신호 대응표, 방과 칸, 물건. */
export interface ActivityDef { name: string; startSignal: string; stopSignal: string; help?: { action: string; finishSignal: string; timerSec: number } }
export interface Catalog {
  activities: ActivityDef[];
  actions: string[];
  finishing: { signal: string; activity: string; action: string }[];
  rooms: string[];
  containers: { id: string; kind: string }[];
  objects: { id: string; kind: string }[];
}

/** [활동, 마무리 신호, 로봇 행동, 타이머 초]. 도움이 있는 25개. */
const WITH_HELP: [string, string, string, number][] = [
  ["drinking", "put glass in sink", "clear cup", 300],
  ["drinking_coffee", "put mug in sink", "clear mug", 300],
  ["drinking_beer", "threw beer can away", "clear beer can", 300],
  ["drinking_tea", "put teacup in sink", "clear teacup", 300],
  ["eating", "put plate in sink", "clear plate", 600],
  ["snacking", "threw snack wrapper away", "clear wrapper", 300],
  ["cooking", "put cookware in sink", "put away cookware", 600],
  ["washing_dishes", "put dishes in rack", "put away dishes", 300],
  ["watching_tv", "left tv on", "turn off tv", 600],
  ["using_laptop", "closed laptop", "put away laptop", 600],
  ["reading", "closed book", "put away book", 600],
  ["grooming", "left bathroom light on", "turn off light", 300],
  ["gaming", "put controller down", "put away controller", 600],
  ["working_from_home", "left desk lamp on", "turn off lamp", 600],
  ["eating_delivery", "put delivery box aside", "clear delivery box", 600],
  ["unpacking_parcel", "left parcel box open", "clear parcel box", 600],
  ["doing_laundry", "laundry finished in washer", "move laundry to dryer", 300],
  ["folding_laundry", "left laundry basket out", "put away laundry basket", 600],
  ["watering_plants", "left watering can out", "put away watering can", 300],
  ["exercising", "left yoga mat out", "put away mat", 600],
  ["listening_music", "left speaker on", "turn off speaker", 600],
  ["taking_medicine", "left medicine glass", "clear medicine glass", 300],
  ["cooling_down", "left aircon on", "turn off aircon", 900],
  ["baking", "left oven tray out", "put away tray", 600],
  ["cleaning", "left vacuum out", "put away vacuum", 600],
];

/** 로봇이 할 일이 없는 15개. */
const NO_HELP = [
  "sleeping", "napping", "showering", "using_phone", "resting", "phone_call", "using_toilet", "brushing_teeth",
  "stretching", "meditating", "video_call", "sitting_on_balcony", "pacing", "writing_diary", "chatting_with_guest",
];

const activities: ActivityDef[] = [
  ...WITH_HELP.map(([name, finishSignal, action, timerSec]): ActivityDef => ({
    name, startSignal: `${name} started`, stopSignal: `${name} stopped`, help: { action, finishSignal, timerSec },
  })),
  ...NO_HELP.map((name): ActivityDef => ({ name, startSignal: `${name} started`, stopSignal: `${name} stopped` })),
];

export const CATALOG: Catalog = {
  activities,
  actions: [...new Set(WITH_HELP.map((h) => h[2]))],
  finishing: WITH_HELP.map(([activity, signal, action]) => ({ signal, activity, action })),
  rooms: ["living_room", "kitchen", "bedroom", "bathroom", "small_room"],
  // 1~6겹이 가능하도록 가구 → 서랍·상자 → 안쪽 상자를 넉넉히 둔다.
  containers: [
    { id: "coffee_table", kind: "table" }, { id: "dining_table", kind: "table" }, { id: "desk", kind: "table" },
    { id: "sofa", kind: "sofa" }, { id: "bed", kind: "bed" }, { id: "tv_stand", kind: "stand" },
    { id: "kitchen_counter", kind: "counter" }, { id: "sink", kind: "sink" }, { id: "fridge", kind: "appliance" },
    { id: "bookshelf", kind: "shelf" }, { id: "wall_shelf", kind: "shelf" }, { id: "cupboard", kind: "cabinet" },
    { id: "tv_stand_drawer", kind: "drawer" }, { id: "desk_drawer", kind: "drawer" }, { id: "nightstand_drawer", kind: "drawer" },
    { id: "wardrobe", kind: "cabinet" }, { id: "bathroom_shelf", kind: "shelf" }, { id: "bathroom_drawer", kind: "drawer" },
    { id: "box_a", kind: "box" }, { id: "box_b", kind: "box" }, { id: "box_c", kind: "box" }, { id: "small_box_a", kind: "box" },
    { id: "small_box_b", kind: "box" }, { id: "basket", kind: "basket" }, { id: "bag", kind: "bag" },
    { id: "dish_rack", kind: "rack" }, { id: "trash_bin", kind: "bin" }, { id: "balcony_chair", kind: "chair" },
  ],
  objects: [
    { id: "glass_1", kind: "glass" }, { id: "glass_2", kind: "glass" }, { id: "mug_1", kind: "mug" }, { id: "mug_2", kind: "mug" },
    { id: "teacup_1", kind: "teacup" }, { id: "beer_can_1", kind: "beer_can" }, { id: "beer_can_2", kind: "beer_can" },
    { id: "plate_1", kind: "plate" }, { id: "plate_2", kind: "plate" }, { id: "remote_1", kind: "remote" },
    { id: "glasses_1", kind: "glasses" }, { id: "phone_1", kind: "phone" }, { id: "laptop_1", kind: "laptop" },
    { id: "book_1", kind: "book" }, { id: "book_2", kind: "book" }, { id: "keys_1", kind: "keys" }, { id: "wallet_1", kind: "wallet" },
    { id: "controller_1", kind: "controller" }, { id: "medicine_1", kind: "medicine" }, { id: "watering_can_1", kind: "watering_can" },
    { id: "yoga_mat_1", kind: "mat" }, { id: "towel_1", kind: "towel" }, { id: "charger_1", kind: "charger" }, { id: "headphones_1", kind: "headphones" },
  ],
};
