#!/usr/bin/env bash
set -Eeuo pipefail
project=${1:-/mnt/Theh_1/HVFX_DEV/univfolio-main}
studio_ip=${2:-192.168.0.5}
stage=$(cd -- "$(dirname -- "$0")/.." && pwd)
[[ $(id -u) == 0 ]] || { echo 'Run this script from the server root shell (sudo bash ...).'; exit 1; }
[[ -d "$project" && "$stage" != "$project" ]] || { echo 'A separate staging source directory is required.'; exit 1; }
project=$(realpath "$project")
exec 9>/run/univfolio-postgresql-deploy.lock
flock -n 9 || { echo 'Another deployment is running.'; exit 1; }
exec > >(tee -a "$stage/deploy.log") 2>&1
echo "[$(date -Iseconds)] PostgreSQL deployment preflight"
cd "$project"
old_api=$(docker compose ps -q api)
old_web=$(docker compose ps -q web)
[[ -n "$old_api" && -n "$old_web" ]] || { echo 'Existing API/web containers were not found. No changes made.'; exit 1; }
export COMPOSE_PROJECT_NAME
COMPOSE_PROJECT_NAME=$(docker inspect "$old_api" --format '{{ index .Config.Labels "com.docker.compose.project" }}')
legacy_volume=$(docker inspect "$old_api" --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}')
[[ "$legacy_volume" == univfolio_data ]] || { echo 'Unexpected legacy database volume. Inspect before migrating.'; exit 1; }
python3 - "$project" "$stage" "$studio_ip" <<'PY'
import json,pathlib,sys,socket
project,stage=map(pathlib.Path,sys.argv[1:3])
manifest=stage/'previous-source-sha256.json'
if not manifest.exists():raise SystemExit('Missing previous-source-sha256.json; compare production sources before deployment.')
import hashlib
for name,digest in json.loads(manifest.read_text()).items():
    path=project/name
    if not path.is_file() or hashlib.sha256(path.read_bytes().replace(b'\r\n',b'\n')).hexdigest()!=digest:
        raise SystemExit('Production source changed: '+name)
with socket.socket() as sock:sock.bind((sys.argv[3],18081))
print('Source comparison and private Studio port check passed.')
PY
stamp=$(date +%Y%m%d-%H%M%S)
backup="/root/univfolio-backups/$stamp"
mkdir -p "$backup"
chmod 700 /root/univfolio-backups "$backup"
tar --exclude='./node_modules' --exclude='./.git' --exclude='./data' -czf "$backup/source.tar.gz" .
docker image tag "$(docker inspect "$old_api" --format '{{.Image}}')" "univfolio-api:sqlite-$stamp"
docker image tag "$(docker inspect "$old_web" --format '{{.Image}}')" "univfolio:sqlite-$stamp"
stopped=0
rollback() {
  result=$?
  trap - ERR
  set +e
  echo "Deployment failed (exit $result). Backups: $backup"
  if [[ "$stopped" == 1 ]]; then
    docker compose stop api web meta studio studio-gateway db
    python3 - "$project" "$backup/source.tar.gz" <<'PY'
import pathlib,tarfile,sys
root=pathlib.Path(sys.argv[1]).resolve()
with tarfile.open(sys.argv[2]) as archive:
    for member in archive:
        target=(root/member.name).resolve()
        if not target.is_relative_to(root):raise RuntimeError('Unsafe backup path')
        if member.isdir():target.mkdir(parents=True,exist_ok=True)
        elif member.isfile():
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(archive.extractfile(member).read())
PY
    docker image tag "univfolio-api:sqlite-$stamp" univfolio-api:local
    docker image tag "univfolio:sqlite-$stamp" univfolio:local
    docker compose up -d --no-build --wait --wait-timeout 90 web api
    echo 'Rollback attempted. Check the original API health before further work.'
  else
    echo 'The existing service was not stopped.'
  fi
  exit "$result"
}
trap rollback ERR
docker pull node:24-alpine
docker pull alpine:3.22
docker run --rm -v "$project:/work" -v "$stage/scripts:/setup:ro" -w /work node:24-alpine node /setup/setup-database.mjs
python3 - "$project/.env" "$studio_ip" <<'PY'
import pathlib,sys,re
p=pathlib.Path(sys.argv[1]);text=p.read_text()
for key,value in {'STUDIO_BIND':sys.argv[2],'STUDIO_PORT':'18081','STUDIO_PUBLIC_URL':'http://'+sys.argv[2]+':18081'}.items():
    text=re.sub(r'^'+key+r'=.*$',key+'='+value,text,flags=re.M)
p.write_text(text)
PY
docker compose --project-directory "$stage" --env-file "$project/.env" -f "$stage/compose.yaml" pull db meta studio studio-gateway
docker compose --project-directory "$stage" --env-file "$project/.env" -f "$stage/compose.yaml" build api web
echo 'Images ready. Stopping web/API for the database snapshot.'
stopped=1
docker compose stop web api
docker run --rm -v univfolio_data:/data:ro alpine:3.22 tar cz -C /data . > "$backup/sqlite-volume.tar.gz"
python3 - "$stage" "$project" <<'PY'
import pathlib,sys,shutil
source,target=map(pathlib.Path,sys.argv[1:])
for path in source.rglob('*'):
    rel=path.relative_to(source)
    if any(part in {'.git','.env','.secrets','node_modules','deploy.log','previous-source-sha256.json'} for part in rel.parts):continue
    dest=target/rel
    if path.is_dir():dest.mkdir(parents=True,exist_ok=True)
    elif path.is_file():dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(path,dest)
for name in ['server/database-browser.mjs','server/database-browser.test.mjs','src/components/DatabaseBrowser.tsx']:
    (target/name).unlink(missing_ok=True)
PY
docker compose up -d --wait --wait-timeout 120 db
docker compose --profile migration run --rm migrate
docker compose up -d --wait --wait-timeout 180
docker compose exec -T api node -e "fetch('http://127.0.0.1:3001/api/health').then(async r=>{if(!r.ok)throw Error('API health failed');console.log(await r.text())})"
docker run --rm --network host -e STUDIO_CHECK_URL="http://$studio_ip:18081" -v "$project:/work:ro" -w /work node:24-alpine node scripts/check-studio.mjs
docker compose ps
stopped=0
trap - ERR
echo "[$(date -Iseconds)] DEPLOYMENT COMPLETE. Studio: http://$studio_ip:18081"
echo "Backups: $backup ; Studio login: $project/.secrets/studio-credentials.txt"
