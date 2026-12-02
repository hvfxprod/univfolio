# UnivFolio LOG.md

Git 커밋 이력(`main` 브랜치, 총 33개 커밋, `2026-09-14` ~ `2026-12-03`)을 기반으로 정리한 UnivFolio의 개발 로그입니다.  
Antigravity 등 AI 에이전트와 팀원이 프로젝트의 발전 과정, 아키텍처 전환 내역, 최근 변경 사항을 빠르게 파악할 때 이 문서를 기준으로 삼습니다.

- **기준 브랜치 / 최신 커밋**: `main` @ `a662870` (`2026-12-03T05:27:13+09:00`)
- **원격 대비 상태 (기록 시점)**: `origin/main` 대비 로컬 2개 커밋 앞섬 (`7c602dd`, `a662870`), 미추적 디렉터리 `deliverables/` 존재
- **주요 문서**: [README.md](README.md), [DESIGN.md](DESIGN.md), [docs/postgresql-migration.md](docs/postgresql-migration.md)

---

## 1. 시기·기능별 개발 마일스톤

### Phase 1. 프로토타입, 블록 에디터 및 SQLite 영속화 (`2026-09-14` ~ `2026-09-16`)
- **초기 프로토타입 & 컨테이너 기반 구축** (`63f3dda`, `05bebf3`): React + TypeScript + Vite 기반 UnivFolio 프로토타입, Docker/Nginx 배포 구성 및 GitHub Actions CI 워크플로우를 구축하고 정적 프론트엔드에서 미사용 Express 의존성을 제거했습니다.
- **시각적 블록 에디터 도입** (`7363395`): 기존 폼 기반 업로드 화면을 블록 단위 시각 에디터(`PortfolioEditorModal`, `PortfolioBlocks`)로 교체했습니다.
- **SQLite 영속 저장소 & API 서버 추가** (`4a2e69c`): Node.js API 서버(`server/index.mjs`)와 SQLite + Docker 볼륨 기반 영속 저장, 초기 시드 마이그레이션 및 API 테스트(`server/api.test.mjs`)를 구축했습니다.
- **리치 미디어·링크 확장** (`b8c06e1`, `c4e560f`): 자유 형식 링크 버튼(`ProjectLinks`), YouTube/Vimeo 영상 임베드(`VideoEmbed`), 달력 기반 제작 기간 선택, GitHub·RISS·일반 웹 링크 실시간 프리뷰 카드(`LinkPreview`)를 추가했습니다.

### Phase 2. 회원 승인제, 보안 세션 및 내비게이션 정비 (`2026-09-21` ~ `2026-09-22`)
- **관리자 승인 기반 회원제** (`e81efe6`): 가입 신청 → 관리자 승인(`/admin`) → 세션 인증 흐름(`server/auth.mjs`, `server/admin.mjs`, `AuthGate`, `AdminPage`)과 인증 테스트를 도입했습니다.
- **진입점 단순화 & 프로필 이미지 영속화** (`df01bb1`, `1d04a47`): 헤더·업로드 진입 경로를 간소화하고 아바타 이미지 저장을 영속화했으며, 불필요한 캡션을 정리했습니다.
- **브라우저 히스토리 동기화** (`f9624d6`): 탭 전환과 포트폴리오 패널 열람 상태를 브라우저 내비게이션 히스토리(`src/utils/navigation.ts`)와 연동해 뒤로가기 동작을 지원했습니다.

### Phase 3. 서울예대 브랜딩, 에디토리얼 풀페이지 UX 및 공유 프로필 (`2026-10-04` ~ `2026-10-12`)
- **프로필 카드 & 대학 브랜딩 적용** (`f9e1f0e`, `d4f86bd`, `176793e`): 애니메이션 프로필 카드(`ProfileCard.css`)와 게시글·연락처 관리 기능을 추가하고, 서울예술대학교(`UniversityBrand`) 브랜딩을 반영하며 레거시 UI와 상단 멤버십 공지 바를 제거했습니다.
- **작품 상세 풀페이지 & 에디토리얼 개편** (`820acb6`, `8ad7cdc`, `33b9a1f`): 작품 상세를 모달(`PortfolioDetailModal`)에서 풀페이지(`PortfolioDetailPage`)로 전환하고, 에디토리얼 분할 히어로 레이아웃과 반응형 작성자 카드 간격을 다듬었습니다.
- **탐색 화면 개선 & 인기 작품 배너** (`a0147e4`, `afe1ddf`, `429f0c8`, `56ee0d3`): 업로드 버튼을 검색창 옆으로 이동하고, 최근 인기 프로젝트 자동 슬라이드 배너(`TrendingBanner`)를 추가한 뒤 인디케이터 제거 및 제목·게시자 중심 텍스트 단순화를 진행했습니다.
- **크리에이터 프로필 & 익명 공유** (`02ee8d6`, `5a1e58f`): 크리에이터별 풀페이지 갤러리(`ProfilePage`)를 추가하고, 공개 필드만 API로 반환하는 익명 공유 프로필(`SharedProfilePage`, `server/public-profile.mjs`)을 구현했습니다.

