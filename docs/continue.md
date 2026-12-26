# 다른 PC에서 이어서 작업하기

새 노트북에서 이 사이트를 고치고 배포하기까지 필요한 것을 순서대로 적었다. (2026-12-26 기준)

| 찾는 것 | 볼 곳 |
| --- | --- |
| 처음 한 번 하는 준비 | 아래 1장 |
| 작업을 시작하고 끝낼 때 | 아래 2장 |
| 무엇을 고치려면 어느 파일을 여나 | 아래 3장 |
| 카드 글을 어떻게 쓰나 | [writing.md](writing.md) |
| 안 될 때 | 아래 4장 |
| 지금까지 한 일 | 아래 5장. 자세한 기록은 [design.md](design.md) 13장 |
| 꼭 지킬 규칙 | [CLAUDE.md](../CLAUDE.md) |
| 공개하지 않는 자료 | 비공개 폴더의 `README.md` (1-4) |

---

## 1. 처음 한 번 하는 준비

PowerShell 을 열고 위에서부터 한 줄씩 실행한다.

### 1-1. 프로그램 설치

```powershell
winget install -e --id Git.Git
winget install -e --id GitHub.cli
winget install -e --id OpenJS.NodeJS.24
winget install -e --id Google.Chrome
```

다 깔리면 **PowerShell 을 닫고 새로 연다.** 그래야 새로 깐 명령을 찾는다. 그다음:

```powershell
npm.cmd install -g pnpm@10.33.0
```

`npm` 은 여기서 한 번만 쓴다. 이 저장소 안에서는 항상 `pnpm.cmd` 다.

### 1-2. 깃허브 로그인

```powershell
gh auth login --hostname github.com --git-protocol https --web --scopes workflow
```

- 화면에 나온 코드를 브라우저에 넣고 `06171002` 계정으로 승인한다. 브라우저에 다른 계정이 로그인돼 있으면 그 계정으로 승인되므로 **시크릿 창**에서 한다
- `Authenticate Git with your GitHub credentials?` 라고 물으면 `Y`

커밋에 남을 이름과 메일도 쓰던 PC 와 같게 넣는다.

```powershell
git config --global user.name "06171002"
git config --global user.email "깃허브에 등록한 메일"
```

### 1-3. 저장소 받기

```powershell
git clone https://github.com/06171002/06171002.github.io.git C:\dev\06171002.github.io
Set-Location C:\dev\06171002.github.io
pnpm.cmd install
pnpm.cmd dev
```

브라우저에서 `http://localhost:4321` 을 열어 사이트가 보이면 준비가 끝났다. 끌 때는 `Ctrl + C`.

### 1-4. 비공개 폴더 두기

