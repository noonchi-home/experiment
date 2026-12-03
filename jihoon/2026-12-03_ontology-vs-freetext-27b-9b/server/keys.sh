#!/bin/bash
# 사용: keys.sh list                    이름만 보여 줌
#       keys.sh add <이름> [이름 ...]    새 키 만들고 모델을 한 번 다시 띄움(약 3~6분, 그동안 요청 실패)
#       keys.sh remove <이름> [이름 ...] 키 지우고 모델을 한 번 다시 띄움
#       keys.sh rename <옛이름> <새이름>  이름만 바꿈(키 값 그대로, 재시작 없음)
#       keys.sh show <이름>              그 사람 키를 출력(전달용; 채팅·저장소에 붙이지 말 것)
set -euo pipefail
F=/srv/noonchi/secrets/api_keys.txt
touch "$F"; chmod 600 "$F"
has() { awk -v n="$1" '$1==n {f=1} END {exit !f}' "$F"; }
case "${1:-list}" in
  list)   awk 'NF>=2 {print $1}' "$F" ;;
  add)    shift; [ $# -ge 1 ] || { echo "이름이 필요함"; exit 1; }
          for N in "$@"; do has "$N" && { echo "이미 있음: $N"; exit 1; }; done
          for N in "$@"; do echo "$N $(openssl rand -hex 24)" >> "$F"; echo "added $N"; done
          /srv/noonchi/swap.sh restart ;;
  remove) shift; [ $# -ge 1 ] || { echo "이름이 필요함"; exit 1; }
          for N in "$@"; do awk -v n="$N" '$1!=n' "$F" > "$F.tmp"; mv "$F.tmp" "$F"; chmod 600 "$F"; echo "removed $N"; done
          /srv/noonchi/swap.sh restart ;;
  rename) O="${2:?옛이름}"; N="${3:?새이름}"; has "$O" || { echo "없음: $O"; exit 1; }; has "$N" && { echo "이미 있음: $N"; exit 1; }
          awk -v o="$O" -v n="$N" '$1==o {$1=n} {print}' "$F" > "$F.tmp"; mv "$F.tmp" "$F"; chmod 600 "$F"; echo "renamed $O -> $N" ;;
  show)   N="${2:?이름}"; awk -v n="$N" '$1==n {print $2}' "$F" ;;
  *) echo "usage: $0 list|add <name...>|remove <name...>|rename <old> <new>|show <name>"; exit 1 ;;
esac
