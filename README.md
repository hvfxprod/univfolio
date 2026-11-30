# UnivFolio

React + TypeScript 작품 에디터, Node.js API, PostgreSQL 17, 내부 운영자용 Supabase Studio.

## 배포 및 기존 SQLite 이전

**기존 설치는 단순 `up --build` 전에 [PostgreSQL 이전 절차](docs/postgresql-migration.md)를 진행하세요.**
기존 SQLite 볼륨은 유지하며 이전이 완료되지 않으면 API가 시작을 거부합니다.

새 설치:

```sh
git clone https://github.com/hvfxprod/univfolio.git
cd univfolio
# 서버에 Node가 없으면 일회성 Docker로 설정 생성
docker run --rm -v "$PWD:/work" -w /work node:24-alpine node scripts/setup-database.mjs
# .env에서 PORT/PUBLIC_ORIGIN/COOKIE_SECURE 및 내부망 Studio 주소 설정
docker compose up -d --build
docker compose exec api node server/admin.mjs
```

## 저장 구조와 관리 UI

- `web`: Nginx 웹사이트, 내부 Node.js API로 `/api` 전달.
- `api`: Node.js 24 + node-postgres. 기존 로그인·가입 승인·공유 프로필 API 유지.
- `db`: PostgreSQL 17, 영구 볼륨 `univfolio_postgres`. DB 포트는 호스트에 공개하지 않음.
- `records.data`: 기존 작품·프로필·공고 데이터의 구조를 유지하는 JSONB. `kind`로 자료 종류를 구분.
- `accounts`, `likes`, `applications`, `auth_audit` 등은 각각 테이블로 관리.
- `meta`, `studio`, `studio-gateway`: 실제 Supabase Studio의 Table Editor / SQL Editor. 운영자 별도 로그인.
- 기존 `univfolio_data` 볼륨은 SQLite 원본과 이전 백업 보관용. 새 API는 이 볼륨에 쓰지 않음.
- Supabase Auth/Storage/Realtime은 설치하지 않음. Studio의 해당 메뉴는 사용 대상이 아님.
- `/admin`의 회원 승인 기능은 유지. **Supabase Studio 열기**가 `.env`의 `STUDIO_PUBLIC_URL`로 이동.
- Studio는 서비스 회원 로그인과 별개의 DB 운영 도구이며 모든 데이터 수정 권한을 가짐.
- 이미지(data URL)도 JSONB에 보존. 향후 객체 저장소 분리 가능.

## 개발 및 테스트

Node.js 24와 PostgreSQL 17을 사용합니다. API는 `DATABASE_URL` 또는 `PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD` 환경 변수가 필요합니다.

```sh
npm ci
# 환경 변수에 PostgreSQL 연결 설정 후
npm run api
# 별도 터미널
npm run dev
```

```sh
npm run lint
npm run build
# 테스트 전용 PostgreSQL 서버(CREATE DATABASE 권한 필요); 매 테스트는 별도 임시 DB 사용
TEST_DATABASE_URL=postgres://user:password@127.0.0.1:5432/postgres npm run test:api
```

테스트는 회원 승인·CSRF·권한·공유 정보 제한, 재시작 후 저장, 동시 수정,
SQLite 이전 시 원본/비밀번호/이미지 보존 및 실패 시 롤백을 검증합니다.
`docker compose down -v`는 DB 볼륨을 삭제하므로 운영 데이터가 있으면 사용하지 마세요.

## 작품 에디터 / 운영 범위

텍스트·인용문·구분선, 이미지 파일/URL, 블록 이동·복제·삭제,
굵게·정렬, 미리보기·비공개 저장을 지원합니다.
이미지는 JPG/PNG/WebP 15MB 이하, 한 번에 10장까지 선택하며 최대 1600px JPEG로 변환합니다.

이메일·비밀번호 가입 신청 → 관리자 승인 → 로그인 방식입니다.
모든 자료 API에서 세션을 검사하며 비공개 작품은 작성자와 관리자만 열람합니다.
기존 데모 자료는 유지되지만 이름/학번이 같아도 새 계정의 소유 자료로 자동 연결되지 않습니다.
구독 결제, 타 대학 유료 열람, 논문 임베드는 아직 기획 단계입니다.

