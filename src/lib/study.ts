// 학습 노트 화면 도우미 (docs/design.md 5.5 · 6.8)
import type { CollectionEntry } from 'astro:content';

export type StudyEntry = CollectionEntry<'study'>;

/** 목록 · 검색 · 공유 이미지에 쓰는 한 줄 소개 */
export const STUDY_DESCRIPTION = '기술 블로그 글을 읽으며 모르던 개념을 묻고 이해한 것을 정리한 노트';

export const studyHref = (entry: StudyEntry) => `/study/${entry.id}/`;

/** 목록 · 이전/다음 순서 — 프런트매터 order */
export const byOrder = (a: StudyEntry, b: StudyEntry) => a.data.order - b.data.order;

/** '2026년 12월' — 정리한 날은 달까지만 보인다 */
export function studiedMonth(date: Date): string {
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', timeZone: 'Asia/Seoul' }).format(date);
}

/** 노트 본문의 출처 표시: [글] 원문 내용 · [배경] 따로 공부한 내용 · [추정] 근거 없는 추측. [배경 + 추정] 처럼 겹치기도 한다 */
const MARK_TEXT = '(?:글|배경|추정)(?: \\+ (?:글|배경|추정))*';
const MARK = `\\[(${MARK_TEXT})\\]`;
// 굵게 쓴 표시만 — **[배경]** 본문
const MARK_ALONE = new RegExp(`<strong>${MARK}</strong>`, 'g');
// 굵은 이름 앞의 표시 — **[배경] 누가 지우나:** → 꼬리표 + 굵은 이름
const MARK_LEADING = new RegExp(`<strong>${MARK}\\s*`, 'g');
// 그 밖의 자리 — **왜 필요한가 [배경]:**
const MARK_ANY = new RegExp(MARK, 'g');
const HEADING_MARK = new RegExp(`\\s*\\[${MARK_TEXT}\\]`, 'g');
// 코드 블록(글자 그림) · 인라인 코드 속 표시는 글자 그대로 둔다
const CODE = /(<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>)/g;
// 편집기에서 두 칸을 차지하는 글자: 한글 묶음 · 그림 문자(❌ ✅)
const WIDE_RUN = /([ㄱ-ㆎ가-힣]+)|([✅❌]+)/g;

/**
 * 글자 그림은 편집기처럼 한글 · 그림 문자 한 글자를 고정폭 두 칸으로 보고 그렸다. 브라우저의 고정폭 글꼴에는 둘 다 없어
 * 대체 글꼴로 그려지면 폭이 두 칸과 달라(13px 에서 두 칸 15.2px · 한글 12.8px · ❌ 17.8px) 오른쪽 테두리 · 열이 어긋난다.
 * 묶음마다 '글자 수 × 2칸' 폭의 상자를 줘서 뒤에 오는 글자를 칸에 맞춘다 (content.css 의 .study-wide)
 */
function alignWide(pre: string): string {
    const box = (text: string, kind: string) =>
        `<span class="study-wide ${kind}" style="width:${[...text].length * 2}ch">${text}</span>`;
    return pre
        .split(/(<[^>]+>)/)
        .map((part) =>
            part.startsWith('<')
                ? part
                : part.replace(WIDE_RUN, (_, hangul?: string, symbol?: string) =>
                      hangul ? box(hangul, 'wide-hangul') : box(symbol ?? '', 'wide-symbol')
                  )
        )
        .join('');
}

/** 꼬리표 색 — 추정이 섞이면 추정, 아니면 배경, 둘 다 없으면 원문 */
export function markClass(label: string): string {
    if (label.includes('추정')) return 'study-mark mark-guess';
    if (label.includes('배경')) return 'study-mark mark-study';
    return 'study-mark mark-article';
}

/**
 * 렌더한 노트 HTML 을 다듬는다
 * - 표를 .table-wrap 으로 감싼다: 넓은 표는 표 안에서만 가로 스크롤 (동기화 카드의 표와 같은 모양)
 * - 굵게 쓴 [글] · [배경] · [추정] 표시를 작은 꼬리표로 바꾼다
 * - 코드 블록의 한글 · 그림 문자를 고정폭 두 칸에 맞춘다 (글자 그림)
 */
export function polishStudyHtml(html: string): string {
    const tag = (label: string) => `<span class="${markClass(label)}">${label}</span>`;
    return html
        .replace(/<table\b[^>]*>[\s\S]*?<\/table>/g, (table) => `<div class="table-wrap">${table}</div>`)
        .split(CODE)
        .map((part) =>
            part.startsWith('<pre')
                ? alignWide(part)
                : part.startsWith('<code')
                  ? part
                  : part
                        .replace(MARK_ALONE, (_, label: string) => tag(label))
                        .replace(MARK_LEADING, (_, label: string) => `${tag(label)} <strong>`)
                        .replace(MARK_ANY, (_, label: string) => tag(label))
        )
        .join('');
}

/** 목차 글에서 출처 표시를 뺀다 — '3. Aurora 구조 [배경]' → '3. Aurora 구조' */
export const plainHeading = (text: string) => text.replace(HEADING_MARK, '').trim();
