export function articleHref(slug: string, version?: string): string {
  const prefix = version ? `/versions/${version}` : '';
  return `${prefix}/${slug ? `${slug}/` : ''}`;
}

interface VersionIndex {
  id: string;
  slugs: ReadonlySet<string>;
}

export function versionLinks(versions: VersionIndex[], current: string, slug: string) {
  return versions.map(({ id, slugs }, index) => {
    const fallback = !!slug && !slugs.has(slug);
    return { id, href: articleHref(fallback ? '' : slug, id), latest: index === 0, current: id === current, fallback };
  });
}
