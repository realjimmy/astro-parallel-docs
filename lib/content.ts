// skin/lib/content.ts
import matter from 'gray-matter';
import { execSync } from 'node:child_process';
import config from '@config';

const enRaw = import.meta.glob(['/content/en/**/*.md', '/content/versions/*/en/**/*.md'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const zhRaw = import.meta.glob(['/content/zh/**/*.md', '/content/versions/*/zh/**/*.md'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// Map each tracked file to the date (YYYY-MM-DD) of the last commit that
// touched it, in one git pass. A page's "updated" is the newer of its EN and
// ZH file dates, so an EN-only or ZH-only change both bump the shown date.
// (With a squashed history every file shares one date; real per-page dates
// emerge once normal commit history accumulates.)
let gitDates: Record<string, string> | null = null;
function loadGitDates(): Record<string, string> {
  if (gitDates) return gitDates;
  gitDates = {};
  try {
    const out = execSync('git log --pretty=format:C%cs --name-only', {
      encoding: 'utf8',
      maxBuffer: 128 * 1024 * 1024,
    });
    let cur = '';
    for (const line of out.split('\n')) {
      const m = line.match(/^C(\d{4}-\d{2}-\d{2})$/);
      if (m) { cur = m[1]; continue; }
      const f = line.trim();
      if (f && cur && !(f in gitDates)) gitDates[f] = cur; // log is newest-first
    }
  } catch {
    /* no git / no history — leave dates empty */
  }
  return gitDates;
}
function updatedFor(enGlobPath: string, zhGlobPath?: string): string | undefined {
  const dates = loadGitDates();
  const enFile = enGlobPath.replace(/^\//, '');
  const cand = [dates[enFile]];
  if (zhGlobPath) cand.push(dates[zhGlobPath.slice(1)]);
  const valid = cand.filter(Boolean) as string[];
  return valid.length ? valid.sort().pop() : undefined; // ISO dates sort chronologically
}

function pathToSlug(path: string, contentRoot: string): string {
  // '/content/en/official/<section>/index.md' -> 'official/<section>'
  let s = path.slice(contentRoot.length + 4).replace(/\.md$/, '');
  s = s.replace(/\/index$/, '');
  if (s === 'index') s = '';
  return s;
}

export interface DocPage {
  slug: string;
  title: string;
  titleZh?: string;
  sourceUrl?: string;
  enBody: string;
  zhBody: string | null;
  translated: boolean;
  updated?: string;
  description: string;
  editPath: string;
}

// A short plain-text excerpt for <meta description> / social cards: the first
// real paragraph, stripped of Markdown and truncated.
function excerpt(md: string | null): string {
  if (!md) return '';
  for (const raw of md.split(/\n{2,}/)) {
    let s = raw.trim();
    if (!s || /^[#>|`<\-*]/.test(s)) continue;
    s = s
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*?([^*]+)\*\*?/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[#>*_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (s.length >= 8) return s.length > 140 ? s.slice(0, 140).trim() + '…' : s;
  }
  return '';
}

const versionSpecs = [
  { id: config.version, upstreamBase: config.upstreamBase, contentRoot: '/content', assetRoot: '/assets' },
  ...(config.versioning?.archives ?? []).map(({ id, upstreamBase }) => ({
    id, upstreamBase, contentRoot: `/content/versions/${id}`, assetRoot: `/versions/${id}/assets`,
  })),
];

function loadVersion(spec: (typeof versionSpecs)[number]) {
  const { contentRoot } = spec;
  const zhPaths = new Map(Object.keys(zhRaw)
    .filter((path) => path.startsWith(`${contentRoot}/zh/`))
    .map((path) => [pathToSlug(path, contentRoot), path]));

  const pages: DocPage[] = Object.entries(enRaw)
    .filter(([path]) => path.startsWith(`${contentRoot}/en/`))
    .map(([path, raw]) => {
      const slug = pathToSlug(path, contentRoot);
      const en = matter(raw);
      const zhPath = zhPaths.get(slug);
      const zh = zhPath ? matter(zhRaw[zhPath]) : null;
      const zhBody = zh ? zh.content.trim() : null;
      return {
        slug,
        title: (en.data.title as string) ?? slug,
        titleZh: (zh?.data.title as string) || undefined,
        sourceUrl: en.data.sourceUrl as string | undefined,
        enBody: en.content.trim(),
        zhBody,
        translated: zhBody != null,
        updated: updatedFor(path, zhPath),
        description: excerpt(zhBody) || excerpt(en.content) || config.siteName,
        editPath: (zhPath ?? path).slice(1),
      };
    });
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  if (config.versioning && (!pages.length || bySlug.size !== pages.length || bySlug.has(''))) {
    throw new Error(`Version "${spec.id}" needs a non-empty set of unique article paths under ${contentRoot}/en/.`);
  }
  return { ...spec, pages, bySlug, slugs: new Set(bySlug.keys()) };
}

const versions = versionSpecs.map(loadVersion);
const byVersion = new Map(versions.map((version) => [version.id, version]));
if (config.versioning && (
  byVersion.size !== versions.length ||
  versions.some(({ id }) => !/^[a-z\d][a-z\d._-]*$/i.test(id))
)) {
  throw new Error('Documentation version IDs must be unique URL segments.');
}

export function getVersions() {
  return versions;
}

export function getVersion(id = config.version) {
  return byVersion.get(id)!;
}

export function getAllPages(version?: string): DocPage[] {
  return getVersion(version).pages;
}
export function getSlugSet(version?: string): Set<string> {
  return getVersion(version).slugs;
}
export function getPage(slug: string, version?: string): DocPage | undefined {
  return getVersion(version).bySlug.get(slug);
}
export function isTranslated(slug: string): boolean {
  return bySlug.get(slug)?.translated ?? false;
}