### Phase 4. PostgreSQL 17 전환, Supabase Studio 및 관리자 보안 강화 (`2026-11-02` ~ `2026-11-30`)
- **DB 브라우저 및 PostgreSQL 17 전환** (`4958e2f`, `fc85d33`, `287b4ec`): 관리자용 읽기 전용 SQLite 브라우저를 잠시 도입했다가, 저장소를 PostgreSQL 17(JSONB `records.data`)로 전환하고 내부 운영용 Supabase Studio(`compose.yaml`, `docker/studio.conf`, `server/migrate-sqlite.mjs`) 및 읽기 전용 Studio DB 역할을 구성했습니다.
- **운영 서버 컷오버 스크립트** (`f99b728`): TrueNAS 환경에서 SQLite → PostgreSQL 전환 및 실패 시 SQLite 롤백을 지원하는 배포 스크립트(`scripts/deploy-postgresql.sh`)를 추가했습니다.
- **관리자 2차 인증(Google OTP) & 운영 복구 도구** (`bf26c52`, `cad3e31`, `5ab2697`): 관리자 접근 시 TOTP 인증(`server/admin-otp.mjs`, `AdminOtpGate`)을 필수로 적용하고, 도메인 장애 시 신뢰된 내부 HTTP Origin 허용(`cad3e31`) 및 콘솔 관리자 비밀번호 재설정 스크립트(`server/reset-admin-password.mjs`)를 추가했습니다.

### Phase 5. 운영 안정화, 데모 커피챗·화상실, 보안 헤더 및 디자인 규격화 (`2026-12-02` ~ `2026-12-03`)
- **컨테이너 로그 용량 제한** (`ab018d6`): 모든 Docker Compose 서비스에 `json-file` 로그 로테이션(`3 files x 20 MB`)을 적용해 디스크 고갈로 인한 리버스 프록시 장애를 방지했습니다.
- **데모 커피챗 & 화상실** (`9460f80`): 커피챗 탭(`CoffeeChatSection`), 작품 페이지 요청 모달(`CoffeeChatModal`), 로컬 카메라·시뮬레이션 상대·채팅·화면 공유를 지원하는 화상실(`VideoCallRoom`)을 추가했습니다(브라우저 `localStorage` 기반 데모).
- **Nginx 브라우저 보안 헤더 강화** (`7c602dd`): 공유 스니펫(`docker/security-headers.conf`)으로 `CSP`(YouTube/Vimeo 임베드만 허용), `X-Frame-Options`, `HSTS`, `Referrer-Policy`, `Permissions-Policy`를 전송하고 DB 관리 게이트웨이의 Nginx 버전 노출을 차단했습니다.
- **디자인 시스템 문서화** (`a662870`): 실제 코드 기준 컬러, 타이포그래피, 레이아웃, 컴포넌트, 인터랙션 및 상태 규칙을 `DESIGN.md`로 정리했습니다.

---

## 2. 아키텍처 변화 요약

| 영역 | 초기 (`2026-09-14`) | 중기 (`2026-09-16` ~ `10-12`) | 현재 (`2026-11-02` ~ `12-03`) |
|---|---|---|---|
| **저장소** | 프론트엔드 목업 (`src/data/mockData.ts`) | SQLite + Docker 볼륨 (`univfolio_data`) | PostgreSQL 17 (`univfolio_postgres`, JSONB) + 내부 Supabase Studio |
| **인증·운영 보안** | 클라이언트 모달 (`PortalAuthModal`) | 관리자 승인제 + 세션 쿠키 (`server/auth.mjs`) | 관리자 Google OTP 2FA + 콘솔 비밀번호/OTP 초기화 + Nginx 보안 헤더 |
| **주요 화면 구조** | 모달 중심 탐색·상세·업로드 | 블록 에디터 + 에디토리얼 풀페이지(`PortfolioDetailPage`) + 크리에이터/공유 프로필 | 데모 커피챗·화상실(`VideoCallRoom`) 추가, `DESIGN.md` 규격 정립 |
| **배포·인프라** | 단일 Nginx 정적 컨테이너 | Nginx + Node.js API + 영속 볼륨 | `web` / `api` / `db` / `meta` / `studio` / `studio-gateway` 멀티 컨테이너 + 로그 제한 |

