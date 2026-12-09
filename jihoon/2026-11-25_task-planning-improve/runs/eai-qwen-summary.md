# 실험 C: EAI VirtualHome 과제 50개 (무작위, 시드 7)

모델 qwen/qwen3.7-flash · 추론 끔 · 호출 245번 · $0.0107 · 실패한 과제 0개

목표는 EAI 문제 파일의 :goal 그대로. 검사 통과 = 처음 상태에서 규칙대로 돌려 끝에 목표가 모두 참.

| 프롬프트 | raw | repair | feedback | 첫 계획 오류(통과 못 한 것) |
| --- | --- | --- | --- | --- |
| PDDL 규칙 줌 | 20% (10/50) | 84% (42/50) | 62% (31/50) | missing_step 37, affordance 1, arg_count 1, goal_unmet 1 |
| 동작 이름만 | 8% (4/50) | 66% (33/50) | 48% (24/50) | missing_step 36, affordance 9, goal_unmet 1 |

| 과제 | id | 표 raw | 표 repair | 표 feedback | 이름만 raw | 이름만 repair | 이름만 feedback |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Relax_on_sofa | 674_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Pet_cat | 437_1 | missing_step | 통과 | 통과 | missing_step | 통과 | missing_step |
| Relax_on_sofa | 379_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Work | 910_1 | missing_step | 통과 | 통과 | affordance | affordance | missing_step |
| Turn_on_light | 232_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Relax_on_sofa | 268_1 | 통과 | 통과 | 통과 | missing_step | 통과 | 통과 |
| Watch_TV | 454_2 | missing_step | 통과 | 통과 | missing_step | affordance | missing_step |
| Work | 201_2 | missing_step | 통과 | missing_step | missing_step | missing_step | missing_step |
| Drink | 317_2 | 통과 | 통과 | 통과 | missing_step | 통과 | missing_step |
| Work | 962_1 | missing_step | 통과 | missing_step | affordance | affordance | missing_step |
| Listen_to_music | 462_2 | missing_step | affordance | affordance | missing_step | 통과 | missing_step |
| Listen_to_music | 363_2 | missing_step | 통과 | missing_step | missing_step | affordance | missing_step |
| Work | 874_1 | affordance | affordance | 통과 | affordance | affordance | missing_step |
| Drink | 175_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Pick_up_phone | 553_1 | missing_step | 통과 | 통과 | missing_step | 통과 | missing_step |
| Change_TV_channel | 803_2 | missing_step | 통과 | missing_step | missing_step | affordance | missing_step |
| Drink | 510_1 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Turn_on_light | 222_1 | missing_step | 통과 | missing_step | affordance | affordance | affordance |
| Work | 232_1 | missing_step | 통과 | 통과 | affordance | affordance | missing_step |
| Wash_dishes_with_dishwasher | 856_1 | missing_step | 통과 | goal_unmet | missing_step | 통과 | missing_step |
| Turn_on_light | 780_1 | 통과 | 통과 | 통과 | 통과 | 통과 | 통과 |
| Drink | 286_2 | 통과 | 통과 | 통과 | missing_step | 통과 | missing_step |
| Relax_on_sofa | 798_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Read_book | 628_1 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Listen_to_music | 503_2 | missing_step | arg_count | affordance | missing_step | 통과 | 통과 |
| Watch_TV | 684_2 | missing_step | affordance | affordance | missing_step | affordance | missing_step |
| Drink | 488_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Wash_dishes_with_dishwasher | 783_1 | missing_step | 통과 | missing_step | missing_step | 통과 | 통과 |
| Go_to_toilet | 430_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Change_TV_channel | 188_1 | missing_step | affordance | arg_count | missing_step | 통과 | missing_step |
| Turn_on_light | 585_1 | arg_count | arg_count | arg_count | affordance | affordance | affordance |
| Turn_on_light | 737_2 | missing_step | 통과 | missing_step | affordance | affordance | missing_step |
| Watch_TV | 329_1 | missing_step | 통과 | 통과 | missing_step | affordance | missing_step |
| Wash_teeth | 313_2 | goal_unmet | 통과 | goal_unmet | missing_step | 통과 | goal_unmet |
| Watch_TV | 117_1 | missing_step | 통과 | 통과 | affordance | affordance | missing_step |
| Turn_on_light | 708_1 | 통과 | 통과 | 통과 | missing_step | 통과 | 통과 |
| Cook_some_food | 392_2 | missing_step | missing_step | goal_unmet | missing_step | goal_unmet | missing_step |
| Pick_up_phone | 241_1 | missing_step | 통과 | missing_step | missing_step | 통과 | 통과 |
| Go_to_toilet | 496_1 | 통과 | 통과 | 통과 | 통과 | 통과 | 통과 |
| Take_shower | 975_2 | 통과 | 통과 | 통과 | goal_unmet | 통과 | 통과 |
| Pick_up_phone | 601_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Pet_cat | 469_2 | 통과 | 통과 | 통과 | 통과 | 통과 | 통과 |
| Wash_dishes_with_dishwasher | 383_1 | missing_step | missing_step | goal_unmet | missing_step | affordance | missing_step |
| Pet_cat | 856_2 | missing_step | 통과 | 통과 | missing_step | 통과 | missing_step |
| Watch_TV | 459_1 | missing_step | 통과 | missing_step | affordance | affordance | missing_step |
| Relax_on_sofa | 390_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Listen_to_music | 59_1 | missing_step | 통과 | missing_step | missing_step | 통과 | 통과 |
| Read_book | 221_2 | 통과 | 통과 | 통과 | missing_step | 통과 | 통과 |
| Relax_on_sofa | 447_2 | missing_step | 통과 | 통과 | missing_step | 통과 | 통과 |
| Put_groceries_in_Fridge | 152_2 | 통과 | 통과 | 통과 | 통과 | 통과 | 통과 |
