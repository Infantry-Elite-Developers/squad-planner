#!/bin/bash
set -Eeuo pipefail

HOME_DIR=${HOME_DIR:-/opt/squad-probe}
REPO=${REPO:-Infantry-Elite-Developers/squad-planner}
REF=${REF:-main}
BRANCH=fix/game-data
APP=403240
DRY=${DRY:-}
FORCE=${FORCE:-}
CONFIG=${CONFIG:-/etc/squad-game-watch}

exec 9>"$HOME_DIR/watch.lock"
flock -n 9 || exit 0

[ -f "$CONFIG/env" ] && . "$CONFIG/env"
keep=$HOME_DIR/keep
work=$HOME_DIR/work
done_file=$HOME_DIR/watch.done
sorry_file=$HOME_DIR/watch.sorry
mkdir -p "$keep" "$work"
step="старт"
build=""

say() {
  if [ -n "$DRY" ]; then
    printf -- '--- сообщение бота\n%s\n---\n' "$1"
    return
  fi
  docker exec -i -e TEXT="$1" -e CHANNEL="$CHANNEL" "$BOT" python - <<'PY'
import json, os, urllib.request
body = {"content": os.environ["TEXT"][:1900], "allowed_mentions": {"parse": []}}
urllib.request.urlopen(urllib.request.Request(
    f"https://discord.com/api/v10/channels/{os.environ['CHANNEL']}/messages",
    json.dumps(body).encode(),
    {
        "Authorization": "Bot " + os.environ["DISCORD_TOKEN"],
        "Content-Type": "application/json",
        "User-Agent": "DiscordBot (https://discord.com, 1.0)",
    },
), timeout=20)
PY
}

failed() {
  trap - ERR
  echo "сорвалось: $step"
  if [ -n "$build" ] && [ "$(cat "$sorry_file" 2>/dev/null)" != "$build" ]; then
    say "Вышла сборка Squad $build, но обновить данные планера не вышло. Шаг: $step. Попробую снова через час." || true
    [ -n "$DRY" ] || echo "$build" >"$sorry_file"
  fi
  exit 1
}
trap failed ERR

steam() {
  docker run --rm --memory 1g --cpus 1 -v "$HOME_DIR/server:/data" \
    -v "$HOME_DIR/steam:/root/.local/share/Steam" steamcmd/steamcmd:latest "$@"
}
node() {
  docker run --rm --memory 1500m --cpus 1.5 -v "$work:/work" -w /work/repo node:24-slim "$@"
}

latest=$(steam +login anonymous +app_info_update 1 +app_info_print "$APP" +quit 2>/dev/null |
  tr -d '\t\r' | sed -n '/^"branches"$/,$p' | sed -n '/^"public"$/,/^}$/p' |
  sed -n 's/^"buildid""\([0-9]*\)"$/\1/p' | head -1) || true
if [ -z "$latest" ]; then
  echo "$(date '+%F %T') Steam не ответил"
  exit 0
fi
if [ "$latest" = "$(cat "$done_file" 2>/dev/null)" ] && [ -z "$FORCE" ]; then
  exit 0
fi
build=$latest
echo "$(date '+%F %T') сборка $build"

raw=$keep/$build.raw.gz
if [ ! -f "$raw" ]; then
  step="скачать сборку"
  steam +force_install_dir /data +login anonymous +app_update "$APP" +quit >"$HOME_DIR/steam.log" 2>&1
  got=$(sed -n 's/.*"buildid"[^0-9]*\([0-9]*\).*/\1/p' "$HOME_DIR/server/steamapps/appmanifest_$APP.acf")
  [ "$got" = "$build" ]
  step="достать данные"
  docker run --rm --memory 1800m --cpus 1.5 \
    -v "$HOME_DIR/server/SquadGame/Content/Paks:/game:ro" -v "$keep:/out" \
    -v "$HOME_DIR/src/Probe/bin/Release/net10.0:/app:ro" \
    mcr.microsoft.com/dotnet/sdk:10.0 dotnet /app/Probe.dll /game "/out/$build.part" \
    '/(Gameplay_?Layer(s|_?Data)|Maps/Layers)/|^/Game/Settings/|/(ESQ|SQE)[A-Za-z]+$' \
    '^/Game/(Settings|Vehicles|Blueprints|Gameplay)/|/(Gameplay_?Layer|Maps/Layers)' \
    >"$HOME_DIR/dump.log" 2>&1
  gzip -t "$keep/$build.part"
  mv "$keep/$build.part" "$raw"