`C:\dev\portfolio-private\` — 저장소 폴더와 **나란히** 둔다. 쓰던 PC 의 같은 폴더를 옮겨 오고, 순서는 그 폴더의 `README.md` 를 따른다.

| 파일 | 쓰는 명령 | 없으면 |
| --- | --- | --- |
| `.env` (`NOTION_TOKEN=` 한 줄) | `pnpm sync` | 노션 카드를 내려받지 못한다 |
| `sync.local.json` | `pnpm sync` · `pnpm guard` | 노션 카드를 내려받지 못하고, 공개 검사는 push 뒤 CI 에서만 돈다 |

- 노션 토큰은 사람이 직접 붙여 넣는다 (노션 내부 연결 `portfolio-sync`)
- 화면 · 소개 · 학습 노트만 고칠 때는 이 폴더가 없어도 빌드와 배포가 된다

---

## 2. 작업할 때마다

**시작할 때** — 다른 PC 에서 올린 것을 먼저 받는다.

```powershell
git pull --ff-only
pnpm.cmd install
```

**고친 뒤** — 둘 다 오류 없이 끝나야 한다.

```powershell
pnpm.cmd build
pnpm.cmd guard
```

**끝낼 때** — 커밋하고 올린다. `main` 에 올리면 몇 분 안에 사이트가 바뀐다.

```powershell
git add 바꾼-파일
git commit -m "무엇을 왜 바꿨는지"
git -c credential.helper= -c "credential.helper=!gh auth git-credential" push origin main
gh run list --limit 3
```

마지막 줄은 배포가 성공했는지 보는 명령이다. `git push` 만 치면 다른 계정의 로그인 창이 뜰 수 있어 위처럼 길게 쓴다.

**PC 두 대를 함께 쓸 때**

- 커밋해서 올리지 않은 변경은 다른 PC 에 없다. 자리를 옮기기 전에 올린다
- 두 PC 에서 같은 때에 고치지 않는다. `git pull --ff-only` 가 거절되면 억지로 합치지 말고 양쪽에서 무엇이 바뀌었는지부터 본다
- 정한 것과 한 일은 [design.md](design.md) 13장에 날짜와 함께 적는다. 대화와 메모는 PC 마다 따로 남는다

---

## 3. 무엇을 고치려면

| 고칠 것 | 여는 곳 | 그다음 |
| --- | --- | --- |
| 카드 글 · 그림 | 노션 '공개용 카드' 의 사본. 쓰는 법은 [writing.md](writing.md) | `pnpm.cmd sync 카드이름` → `git diff` 로 바뀐 글 확인 |
| 프로젝트 이름 · 한 줄 요약 · 회사/개인 구분 | `src/data/projects.ts` | 요약 쓰는 법은 [writing.md](writing.md) 6장 |
| 이름 · 소개 문장 | `src/data/profile.ts` | 노션 메인 페이지도 같이 고친다 |
| 스킬 | `src/data/skills.ts` | 아이콘은 `src/data/skill-icons.ts` |
| 학습 노트 | `src/content/study/이름.md` | 원문 링크 필수. 내 회사 · 프로젝트 이야기는 쓰지 않는다 ([design.md](design.md) 6.8) |
| 색 · 글자 크기 · 간격 | `src/styles/` | 밝은 화면 · 어두운 화면 · 폭 360px 에서 본다 |
| 그림 색 | `scripts/sync/diagrams.ts` | `pnpm.cmd diagrams` 로 전부 다시 그린다 |

`src/content/features/` 는 노션에서 내려받은 결과라 손으로 고치지 않는다.

### 카드를 새로 넣을 때

1. [writing.md](writing.md) 대로 쓴다. 노션 '공개용 카드' 에 사본을 만들고 속성을 채운다 ([design.md](design.md) 7장). 프로젝트 내부 정보는 쓰지 않는다 (6.5)
2. 비공개 폴더의 `sync.local.json` → `notion.features` 에 `"카드이름": "노션 페이지 ID"` 를 더한다
3. `sync.config.ts` 의 목록에 한 줄을 더한다. 처음에는 `publish: false`
4. `pnpm.cmd sync 카드이름` → `pnpm.cmd dev` 로 초안을 읽어 본다. 초안은 커밋되지 않는 폴더에 생긴다
5. `pnpm.cmd sync 카드이름 --check` 가 통과하면 `publish: true` 로 바꿔 다시 동기화하고, 2장대로 확인하고 올린다

### 프로젝트를 새로 넣을 때

새 이름표(예: `housing`)를 다섯 파일에 더한다: `sync.config.ts` · `src/content.config.ts` · `src/data/projects.ts` · `src/lib/og.ts` · `src/styles/tokens.css`. 카드가 없어도 홈 목록에는 보이므로 카드와 같은 커밋에 넣는다.

### 금지어를 바꿨을 때

CI 도 같은 목록을 쓰도록 시크릿을 다시 등록한다. 시크릿이 없으면 모든 배포가 멈춘다.

```powershell
pnpm.cmd guard --secret-file
gh secret set -f ..\portfolio-private\ci-secret.env
```

---

## 4. 자주 걸리는 곳

**명령**

- `npm` 은 이 저장소에서 `EBADDEVENGINES` 로 실패한다 → `pnpm.cmd`
- `pnpm` 이 '스크립트를 실행할 수 없습니다'로 막히면 `pnpm.cmd` 로 친다. 실행 정책은 바꾸지 않는다
- 개발 서버는 `localhost:4321` 로 연다. `127.0.0.1` 은 응답하지 않는다
- 그림을 그릴 Chrome 을 못 찾으면 환경 변수 `PUPPETEER_EXECUTABLE_PATH` 에 실행 파일 경로를 넣는다

**노션**

- 사이트에서 뺄 내용은 콜아웃 · 토글 · 제목을 `[비공개]` 로 시작한다. 제목에 붙이면 그 절이 통째로 빠진다
- 굵게 표시한 글 바로 뒤에 한글이 붙으면 별표(`**`)가 글자로 남을 때가 있다 → 동기화한 뒤 `**` 를 찾아본다
- `example.run` 처럼 주소로 보이는 글자는 저절로 링크가 된다 → 인라인 코드로 쓴다
- 긴 글을 커넥터로 넣으면 드문 글자가 다른 글자로 바뀔 때가 있다 → 동기화한 글을 원고와 대조한다

**공개 검사(가드)**

- 기술 이름이나 새 속성 이름(영문)이 '클래스 · 필드 이름'으로 잡히면 `guard.config.ts` 의 허용 목록에 더한다
- `pnpm.cmd sync --check` 의 결과를 다른 명령으로 넘겨 자르면 실패해도 모르고 지나친다. 끝까지 본다

**그림(Mermaid)**

- 노드 이름 `loop` 는 예약어다. 색은 `classDef` 대신 `style` 로 준다
- `xychart` 는 범례가 없어 제목에 '막대: … · 선: …' 을 적는다. `quadrantChart` 는 쓰지 않는다

**성능**

- 점수는 [PageSpeed Insights](https://pagespeed.web.dev/) 모바일로 본다. Windows 에서 돌린 Lighthouse 는 한글 글꼴 때문에 실제보다 느리게 나온다 ([design.md](design.md) 11장)

---

## 5. 지금까지 한 일

지금 사이트에는 **프로젝트 7개(회사 3 · 개인 4) · 카드 23장 · 학습 노트 3편**이 있다.

| 날짜 | 한 일 | 커밋 |
| --- | --- | --- |
| 2026-10-19 | 뼈대와 자동 배포 → 노션 동기화 → 화면 → 공개 기준을 정하고 카드 12장 공개 → 검색 · 공유 이미지 · 인쇄 · 속도 마감 | `07675a0` · `6536f36` · `0037102` · `55051cb` · `d7e173e` |
| 11-09 | 배포 전 공개 검사(CI 2차 가드), 카드 수치의 출처 바로잡기, 카드 맨 위 '한눈에', LLM 게이트웨이 카드 | `9ac7073` · `3ed347d` · `174b936` · `426949f` |
| 11-10 ~ 11-14 | 화면 정돈, 글 위주 카드를 그림 위주로 다시 씀, 글꼴이 늦게 와도 화면이 밀리지 않게 | `257a12a` · `df40398` · `39832da` · `4ed5502` |
| 11-14 ~ 11-15 | 업로드 서버 · 쿠폰 엔진 카드, STT 카드 다시 씀, 디자인 새로 | `1b67533` · `1a40a62` · `8a871a2` · `e20fb21` |
| 12-01 ~ 12-09 | 프로젝트 이름 정리, 카드 글을 쉬운 말로 | `bff523a` · `921983c` · `e23d6d6` · `10566eb` · `5746f95` |
| 12-15 | 학습 노트 탭 | `cc57bb7` |
| 12-22 | 서버 보안 점검 도구 · 공공임대 공고 모음 사이트 카드 | `9691c87` · `d38528c` |
| 12-26 | 프로젝트를 회사 · 개인으로 나눔, 이 문서 | `099a434` |
| 12-27 | 카드 쓰는 법을 [writing.md](writing.md) 로 정리 | |

남은 결정은 [design.md](design.md) 14 · 15장에, 공개하지 않는 할 일은 비공개 폴더의 `README.md` 에 있다.
