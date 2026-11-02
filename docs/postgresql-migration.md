# SQLite → PostgreSQL / 내부 Supabase Studio

운영 서버의 프로젝트 폴더에서 실행합니다. 이전 중 웹/API를 정지하므로 잠시 서비스가 중단됩니다.
먼저 서버의 실제 코드, `.env`, 컨테이너 이름과 `univfolio_data` 볼륨을 확인하세요.
기존 코드/이미지와 SQLite 원본은 이전 검증이 끝날 때까지 보존합니다.

## 1. 업데이트 전 백업

현재 코드로 실행 중인 컨테이너가 있을 때 수행합니다.

```sh
cd /mnt/Theh_1/HVFX_DEV/univfolio-main
backup_dir="/mnt/Theh_1/HVFX_DEV/univfolio-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$backup_dir"
tar --exclude='./node_modules' --exclude='./.git' -czf "$backup_dir/source.tar.gz" .
docker image tag univfolio-api:local univfolio-api:sqlite-rollback
docker image tag univfolio:local univfolio:sqlite-rollback
docker compose stop web api
docker run --rm -v univfolio_data:/data:ro alpine tar cz -C /data . > "$backup_dir/sqlite-volume.tar.gz"
```

이 시점 이후 최신 코드를 반영합니다. 기존 `.env`를 덮어쓰지 마세요.

## 2. PostgreSQL 및 Studio 설정

```sh
docker run --rm -v "$PWD:/work" -w /work node:24-alpine node scripts/setup-database.mjs
```

`.env`의 기존 포트와 도메인을 유지하고 다음을 서버 환경에 맞게 설정합니다.

```dotenv
PORT=18080
PUBLIC_ORIGIN=https://sandbox.pixelsurgery.cloud
COOKIE_SECURE=true
STUDIO_BIND=192.168.0.5
STUDIO_PORT=18081
STUDIO_PUBLIC_URL=http://192.168.0.5:18081
```

기본 Studio 바인딩은 `127.0.0.1`입니다. 내부망 주소에만 바인딩하고 인터넷으로 포트 포워딩하지 않습니다.
내부 HTTPS 프록시가 있다면 Studio URL도 HTTPS로 설정하세요.
DB·Meta·Studio 자체 포트는 공개하지 않으며, 별도 인증을 적용한 gateway만 접속 가능합니다.
Studio 로그인 정보는 서버의 `.secrets/studio-credentials.txt`에서 확인합니다.
`.env`/`.secrets`는 저장소에 올리지 않습니다. 생성 스크립트는 기존 설정을 유지합니다.
DB 생성 후 비밀번호를 `.env`에서만 바꾸면 DB 내부 비밀번호와 달라집니다. 변경 시 DB 역할 비밀번호도 함께 갱신해야 합니다.

## 3. DB 이전

```sh
docker compose build api web
docker compose up -d db
docker compose --profile migration run --rm migrate
```

이전 도구는 다음을 수행합니다.

- SQLite 무결성 검사, `/legacy/backups/`에 일관된 SQLite 백업 생성
- 모든 기존 테이블을 하나의 PostgreSQL 트랜잭션에서 복사
- 회원 ID·비밀번호 해시·승인 상태·세션·이미지·작품·댓글·좋아요 보존
- JSON을 PostgreSQL JSONB로 변환, 테이블별 행 수 검증
- 대상에 데이터가 있거나 이미 이전한 경우 덮어쓰기 거부
- 오류 발생 시 PostgreSQL 쓰기 롤백, SQLite 원본 유지

**이전 명령이 성공했을 때만** 서비스를 시작합니다.

```sh
docker compose up -d
docker compose ps
docker compose logs --tail=100 api db studio meta studio-gateway
curl -f http://127.0.0.1:18080/api/health
```

기존 계정 로그인, 작품·이미지·좋아요, 회원 승인, 공유 프로필을 확인합니다.
Studio에서 `public.records`, `accounts`, `likes` 등의 테이블을 확인하세요.
Supabase의 Table Editor와 SQL Editor를 위한 구성입니다. Supabase Auth/Storage/Realtime은 별도 설치하지 않습니다.
`records`의 `kind`로 작품(`projects`), 프로필(`profiles`), 채용(`jobs`) 등을 구분하며 `data`는 JSONB입니다.
회원 승인은 서비스 `/admin`에서 처리해야 세션 무효화와 승인 이력도 함께 반영됩니다.

## 4. PostgreSQL 백업

```sh
docker compose exec -T db pg_dump -U postgres -d univfolio -Fc > univfolio-postgres.dump
```

덤프는 새 빈 테스트 DB에 `pg_restore`하여 복구 검증한 후 사용합니다.
기존 DB에 바로 덮어쓰지 마세요. `docker compose down -v`는 사용하지 않습니다.

## 롤백

이전 검증 중 문제가 생기면 새 서비스의 쓰기를 중단한 후 보관한 이전 소스와 SQLite 이미지로 되돌립니다.
기존 SQLite `univfolio_data` 볼륨은 그대로 있으므로 삭제하거나 PostgreSQL 볼륨으로 대체하지 않습니다.
백업 소스의 compose 설정에서 API 이미지를 `univfolio-api:sqlite-rollback`, 웹 이미지를
`univfolio:sqlite-rollback`으로 지정한 뒤 `--no-build`로 시작합니다.
PostgreSQL 전환 후 새로 작성된 자료는 SQLite에 자동 복사되지 않으므로, 운영을 재개한 뒤의 롤백은 새 자료를 별도 이전해야 합니다.
