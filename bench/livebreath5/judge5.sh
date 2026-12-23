#!/bin/bash
# judge5.sh breathiness|resonance TRACE_DIR OUT: that verdict's rules on every trace, its registered criteria, then its reported tables,
# pooled figures only, into OUT. The two verdicts are two calls that share nothing: breathiness never reads a resonance dot.
# OUT exists only if every step ended well and the verdict and the last line are in it; otherwise the exit code is not 0 and only the step
# that broke is named. Plain commands under set -e: no group before || or in an if, where bash would go on after a failure.
# BREATH5: another vocalotl-breath5 (tests).
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd)
BIN=${BREATH5:-$H/target/release/vocalotl-breath5}
WHAT=$1
W=$(mktemp -d)
step=rules
trap 'e=$?; rm -rf "$W"; [ $e = 0 ] || echo "judging $WHAT broke ($step)"' EXIT
case "$WHAT" in
  breathiness) DOTS=() ;;
  resonance) DOTS=(--dots) ;;
  *) exit 2 ;;
esac
RULES=$(python3 -I "$H/criteria5.py" rules "$WHAT")
step=sim
i=0
for f in "$2"/*.jsonl; do
  "$BIN" sim "${DOTS[@]}" --rules "$RULES" --out "$W/sim_$i" "$f" >/dev/null 2>&1
  i=$((i + 1))
done
step=criteria
python3 -I "$H/criteria5.py" judge "$WHAT" "$W"/sim_* >"$W/out" 2>/dev/null
step=tables
if [ "$WHAT" = resonance ]; then
  python3 -I "$H/dots5.py" "$W"/sim_* >>"$W/out" 2>/dev/null
else
  for step in rules places off; do
    python3 -I "$H/score5.py" $step "$W"/sim_* >>"$W/out" 2>/dev/null
  done
fi
step=verdict
echo "END OF FIGURES" >>"$W/out"
test "$(grep -cE "^VERDICT $WHAT: (NOT )?ALL PASS\$" "$W/out")" = 1
test "$(grep -c '^VERDICT' "$W/out")" = 1
mv "$W/out" "$3"
