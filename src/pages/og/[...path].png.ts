// 페이지마다 공유 미리보기 이미지를 만든다 → /og/index.png · /og/{project}.png · /og/{project}/{slug}.png
// · /og/study.png · /og/study/{slug}.png
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { profile } from '../../data/profile';
import { projectKeys, projects } from '../../data/projects';
import { renderOg, type OgInput } from '../../lib/og';
import { STUDY_DESCRIPTION } from '../../lib/study';

export const getStaticPaths = (async () => {
    const entries = await getCollection('features');
    const home: OgInput = {
        kind: 'home',
        eyebrow: `${profile.role} · 포트폴리오`,
        name: profile.name,
        tagline: profile.tagline,
    };
    const pages: { params: { path: string }; props: { input: OgInput } }[] = [
        { params: { path: 'index' }, props: { input: home } },
    ];
    for (const key of projectKeys) {
        const cards = entries.filter((entry) => entry.data.project === key);
        if (cards.length === 0) continue;
        const project = projects[key];
        pages.push({
            params: { path: key },
            props: {
                input: {
                    kind: 'project',
                    eyebrow: `프로젝트 · 담당 기능 ${cards.length}`,
                    name: project.name,
                    summary: project.summary,
                    tone: key,
                },
            },
        });
    }
    // 학습 노트 — 목록은 프로젝트 틀, 노트는 카드 틀에 포인트 색 (docs/design.md 5.5)
    const notes = await getCollection('study');
    if (notes.length > 0) {
        pages.push({
            params: { path: 'study' },
            props: {
                input: {
                    kind: 'project',
                    eyebrow: `학습 노트 · ${notes.length}편`,
                    name: '학습 노트',
                    summary: STUDY_DESCRIPTION,
                    tone: 'accent',
                },
            },
        });
        for (const note of notes) {
            pages.push({
                params: { path: `study/${note.id}` },
                props: {
                    input: {
                        kind: 'card',
                        eyebrow: `학습 노트 · ${note.data.source.blog}`,
                        title: note.data.title,
                        keywords: note.data.keywords.slice(0, 4),
                        tone: 'accent',
                    },
                },
            });
        }
    }
    for (const entry of entries) {
        const project = projects[entry.data.project];
        pages.push({
            params: { path: `${entry.data.project}/${entry.id}` },
            props: {
                input: {
                    kind: 'card',
                    eyebrow: [project.name, entry.data.domain].filter(Boolean).join(' · '),
                    title: entry.data.title,
                    keywords: entry.data.keywords.slice(0, 4),
                    headline: entry.data.glance?.headline,
                    tone: entry.data.project,
                },
            },
        });
    }
    return pages;
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
    new Response(new Uint8Array(renderOg((props as { input: OgInput }).input)), {
        headers: { 'Content-Type': 'image/png' },
    });