---

## 3. 전체 Git 커밋 타임라인 (최신순, 33건)

| 날짜 (KST) | 커밋 | 작성자 | 커밋 메시지 (원문) | 핵심 변경 요약 (변경 파일 수 / 증감) |
|---|---|---|---|---|
| `2026-12-03 05:27` | `a662870` | `hvfxprod` | Document the UI design system in DESIGN.md | 코드 기준 UI 디자인 시스템 문서 `DESIGN.md` 작성 (1 file, +239) |
| `2026-12-03 05:27` | `7c602dd` | `hvfxprod` | Add browser security headers to the web nginx | Nginx 공유 보안 헤더(`CSP`, `HSTS`, `X-Frame-Options` 등) 및 Studio 게이트웨이 버전 숨김 (4 files, +16) |
| `2026-12-02 12:31` | `9460f80` | `hvfxprod` | Add demo coffee chat requests and video call room | 커피챗 탭·요청 모달·화상실(`VideoCallRoom`, `localStorage` 데모) 추가 (8 files, +446 / -14) |
| `2026-12-02 12:16` | `ab018d6` | `hvfxprod` | Limit container log size to prevent Docker disk exhaustion | `compose.yaml` 전체 서비스에 `json-file` 로그 크기 제한(20MB x 3) 적용 (1 file, +14) |
| `2026-11-30 14:08` | `5ab2697` | `hvfxprod` | Add console workflow to reset administrator password | CLI 관리자 비밀번호 초기화 스크립트(`server/reset-admin-password.mjs`) 및 테스트 추가 (4 files, +34 / -1) |
| `2026-11-30 13:53` | `cad3e31` | `hvfxprod` | Allow trusted internal HTTP origin during domain outage | 도메인 장애 대비 신뢰된 내부 HTTP Origin 허용 로직 추가 (4 files, +16 / -8) |
| `2026-11-05 13:34` | `bf26c52` | `hvfxprod` | Require Google Authenticator verification for administrator access | 관리자 로그인 Google Authenticator(OTP) 2차 인증 및 초기화 스크립트 도입 (13 files, +490 / -7) |
| `2026-11-04 21:12` | `f99b728` | `hvfxprod` | Add TrueNAS PostgreSQL cutover with SQLite rollback | TrueNAS 운영 환경용 PostgreSQL 컷오버·SQLite 롤백 스크립트 작성 (1 file, +108) |
| `2026-11-02 14:13` | `287b4ec` | `hvfxprod` | Verify Studio database queries and configure read-only connection role | Studio DB 읽기 전용 연결 역할 구성 및 검증 스크립트(`scripts/check-studio.mjs`) 추가 (4 files, +20 / -2) |
| `2026-11-02 14:11` | `fc85d33` | `hvfxprod` | Migrate storage to PostgreSQL and add internal Supabase Studio | SQLite → PostgreSQL 17 저장소 전환, 마이그레이션 도구 및 내부 Supabase Studio 연동 (28 files, +749 / -350) |
| `2026-11-02 13:17` | `4958e2f` | `hvfxprod` | Add administrator read-only SQLite database browser | 관리자 전용 읽기 전용 SQLite DB 브라우저 UI/API 추가 (8 files, +127 / -2) |
| `2026-10-12 15:08` | `5a1e58f` | `hvfxprod` | Add anonymous profile sharing with public-only API responses | 공개 정보만 반환하는 익명 프로필 공유 페이지 및 API 구현 (7 files, +107 / -2) |
| `2026-10-11 15:29` | `02ee8d6` | `hvfxprod` | Add full-page creator profiles with portfolio galleries | 포트폴리오 갤러리가 포함된 풀페이지 크리에이터 프로필(`ProfilePage`) 추가 (3 files, +71 / -11) |
| `2026-10-11 15:21` | `56ee0d3` | `hvfxprod` | Simplify banner text to project title and publisher | 인기 배너 텍스트를 작품 제목과 게시자 정보로 단순화 (1 file, +1 / -5) |
| `2026-10-11 15:14` | `429f0c8` | `hvfxprod` | Automatically slide popular banners without navigation indicators | 인디케이터 없이 인기 배너가 자동 슬라이드되도록 개선 (1 file, +23 / -15) |
| `2026-10-11 15:11` | `afe1ddf` | `hvfxprod` | Add recent popular project banner to explore page | 탐색 페이지에 최근 인기 프로젝트 배너(`TrendingBanner`) 추가 (2 files, +56) |
| `2026-10-11 15:07` | `a0147e4` | `hvfxprod` | Move upload action beside portfolio search | 작업 업로드 버튼을 포트폴리오 검색 영역 옆으로 이동 (2 files, +19 / -12) |
| `2026-10-04 17:24` | `33b9a1f` | `hvfxprod` | Fix author card spacing and responsive content wrapping | 작품 상세 내 작성자 카드 간격 및 반응형 텍스트 줄바꿈 수정 (2 files, +34 / -9) |
| `2026-10-04 17:21` | `8ad7cdc` | `hvfxprod` | Refine project pages with editorial split hero and readable content width | 작품 상세 페이지를 에디토리얼 분할 히어로와 가독성 중심 본문 폭으로 개선 (2 files, +82 / -31) |
| `2026-10-04 16:49` | `820acb6` | `hvfxprod` | Show portfolio details as full pages instead of modal cards | 포트폴리오 상세 화면을 모달 카드에서 풀페이지(`PortfolioDetailPage`)로 전환 (2 files, +48 / -30) |
| `2026-10-04 16:46` | `176793e` | `hvfxprod` | Remove header membership notice bar | 헤더 상단의 멤버십 안내 바 제거 (1 file, +1 / -26) |
| `2026-10-04 16:43` | `d4f86bd` | `hvfxprod` | Update university branding and remove legacy import UI | 서울예술대학교 브랜딩 자산(`UniversityBrand`) 적용 및 레거시 임포트 UI 제거 (5 files, +33 / -48) |
| `2026-10-04 16:28` | `f9e1f0e` | `hvfxprod` | Add animated profile card with posts and contact management | 애니메이션 프로필 카드(`ProfileCard.css`) 및 게시글·연락처 관리 기능 추가 (9 files, +232 / -26) |
| `2026-09-22 18:23` | `f9624d6` | `hvfxprod` | Track tabs and portfolio panels in browser navigation history | 탭 및 포트폴리오 패널 상태를 브라우저 방문 기록에 동기화 (3 files, +58 / -31) |
| `2026-09-21 17:08` | `1d04a47` | `hvfxprod` | Remove creative network caption from project details | 작품 상세 화면의 크리에이티브 네트워크 캡션 문구 제거 (1 file, -3) |
| `2026-09-21 16:46` | `df01bb1` | `hvfxprod` | Simplify upload entry and header, add persistent profile images | 업로드 진입점·헤더 단순화 및 프로필 아바타 이미지 영속화 (11 files, +104 / -91) |
| `2026-09-21 14:21` | `e81efe6` | `hvfxprod` | Add admin-approved membership, secure sessions and member administration | 관리자 승인제 회원가입, 보안 세션 및 회원 관리 기능 구현 (28 files, +413 / -460) |
| `2026-09-16 04:28` | `c4e560f` | `hvfxprod` | Show live preview cards for GitHub RISS and arbitrary web links | GitHub·RISS·일반 웹 링크용 실시간 프리뷰 카드(`LinkPreview`) 추가 (7 files, +45 / -13) |
| `2026-09-16 04:18` | `b8c06e1` | `hvfxprod` | Add custom link buttons, video embeds and calendar project periods | 커스텀 링크 버튼, 영상 임베드, 달력 기반 제작 기간 입력 추가 (12 files, +183 / -77) |
| `2026-09-16 04:06` | `4a2e69c` | `hvfxprod` | Persist application data in SQLite with Docker volume and migration | Node.js API 서버 및 SQLite + Docker 볼륨 영속화·시드 마이그레이션 구현 (20 files, +394 / -238) |
| `2026-09-16 03:57` | `7363395` | `hvfxprod` | Replace portfolio upload form with visual block editor | 기존 업로드 폼을 시각적 블록 에디터로 교체 (10 files, +253 / -689) |
| `2026-09-14 13:41` | `05bebf3` | `hvfxprod` | Remove unused Express dependency from static frontend | 정적 프론트엔드 패키지에서 미사용 Express 의존성 제거 (2 files, +4 / -964) |
| `2026-09-14 13:40` | `63f3dda` | `hvfxprod` | Add UnivFolio prototype with Docker deployment and CI | UnivFolio 초기 프로토타입, Docker 배포 및 GitHub Actions CI 구성 (28 files, +8976) |

