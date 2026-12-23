#!/bin/bash
# judge5.sh TRACE_DIR OUT: every rule on every trace, then the registered criteria and the reported tables, pooled figures only, into OUT.
# OUT exists only if every step ended well and both verdicts and the last line are in it; otherwise the exit code is not 0 and only the
# step that broke is named. Plain commands under set -e: no group before || or in an if, where bash would go on after a failure.
# BREATH5: another vocalotl-breath5 (tests).
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd)
BIN=${BREATH5:-$H/target/release/vocalotl-breath5}
W=$(mktemp -d)
step=rules
trap 'e=$?; rm -rf "$W"; [ $e = 0 ] || echo "judging broke ($step)"' EXIT
RULES=$(python3 -I "$H/criteria5.py" rules)
step=sim
i=0
for f in "$1"/*.jsonl; do
  "$BIN" sim --rules "$RULES" --out "$W/sim_$i" "$f" >/dev/null 2>&1
  i=$((i + 1))
done
step=criteria
python3 -I "$H/criteria5.py" judge "$W"/sim_* >"$W/out" 2>/dev/null
for step in rules places off; do
  python3 -I "$H/score5.py" $step "$W"/sim_* >>"$W/out" 2>/dev/null
done
step=verdict
echo "END OF FIGURES" >>"$W/out"
test "$(grep -cE '^VERDICT breathiness: (NOT )?ALL PASS$' "$W/out")" = 1
test "$(grep -cE '^VERDICT resonance: (NOT )?ALL PASS$' "$W/out")" = 1
mv "$W/out" "$2"
