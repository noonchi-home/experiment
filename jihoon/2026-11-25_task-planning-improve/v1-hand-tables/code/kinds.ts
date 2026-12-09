// 물건 종류마다 속성 한 줄. 계획 규칙(actions.ts)은 물건 이름이 아니라 이 속성만 본다.
// 새 종류의 물건이 생기면 여기 한 줄만 더한다. 트윈 종류 이름 끝의 _2, _3(같은 종류 두 번째 모델)은 떼고 찾는다.

export type Prop =
  | "place"      // 가서 설 수 있는 자리(가구·가전)
  | "surface"    // 위에 물건을 놓을 수 있는 면
  | "openable"   // 문이 있어 열고 닫는 그릇(닫혀 있으면 안의 것을 못 꺼낸다)
  | "container"  // 안에 물건을 넣을 수 있다
  | "device"     // 가전 연결로 켜고 끈다
  | "seat"       // 사람이 앉거나 눕는 자리
  | "graspable"  // 손으로 집을 수 있는 작은 물건
  | "fillable"   // 따라 담을 수 있는 그릇(컵)
  | "pourable";  // 따를 수 있는 마실 것이 든 물건(병·팩)

export const KIND_PROPS: Record<string, Prop[]> = {
  // 가구
  sofa: ["place", "seat", "surface"], armchair: ["place", "seat"], bed_single: ["place", "seat", "surface"], bed_queen: ["place", "seat", "surface"],
  dining_chair: ["place", "seat"], chair: ["place", "seat"],
  coffee_table: ["place", "surface"], dining_table: ["place", "surface"], desk_small: ["place", "surface"], tv_stand: ["place", "surface"],
  bookcase: ["place", "surface"], dresser: ["place", "surface"], counter: ["place", "surface"], sink_counter: ["place", "surface"],
  induction_counter: ["place", "surface", "device"], vanity: ["place", "surface"],
  storage_cabinet: ["place", "openable", "container"], dish_cabinet: ["place", "openable", "container"], kitchen_cabinet: ["place", "openable", "container"],
  wardrobe: ["place", "openable", "container"], shoe_cabinet: ["place", "openable", "container"],
  toilet: ["place"], tub: ["place"], robot_dock: ["place"], vacuum_dock: ["place"], wall_pad: ["place"],
  // 가전
  fridge: ["place", "openable", "container"], kimchi_fridge: ["place", "openable", "container"], freezer: ["place", "openable", "container"],
  washer: ["place", "openable", "container", "device"], dryer: ["place", "openable", "container", "device"],
  tv: ["place", "device"], stand_ac: ["place", "device"], wall_ac: ["place", "device"], air_purifier: ["place", "device"],
  ceiling_light: ["device"], downlight: ["device"], robot_vacuum: ["device"],
  // 작은 물건(카메라가 보는 것)
  beer_can: ["graspable"], remote: ["graspable"], book: ["graspable"], laundry: ["graspable"], kimchi: ["graspable"], ice_cream: ["graspable"],
  cup: ["graspable", "fillable"], milk: ["graspable", "pourable"], water_bottle: ["graspable", "pourable"], juice: ["graspable", "pourable"],
};

export function kindOf(type: string): string {
  return KIND_PROPS[type] ? type : type.replace(/_\d+$/, "");
}

export function propsOf(type: string): Prop[] {
  return KIND_PROPS[kindOf(type)] ?? [];
}