참고: https://docs.docker.com/engine/storage/volumes/ / https://nodejs.org/api/sqlite.html

## 링크 버튼, 영상, 제작 기간

- 에디터의 링크 버튼에서 이름과 URL을 자유롭게 추가·삭제합니다. 기존 서비스별 링크도 자동 전환합니다.
- GitHub, RISS, YouTube, Vimeo, Figma, Behance는 도메인에 따라 아이콘/서비스 표시를 붙입니다.
- 텍스트 본문에 YouTube/Vimeo 영상 URL만 붙여넣으면 영상 블록으로 변환합니다.
  기존 글이 있으면 글을 보존하고 다음 위치에 영상을 추가합니다. 동영상 버튼으로 직접 추가할 수도 있습니다.
- 영상은 공식 iframe 플레이어를 사용합니다. 원본 제공자의 비공개/도메인 제한으로 재생이 차단될 수 있으며 원본 링크를 제공합니다.
- 하단 블록 추가 영역에서 인용문·구분선을 추가합니다.
- 제작 기간은 브라우저 달력의 월 또는 일 단위를 선택합니다. 월→일 전환 시 해당 월 1일로 변환합니다.
- 기존 자유 입력 제작 기간은 달력에서 새 값을 지정하기 전까지 유지됩니다.

플레이어 참고: https://developers.google.com/youtube/player_parameters
Vimeo 비공개 링크: https://help.vimeo.com/hc/en-us/articles/12426470858001-Embedded-player-displays-This-video-does-not-exist-message

## 일반 링크 미리보기

본문에 http/https URL만 붙여넣으면 YouTube/Vimeo는 영상으로, 그 외는 링크 카드로 변환합니다.
상·하단의 링크 미리보기 버튼으로도 추가할 수 있습니다. 버튼 설정에서도 링크 카드가 즉시 표시됩니다.
GitHub는 저장소 경로, RISS는 서비스 이름을 기본 제목으로 표시하며 사용자가 카드 제목을 변경할 수 있습니다.
미리보기는 URL 기반입니다. 외부 페이지의 실제 제목·썸네일·논문 초록을 자동 수집하지 않습니다.

## 관리자 승인 회원제

컨테이너 업데이트 후 최초 관리자만 서버 콘솔에서 생성합니다. 기본 비밀번호나 공개 관리자 가입 API는 없습니다.

```sh
docker compose exec api node server/admin.mjs
# 로컬 개발: node server/admin.mjs
```

이메일, 이름, 12자 이상 비밀번호를 입력합니다(비밀번호 입력 숨김).
관리자로 로그인하고 상단 `관리자 페이지` 또는 `/admin`에서 신청자를 확인합니다.
승인/거절/이용 정지 및 재승인, 이름·이메일·학번 검색, 처리 메모를 지원합니다.
일반 가입은 항상 member/pending이며 승인 전에는 세션을 발급하지 않습니다.
정지·거절 시 기존 세션을 폐기합니다. 승인은 서비스 이용 승인으로, 학교 학적 인증과 다릅니다.

HTTPS 운영에서는 `.env`에 다음을 설정하고 컨테이너를 다시 생성하세요.

```dotenv
PUBLIC_ORIGIN=https://sandbox.pixelsurgery.cloud
COOKIE_SECURE=true
```

PUBLIC_ORIGIN은 실제 접속 도메인(포트 포함)이어야 합니다. 설정하면 그 출처에서만 쓰기 요청을 허용합니다. 여러 주소가 필요한 비상 상황에는 쉼표로 구분해 추가할 수 있습니다. 예: `https://sandbox.pixelsurgery.cloud,http://192.168.0.5:18080`. HTTPS 요청에는 Secure 쿠키를 유지하고, 명시한 HTTP 내부망 주소에는 그 세션에 한해 일반 HttpOnly 쿠키를 발급합니다.
로컬 HTTP 테스트에서는 PUBLIC_ORIGIN을 비우고 COOKIE_SECURE=false를 사용합니다.
비밀번호는 개별 salt를 사용한 scrypt(N=32768,r=8,p=3) 해시로 저장합니다.
세션은 7일 만료, HttpOnly/SameSite 쿠키, 서버에 토큰 해시만 저장하며 변경 요청은 Origin과 CSRF 토큰을 검사합니다.
로그인 시도 제한(이메일 15회/15분, 접속 주소 100회/15분)과 가입 제한(주소 10회/15분)이 있습니다.
현재 프록시 환경에서는 주소별 제한이 프록시 전체에 적용될 수 있습니다.
accounts/sessions/auth_audit 테이블도 PostgreSQL 볼륨에 보존됩니다. `docker compose down -v`는 사용하지 마세요.
이메일 소유 확인, 이메일 알림, 셀프서비스 비밀번호 재설정은 이번 범위에 포함하지 않습니다.

