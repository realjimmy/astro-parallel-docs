import config from '@config';
import { getAllPages, getVersions, type DocPage } from './content';

interface DocRoute {
  params: { slug: string | undefined };
  props: { page?: DocPage; fixedVersion?: string };
}

export function docRoutes(): DocRoute[] {
  const current: DocRoute[] = getAllPages().map((page) => ({
    params: { slug: page.slug || undefined },
    props: { page },
  }));
  if (!config.versioning) return current;

  const fixed = getVersions().flatMap(({ id, pages }): DocRoute[] => {
    const prefix = `versions/${id}`;
    return [
      { params: { slug: prefix }, props: { fixedVersion: id } },
      ...pages.map((page) => ({
        params: { slug: `${prefix}/${page.slug}` },
        props: { page, fixedVersion: id },
      })),
    ];
  });
  return [...current, ...fixed];
}
