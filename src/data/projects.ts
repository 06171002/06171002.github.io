// 노션 메인 페이지의 프로젝트 소개 (프로필 데이터라 동기화하지 않고 직접 관리 — docs/design.md 7장)
// 제품 구조 · 고객 도메인 같은 프로젝트 내부 정보는 싣지 않고 맡은 일만 쓴다 (docs/design.md 6.5)
export const projects = {
    b2b: {
        kind: 'company',
        name: '기업 간 구매·조달 플랫폼',
        short: 'B2B 구매·조달',
        summary:
            '기업 간 구매 · 조달 서비스의 백엔드. 주문 · 결제 · 클레임 같은 핵심 흐름에서 동시 요청의 정합성과 응답 지연을 개선했다.',
        role: '백엔드',
        stack: ['Java', 'Spring Boot', 'JPA', 'MyBatis', 'MySQL'],
    },
    stt: {
        kind: 'company',
        name: 'STT·요약 서비스',
        short: 'STT·요약',
        summary:
            '기존 요약 서비스에 실시간 · 파일 STT와 마이크 하나의 화자 구분을 더하고, 화상 상담 앱이 참가자마다 자막을 받고 상담이 끝나면 대화 전체를 요약해 기록하도록 연결했다.',
        role: '백엔드',
        stack: ['Python', 'FastAPI', 'faster-whisper', 'ONNX Runtime', 'Java', 'Spring Boot'],
    },
    llm: {
        kind: 'company',
        name: 'LLM 게이트웨이',
        short: 'LLM 게이트웨이',
        summary:
            '사내 서비스가 OpenAI · Anthropic · 사내 Ollama 모델을 한 입구로 쓰게 하는 LLM 게이트웨이. 예산 예약 · 정산과 유료 요금 셈, 테넌트 자료 격리를 설계했다.',
        role: '백엔드 설계 · 검증',
        stack: ['Python', 'FastAPI', 'httpx', 'SQLAlchemy', 'MySQL'],
    },
    files: {
        kind: 'personal',
        name: '파일·이미지 업로드 서버',
        short: '업로드 서버',
        summary:
            '프로젝트마다 따로 구현하던 업로드 검사 · 저장 · 썸네일 · 서명 주소 · 정리를 한곳에 모은 파일 · 이미지 업로드 서버. 브라우저 직접 업로드와 DB 작업 대기열을 더했다.',
        role: '백엔드 설계',
        stack: ['Java', 'Spring Boot', 'MySQL', 'S3', 'Vue'],
    },
    coupon: {
        kind: 'personal',
        name: '포인트·쿠폰 엔진',
        short: '쿠폰 엔진',
        summary:
            '프로젝트마다 새로 만들던 쿠폰 발급 · 할인 계산과 포인트 적립 · 사용 · 소멸을 한곳에서 맡는 엔진. 할인을 줄마다 나누는 계산 모듈과 동시 요청에도 어긋나지 않는 원장을 만들고, 운영 중인 서비스의 규칙으로 다시 계산해 붙일 수 있는지 확인했다.',
        role: '백엔드 설계',
        stack: ['Java', 'Spring Boot', 'MySQL', 'Testcontainers', 'Vue'],
    },
    security: {
        kind: 'personal',
        name: '서버 보안 정황 점검 도구',
        short: '보안 점검',
        summary:
            '서버의 로그와 상태를 읽기만 해서 공격 정황을 찾아 알려 주는 방어용 점검 도구. 감시하는 서버에 상주 프로그램을 두지 않고, 보안 기록을 생기자마자 서버 밖에 두는 실시간 수집과 가짜 · 사라진 기록 판정을 만들었다.',
        role: '설계 · 구현',
        stack: ['Python', 'OpenSSH', 'systemd-journald', 'Linux'],
    },
    housing: {
        kind: 'personal',
        name: '공공임대 공고 모음 사이트',
        short: '공고 모음',
        summary:
            '여러 공공기관에 흩어진 공공임대 · 분양 공고를 한 화면에 모아 목록 · 캘린더 · 지도로 보여 주는 사이트를 기획 · 개발 · 운영한다. 수집 예절을 지키는 수집기, 공고문 · 엑셀에서 일정 · 면적 · 금액을 읽는 처리, 로그인 · 스크랩 · 웹 푸시 알림 서버를 만들었다.',
        role: '기획 · 개발 · 운영',
        stack: ['Python', 'JavaScript', 'AWS Lambda', 'DynamoDB', 'Web Push'],
    },
} as const;

export type ProjectKey = keyof typeof projects;

export const projectKeys = Object.keys(projects) as ProjectKey[];

// 회사에서 맡은 일과 개인 프로젝트를 나눠 보여 준다 (docs/design.md 5.1)
export const projectKinds = {
    company: '회사 프로젝트',
    personal: '개인 프로젝트',
} as const;

export const projectGroups = (Object.keys(projectKinds) as (keyof typeof projectKinds)[]).map((kind) => ({
    label: projectKinds[kind],
    keys: projectKeys.filter((key) => projects[key].kind === kind),
}));

export const evidenceLabel = {
    measured: '실측',
    tested: '테스트',
    static: '정적 분석',
    estimated: '추정',
} as const;
