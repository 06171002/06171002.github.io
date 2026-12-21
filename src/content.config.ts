import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// 노션 '담당 기능 상세' 카드 — pnpm sync 결과물이다. 손으로 고치지 말 것 (docs/design.md 7장)
// features/ = 공개 점검을 마친 카드(커밋됨) · drafts/features/ = 점검 전 초안(gitignore → CI 빌드에는 없음)
// 프론트매터의 slug 가 엔트리 id 가 된다 → 라우트 /{project}/{id}/
const features = defineCollection({
    loader: glob({ pattern: '{features,drafts/features}/**/index.md', base: './src/content' }),
    schema: z.object({
        title: z.string(),
        project: z.enum(['b2b', 'stt', 'llm', 'files', 'coupon', 'security', 'housing']),
        order: z.number().int(),
        domain: z.string().nullable(),
        keywords: z.array(z.string()),
        evidence: z.array(z.enum(['measured', 'tested', 'static', 'estimated'])),
        draft: z.boolean(),
        cover: z.string().nullable(),
        notionEditedAt: z.coerce.date(),
        // 사본의 '요약' 속성 — 비어 있으면 상세 페이지가 성과 제목 → 개요 첫 문단으로 설명을 만든다
        description: z.string().nullable().optional(),
        // 대표 사례만 갖는 '한눈에' 문장 — 사본의 '성과 제목' · '문제' · '해결' · '결과' 속성 (docs/design.md 5.3)
        glance: z
            .object({
                headline: z.string().min(1),
                problem: z.array(z.string().min(1)).min(1),
                solution: z.array(z.string().min(1)).min(1),
                result: z.array(z.string().min(1)).min(1),
            })
            .nullable()
            .optional(),
        // '한눈에' 에 올리는 그림 — 사본의 '대표 그림' 속성이 가리키는 본문 다이어그램. 문장이 없는 카드도 가질 수 있다
        leadFigure: z.object({ light: z.string(), dark: z.string(), alt: z.string() }).nullable().optional(),
    }),
});

// 학습 노트 — 기술 블로그 글을 읽고 정리한 노트의 공개본. 노션 동기화가 아니라 리포에서 직접 쓰는 Markdown 이다 (docs/design.md 6.8)
// 파일 이름이 엔트리 id 가 된다 → 라우트 /study/{id}/
const study = defineCollection({
    loader: glob({ pattern: '*.md', base: './src/content/study' }),
    schema: z.object({
        title: z.string(),
        // 목록 · 검색 설명 한 줄 — 무엇을 정리했나
        summary: z.string().min(1),
        order: z.number().int(),
        // 노트를 정리한 날. 화면에는 달까지만 쓴다
        studiedAt: z.coerce.date(),
        keywords: z.array(z.string()),
        // 원문 — 사례와 수치는 원문의 것이라 노트마다 링크를 둔다
        source: z.object({
            blog: z.string(),
            title: z.string(),
            url: z.string().startsWith('https://'),
            author: z.string().optional(),
        }),
    }),
});

export const collections = { features, study };