### 학교 DB / SSO 확장 지점

학교 연동은 현재 `server/identity-provider.mjs`의 manual provider입니다.
계정 UUID와 학적 입력값, 이용 승인 상태를 분리했고 외부 식별자 매핑 테이블을 준비했습니다.
향후 학교의 공식 API/SSO 명세와 접근 권한이 제공되면 서버 전용 어댑터를 구현하고,
검증된 provider + subject를 account ID에 연결하면 됩니다. 이메일/학번 일치만으로 자동 연결하지 않습니다.
외부 학교 비밀번호를 현재 가입 폼에서 수집하지 않으며, 학교 동기화가 로컬 관리자를 덮어쓰지 않도록 합니다.

인증 테스트는 승인 전 차단, 역할 위조 방지, CSRF/출처 검사, 세션 폐기,
타인 작품 수정 차단, 비공개 자료 숨김, 비밀번호 해시 및 승인 이력 저장을 검증합니다.

## 프로필 카드

헤더의 프로필을 누르면 ABOUT / POSTS / CONTACT 카드가 열립니다.
- ABOUT: 자기소개, 프로필 사진, 소셜 링크 및 게시물 통계. 프로필 편집에서 사진과 소개를 저장합니다.
- POSTS: 본인 게시물 보기, 새 작업, 수정, 공개/비공개 전환, 확인 후 삭제. 에디터를 닫으면 POSTS로 돌아옵니다.
- CONTACT: 연락용 이메일·전화번호, 웹사이트·GitHub·Behance·LinkedIn 링크를 저장합니다. 로그인 이메일은 변경되지 않습니다.
이메일·전화번호는 기본 비공개이며, 공개 체크를 저장한 경우 작품 상세의 작성자 영역에 표시됩니다.
연락처는 PostgreSQL 프로필 레코드에 저장되며 기존 계정도 별도 이관 없이 사용할 수 있습니다.

## 관리자 Google OTP

관리자는 로그인한 뒤 `/admin`에서 최초 한 번 비밀번호를 다시 입력하고 Google Authenticator로 QR을 스캔합니다. 수동 설정 키도 지원합니다. 앱에 표시되는 6자리 코드로 등록을 완료해야 관리자 기능을 사용할 수 있습니다. 이후 로그인 세션마다 코드를 확인하며, 인증은 15분간 유효합니다. 일반 회원 로그인과 별도 Studio 운영자 로그인에는 영향을 주지 않습니다.

OTP 비밀키는 서버에서 AES-256-GCM으로 암호화합니다. Compose는 기존 설치의 PG_META_CRYPTO_KEY에서 용도가 분리된 키를 파생합니다. 전용 ADMIN_TOTP_KEY를 쓰려면 최초 등록 전에 충분히 긴 무작위 값으로 설정하고 백업하세요. 사용 중 키를 바꾸면 재등록이 필요합니다. 서버 시간을 자동 동기화하세요.

휴대폰 분실 시 서버 콘솔에서 `docker compose exec api node server/reset-admin-otp.mjs`를 실행합니다. 선택한 관리자의 OTP와 로그인 세션을 폐기하며 다음 로그인에서 새로 등록합니다.

관리자 비밀번호는 복호화하거나 조회할 수 없습니다. 잊은 경우 서버 콘솔에서 `docker compose exec -it api node server/reset-admin-password.mjs`를 실행해 새 비밀번호를 설정합니다. 기존 로그인 세션은 종료됩니다.