fi

step="узнать номер патча"
patch_file=$keep/$build.patch
if [ ! -s "$patch_file" ]; then
  bin=$HOME_DIR/server/SquadGame/Binaries/Linux/SquadGameServer
  { LC_ALL=C grep -aoP -m3 'S\x00q\x00u\x00a\x00d\x00/\x00v\x00([0-9.]\x00)+' "$bin" || true; } |
    tr -d '\000' | sed -n '1s#^Squad/v##p' >"$patch_file"
  [ -s "$patch_file" ]
fi
patch=$(cat "$patch_file")

step="взять свежий планер"
rm -rf "$work/repo"
git clone -q --depth 1 --branch "$REF" "https://github.com/$REPO.git" "$work/repo"
cd "$work/repo"
was=$(sed -n 's/.*"build": *"\([0-9]*\)".*/\1/p' src/data/game.json)
shown=$(sed -n 's/.*"patch": *"\([0-9.]*\)".*/\1/p' src/data/game.json)
if [ "$was" = "$build" ] && [ -z "$FORCE" ]; then
  echo "$build" >"$done_file"
  exit 0
fi
[ -f "$keep/$was.raw.gz" ]
cp "$keep/$was.raw.gz" "$work/before.raw.gz"
cp "$raw" "$work/after.raw.gz"

step="собрать данные"
node sh -c 'npm ci --ignore-scripts --no-audit --no-fund --loglevel=error &&
  npm run -s game -- /work/before.raw.gz /work/before &&
  npm run -s game -- /work/after.raw.gz /work/after'
rm -f "$work/report"
code=0
trap - ERR
set +e
node npm run -s data -- --before /work/before --after /work/after \
  --patch "$patch" --build "$build" --report /work/report
code=$?
set -e
trap failed ERR
if [ "$code" = 3 ]; then
  say "$(cat "$work/report")"
  [ -n "$DRY" ] || echo "$build" >"$done_file"
  exit 0
fi
[ "$code" = 0 ]

step="открыть PR"
if [ "$patch" = "$shown" ] && git diff --quiet -- . ':!src/data/game.json'; then
  echo "данные не поменялись"
  [ -n "$DRY" ] || echo "$build" >"$done_file"
  exit 0
fi
title="fix: data matches game patch $patch"
if [ -n "$DRY" ]; then
  git diff --stat
  say "Вышел патч $patch. $title"$'\n'"$(cat "$work/report")"
  exit 0
fi
git add -A src tools/game-layers.json
git -c user.name="$AUTHOR" -c user.email="$EMAIL" commit -qm "$title"
git -c credential.helper= \
  -c credential.helper="!f() { echo username=x-access-token; echo password=\$(cat $CONFIG/token); }; f" \
  push -qf "https://github.com/$REPO.git" "HEAD:refs/heads/$BRANCH"
api() {
  curl -sSf -H @<(printf 'Authorization: Bearer %s\n' "$(cat "$CONFIG/token")") \
    -H 'Accept: application/vnd.github+json' "$@"
}
body=$(TITLE=$title HEAD=$BRANCH python3 -c '
import json, os, sys
print(json.dumps({"title": os.environ["TITLE"], "head": os.environ["HEAD"], "base": "main", "body": sys.stdin.read()}))' <"$work/report")
pulls=https://api.github.com/repos/$REPO/pulls
open=$(api "$pulls?state=open&head=${REPO%%/*}:$BRANCH" |
  python3 -c 'import json, sys; p = json.load(sys.stdin); print(p[0]["number"] if p else "")')
if [ -n "$open" ]; then
  link=$(api -X PATCH "$pulls/$open" -d "$body")
else
  link=$(api -X POST "$pulls" -d "$body")
fi
link=$(python3 -c 'import json, sys; print(json.load(sys.stdin)["html_url"])' <<<"$link")
echo "$build" >"$done_file"
rm -f "$sorry_file"
step="написать в Discord"
say "Вышел патч $patch, данные планера готовы, посмотрите и влейте: $link"$'\n'"$(cat "$work/report")"
