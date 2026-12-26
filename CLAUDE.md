# CLAUDE.md

노션 포트폴리오를 정적 사이트(https://06171002.github.io/)로 옮기는 개인 리포. 설계 정본은 [docs/design.md](docs/design.md).

## 지켜야 할 것

- **공개 리포다.** 비공개 자료(노션 토큰, 노션 ID 매핑, 치환표, 공개 전 점검 목록)는 리포 밖 `../portfolio-private/` (`C:\dev\portfolio-private\`)에만 둔다. `.gitignore` 는 2차 안전장치일 뿐이다
- **프로젝트 내부 정보는 사이트에 싣지 않는다** (design.md 6.5): API · 테이블/컬럼/코드값 · 클래스/메서드/파일 이름 · 설정 · 인프라 사양 · 연동 업체 · 고객 도메인 · 프로젝트 소개 문서. 내가 한 일(문제 · 판단 · 결과 · 검증)만 개념 이름으로 쓴다. 이 리포의 어떤 파일에도 숨길 고유명사를 적지 않는다
- **콘텐츠 원본은 노션이다.** 사이트는 노션 원문 카드가 아니라 일반화한 **'공개용 카드' 사본**을 동기화한다. `src/content/` 의 Markdown 은 `pnpm sync` 결과물이라 손으로 고치지 말고 사본을 고친 뒤 다시 동기화한다 (학습 노트 `src/content/study/` 만 예외 — 아래)
- **학습 노트(`/study/`)는 리포에서 직접 쓴다** (design.md 6.8): 기술 블로그 글을 읽고 정리한 노트의 공개본이다. 원문 링크는 필수, 원문의 표 · 수치는 최소로, 직접 인용 대신 풀어 쓰고, 원문 팀이 한 일은 '글에서는'으로 주어를 밝힌다. **내 회사 · 프로젝트 이야기는 쓰지 않는다** — 2차 가드가 이 페이지들에는 공개 패턴 중 노션 링크만 적용하므로(금지어는 같다) 섞으면 막지 못한다
- **공개 점검 전 카드는 커밋하지 않는다.** `sync.config.ts` 의 `publish: false` 카드는 gitignore 된 `src/content/drafts/` · `public/content-assets/drafts/` 에만 쓰인다. `publish: true` 로 바꾸기 전에 `pnpm sync --check` 와 비공개 점검 목록을 확인한다 (design.md 6.7)
- 노션 토큰은 사용자가 직접 넣는다. 스크립트가 API 호출에만 읽고, 토큰 값을 화면에 출력하거나 다른 곳으로 옮기지 않는다
- 커밋 · push 는 사용자가 요청할 때만 한다
- 금지어 목록(`sync.local.json`)을 바꾸면 CI 시크릿 `PORTFOLIO_DENYLIST` 도 다시 등록한다 (`pnpm guard --secret-file` → `gh secret set -f`). 시크릿을 지우거나 이름을 바꾸면 모든 배포가 멈춘다

## 글을 쓸 때

- 카드나 프로젝트 한 줄 요약을 쓰거나 고치기 전에 [docs/writing.md](docs/writing.md) 를 읽고 따른다 — 카드 모양 · 그림 · 문장 · 숫자의 조건 · 올리기 전 점검
- 글에 대해 새로 정한 것은 대화로 끝내지 말고 같은 작업에서 docs/writing.md 에 적는다
- 이력서 같은 다른 글의 규칙은 `../portfolio-private/README.md` 7장에 있다

## 이어받기

- 다른 PC 에서 처음 열었거나 앞 작업을 모르면 [docs/continue.md](docs/continue.md) 를 먼저 읽는다. 공개하지 않는 작업과 남은 일은 `../portfolio-private/README.md` 에 있다
- PC 두 대에서 작업한다. 시작할 때 `git pull --ff-only`, push 전에 `git ls-remote origin refs/heads/main` 으로 원격이 앞서 있지 않은지 본다
- 정한 것과 한 일은 design.md 13장에 날짜와 함께 적는다. 대화와 Claude 메모는 PC 마다 따로라 넘어가지 않는다

## 명령어

- `pnpm dev` — 개발 서버 (4321)
- `pnpm build` — `astro check` + `astro build`
- `pnpm preview` — 빌드 결과 미리보기
- `pnpm sync [slug …] [--dry-run | --check]` — 노션 동기화 (README 참고)
- `pnpm diagrams [slug …]` — 저장된 다이어그램 원문(`diagram-N.mmd`)을 노션 없이 다시 그린다. 그림 테마(`scripts/sync/diagrams.ts`)를 바꾼 뒤 쓴다 — 동기화와 결과가 같다
- `pnpm guard [폴더] [--secret-file]` — 빌드 결과를 공개 규칙 + 비공개 금지어로 검사 (CI 2차 가드와 같다). `--secret-file` 은 CI 시크릿 값 파일을 비공개 폴더에 만든다
- 앱 터미널(PowerShell)에서는 실행 정책 때문에 `pnpm.cmd dev` 처럼 `.cmd` 로 실행한다. 실행 정책은 바꾸지 않는다

## 동기화 규칙 (scripts/sync)

- 콜아웃 · 토글 · 열 · 표 래퍼 · 다이어그램은 원시 HTML 블록으로 쓴다. Astro 7 기본 Markdown 처리기(Sätteri)는 remark 플러그인을 돌리지 않는다 — remark 플러그인 · 지시문(`:::`)을 추가하지 말 것
- 노션에서 빼고 싶은 블록 표식은 글머리 `[비공개]`(일반 제목에 붙이면 그 절 전체). 🔒 아이콘은 내용 아이콘으로 쓰이므로 표식이 아니다
- 처리하지 못하는 노션 블록 타입이 나오면 동기화가 실패한다. 조용히 빠뜨리게 바꾸지 말고 변환을 추가한다

## 환경

- Astro 7.4.0 은 Node 22.22 이상이 필요하다. 시스템 Node 는 그대로 두고, `package.json` 의 `devEngines.runtime` 으로 pnpm 이 Node 24.22.0 을 내려받아 스크립트에 쓴다
- `@astrojs/check` 0.9.x 는 TypeScript 5 · 6 만 지원한다 → TypeScript 6.0.3 고정 (7.x 금지)
- **npm 명령은 쓰지 않는다.** npm 은 `devEngines` 를 검사해 시스템 Node(22.14)에서 `EBADDEVENGINES` 로 실패한다. 항상 pnpm
- 코드 스타일은 `.prettierrc` (4칸 · 작은따옴표 · 120자, YAML 은 2칸). `pnpm format` 으로 맞춘다. Markdown 은 포맷 대상에서 뺐다

## 단계

M0 뼈대 · 배포 → M1 동기화 파일럿 → M2 화면 → M3 전체 + 공개 점검 → M4 마감 (design.md 13장)
