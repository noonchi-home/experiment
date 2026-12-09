// 이 실험에서 손으로 만든 표는 이것 하나다: 트윈 물건 종류 → VirtualHome 물건 이름.
// 속성(grabbable, can_open, containers …)은 이 이름으로 VirtualHome properties_data.json(data/vh, 원본)에서 읽는다.
// VirtualHome에 맞는 이름이 없는 종류는 ADDED에 따로 적고, 속성은 VirtualHome 속성 이름 중에서만 고른다.
import { readFileSync } from "node:fs";

/** 트윈 종류 → VirtualHome 이름. 오른쪽 주석은 이름이 똑같지 않을 때 고른 까닭. */
export const VH_NAME: Record<string, string> = {
  // 가구
  sofa: "sofa", armchair: "sofa", // 1인 소파. VirtualHome에 armchair 없음
  bed_single: "bed", bed_queen: "bed",
  chair: "chair", dining_chair: "chair",
  coffee_table: "coffee_table", dining_table: "table", // kitchen_table 없음
  desk_small: "desk", tv_stand: "table", // TV장 윗면만 쓴다. tv_stand 없음
  bookcase: "bookshelf", dresser: "dresser",
  counter: "kitchen_counter", sink_counter: "sink", induction_counter: "stove", vanity: "bathroom_counter",
  storage_cabinet: "cabinet", dish_cabinet: "cabinet", shoe_cabinet: "cabinet", kitchen_cabinet: "kitchen_cabinet", wardrobe: "closet",
  toilet: "toilet", bathtub: "bathtub", tub: "bathtub",
  // 가전
  fridge: "fridge", kimchi_fridge: "fridge", freezer: "freezer",
  washer: "washing_machine", dryer: "washing_machine", // dryer 없음
  tv: "television", ceiling_light: "light", downlight: "light", robot_vacuum: "vacuum_cleaner",
  // 작은 물건
  beer_can: "beer", remote: "remote_control", book: "book", laundry: "clothes_shirt", // 빨래 더미 없음
  kimchi: "food_food", ice_cream: "food_ice_cream", cup: "cup", milk: "milk", juice: "juice",
};

/** VirtualHome에 없는 종류. 속성은 VirtualHome 속성 이름에서만 고른다. */
export const ADDED: Record<string, { props: string[]; why: string }> = {
  stand_ac: { props: ["HAS_SWITCH", "HAS_PLUG"], why: "에어컨 없음(television·light와 같은 켜고 끄는 가전)" },
  wall_ac: { props: ["HAS_SWITCH", "HAS_PLUG"], why: "에어컨 없음" },
  air_purifier: { props: ["HAS_SWITCH", "HAS_PLUG"], why: "공기청정기 없음" },
  water_bottle: { props: ["GRABBABLE", "DRINKABLE", "POURABLE", "MOVABLE"], why: "VirtualHome water는 액체라 GRABBABLE이 없음. 물병은 juice·milk와 같은 속성" },
  robot_dock: { props: [], why: "충전대. 걸어갈 수만 있음" }, vacuum_dock: { props: [], why: "충전대" }, wall_pad: { props: [], why: "월패드" },
};

const PROPS = JSON.parse(readFileSync(new URL("../data/vh/properties_data.json", import.meta.url), "utf8")) as Record<string, string[]>;

const base = (type: string) => (VH_NAME[type] || ADDED[type] ? type : type.replace(/_\d+$/, ""));

/** 트윈 종류 → VirtualHome 이름(없으면 트윈 이름 그대로)과 속성(PDDL 술어 이름, 소문자). */
export function vhOf(type: string): { name: string; props: string[]; added: boolean } {
  const t = base(type);
  if (ADDED[t]) return { name: t, props: ADDED[t].props.map((p) => p.toLowerCase()), added: true };
  const name = VH_NAME[t];
  if (!name) throw new Error(`트윈 종류 ${type}의 VirtualHome 이름이 없음(vh-names.ts에 더할 것)`);
  const props = PROPS[name];
  if (!props) throw new Error(`VirtualHome properties_data.json에 ${name}이 없음`);
  return { name, props: props.map((p) => p.toLowerCase()), added: false };
}
