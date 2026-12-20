const LEGACY_MEDIA_MAP: Record<string, string> = {
  'dev/everyday-front': '/images/bags/synthetic-entry-tote-01.jpg',
  'dev/everyday-back': '/images/bags/synthetic-entry-sling-02.jpg',
  'dev/everyday-inside': '/images/bags/synthetic-entry-pouch-03.jpg',
  'dev/nomad-front': '/images/bags/synthetic-core-weekender-04.jpg',
  'dev/nomad-detail': '/images/editorial/craftsmanship-detail.jpg',
  'dev/trail-lifestyle': '/images/editorial/lifestyle-feature.jpg',
  'dev/trail-front': '/images/bags/synthetic-core-brief-05.jpg',
  'placeholders/synthetic-entry-tote-01.jpg': '/images/bags/synthetic-entry-tote-01.jpg',
  'placeholders/synthetic-entry-sling-02.jpg': '/images/bags/synthetic-entry-sling-02.jpg',
  'placeholders/synthetic-entry-pouch-03.jpg': '/images/bags/synthetic-entry-pouch-03.jpg',
  'placeholders/synthetic-core-weekender-04.jpg': '/images/bags/synthetic-core-weekender-04.jpg',
  'placeholders/synthetic-core-brief-05.jpg': '/images/bags/synthetic-core-brief-05.jpg',
  'placeholders/synthetic-core-pack-06.jpg': '/images/bags/synthetic-core-pack-06.jpg',
};

/**
 * Resolves a stored product media `objectKey` to a renderable image URL.
 * Maps seeded placeholder/dev keys to local `/images/...` assets.
 */
export function resolveMediaUrl(objectKey: string | null | undefined): string | null {
  if (!objectKey) {
    return null;
  }

  const trimmed = objectKey.trim();
  if (!trimmed) {
    return null;
  }

  const mapped = LEGACY_MEDIA_MAP[trimmed];
  if (mapped) {
    return mapped;
  }

  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('images/')) {
    return `/${trimmed}`;
  }

  return null;
}
