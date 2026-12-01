// 노션 메인 페이지 프로필 (바뀔 일이 드물어 직접 관리 — 노션과 두 곳을 고친다. docs/design.md 7장)
export const profile = {
    name: '이상진',
    // 첫 화면 맨 위 이름 (영문 표기). 끝의 점은 첫 화면에서 회색으로 따로 찍는다
    wordmark: 'sangjin.lee',
    role: '백엔드 개발자',
    career: '(주)포베리 · 2025.04 ~ 현재',
    // 첫 화면 About 첫 문장 — 맡은 도메인. 공유 이미지(og)에는 넣지 않는다 (tagline 만 3줄 안에)
    intro: '기업 간 구매·조달 플랫폼에서 주문, 결제, 클레임 등의 도메인을 담당했습니다.',
    tagline:
        '반복되는 DB 왕복을 줄여 응답 지연을 낮추고 동시 요청의 데이터 정합성을 보장하는 측정 가능한 시스템 개선에 집중합니다.',
    email: 'anthony06171002@gmail.com',
    github: 'https://github.com/06171002',
} as const;
