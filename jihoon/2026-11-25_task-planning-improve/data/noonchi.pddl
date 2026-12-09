; 눈치가 VirtualHome 도메인(vh/virtualhome.pddl, 고치지 않음)에 더한 것. 이 파일만 우리가 썼다.
; 더한 까닭:
;  - hand_over: VirtualHome에는 다른 사람에게 건네는 동작이 없다(사용자가 침대에 있고 손 닿는 면이 없을 때 필요).
;  - remote_switch_on/off: 눈치 도우미는 가전을 가전 연결로 켜고 끈다. VirtualHome switch_on은 그 앞에 가야 한다(그것도 그대로 쓸 수 있다).
;  - check: 카메라로 확인하는 단계. VirtualHome은 모든 상태를 아는 시뮬레이터라 '모름'이 없다.
;  - delivered, hands_free: 목표를 짧게 쓰려고 만든 파생 술어(PDDL 2.2 :derived). 뜻은 아래 식 그대로다.
(define (domain noonchi-ext)
    (:predicates
        (has ?p ?obj - object)        ; 사람 p가 obj를 받았다
        (user_reach ?obj - object)    ; obj는 사용자 손이 닿는 면이다(트윈 좌표에서 계산)
        (connected ?obj - object)     ; obj는 눈치 가전 연결로 켜고 끈다(집 설정)
        (delivered ?obj - object)     ; 파생
        (hands_free ?char - character) ; 파생
    )

    (:derived (delivered ?obj - object)
        (or
            (exists (?p - object) (and (person ?p) (has ?p ?obj)))
            (exists (?s - object) (and (obj_ontop ?obj ?s) (user_reach ?s)))
        )
    )

    (:derived (hands_free ?char - character)
        (not (exists (?o - object) (or (holds_rh ?char ?o) (holds_lh ?char ?o))))
    )

    (:action hand_over
        :parameters (?char - character ?obj - object ?p - object)
        :precondition (and
                      (person ?p)
                      (next_to ?char ?p)
                      (or (holds_rh ?char ?obj) (holds_lh ?char ?obj))
        )
        :effect (and
                (has ?p ?obj)
                (not (holds_rh ?char ?obj))
                (not (holds_lh ?char ?obj))
        )
    )
    (:action remote_switch_on
        :parameters (?char - character ?obj - object)
        :precondition (and
                      (has_switch ?obj)
                      (connected ?obj)
                      (off ?obj)
                      (plugged_in ?obj)
        )
        :effect (and
                (on ?obj)
                (not (off ?obj))
        )
    )
    (:action remote_switch_off
        :parameters (?char - character ?obj - object)
        :precondition (and
                      (has_switch ?obj)
                      (connected ?obj)
                      (on ?obj)
        )
        :effect (and
                (off ?obj)
                (not (on ?obj))
        )
    )
    (:action check
        :parameters (?char - character ?obj - object)
        :precondition (and
                      (next_to ?char ?obj)
                      (not (closed ?obj))
        )
        :effect ()
    )
)
