#!/bin/sh
set -eu

release=${1:?Usage: sh release.sh RELEASE_NAME}
case "$release" in
  ''|*[!a-zA-Z0-9_-]*) echo "Invalid release name" >&2; exit 1 ;;
esac
cd "$HOME/apps/leeeo-charts-web"
exec 9>"$HOME/apps/.vm-build.lock"
flock -w 180 9
candidate="$PWD/releases/$release"
previous=$(readlink -f html)
test -d "$candidate/html"
test "$previous" != "$candidate/html"
test ! -e "$candidate/previous.txt"
(cd "$candidate/html" && sha256sum --strict -c ../manifest.sha256)

# This venv uses leeeo-company/deploy/social/requirements.lock (Pillow==13.0.0).
# System python3 has no PIL; it must never run the image metadata gate.
"$HOME/apps/social/venv/bin/python" "$HOME/.local/bin/identity_check.py" \
  gate-static "$candidate/html" --live-root html --app leeeo-charts-web

cp -p compose.yaml "$candidate/compose.before.yaml"
cp -p nginx.conf "$candidate/nginx.before.conf"
printf '%s\n' "$previous" > "$candidate/previous.txt"
ln -s "$candidate/html" html.next
mv -T html.next html
if ! docker compose up -d --wait --wait-timeout 60 --force-recreate --no-deps web ||
   ! curl -fsS --max-time 15 http://127.0.0.1:8818/ -o /dev/null; then
  ln -s "$previous" html.rollback
  mv -T html.rollback html
  docker compose up -d --wait --wait-timeout 60 --force-recreate --no-deps web
  echo "ROLLED_BACK charts" >&2
  exit 1
fi
printf 'DEPLOYED charts %s previous=%s\n' "$release" "$previous"
