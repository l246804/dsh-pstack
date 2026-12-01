export interface ReadmeBadges {
  dshRange: string;
  pstackVersion: string | undefined;
}

interface Badge {
  name: string;
  value: string;
  color: string;
}

function badgeText(text: string, badge: Badge, file: string): string {
  const pattern = new RegExp(
    `<img\\b(?:[^">]|"[^"]*")*\\bsrc="https://img\\.shields\\.io/badge/${badge.name}-[^"]*"(?:[^">]|"[^"]*")*>`,
  );
  const tag = pattern.exec(text)?.[0];
  if (tag === undefined || !/\balt="[^"]*"/.test(tag)) {
    throw new Error(`${file} ${badge.name} badge is missing or lacks alt text`);
  }
  // Shields uses doubled hyphens and underscores for literal message characters.
  const message = encodeURIComponent(badge.value.replace(/[-_]/g, "$&$&"));
  const src = `https://img.shields.io/badge/${badge.name}-${message}-${badge.color}?style=flat-square`;
  const alt = `${badge.name} ${badge.value}`
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
  const updated = tag
    .replace(/\bsrc="[^"]*"/, () => `src="${src}"`)
    .replace(/\balt="[^"]*"/, () => `alt="${alt}"`);
  return text.replace(pattern, () => updated);
}

export function updateReadmeBadges(text: string, values: ReadmeBadges, file: string): string {
  let updated = badgeText(text, { name: "dsh", value: values.dshRange, color: "1f6feb" }, file);
  if (values.pstackVersion !== undefined) {
    updated = badgeText(
      updated,
      { name: "pstack", value: values.pstackVersion, color: "d97706" },
      file,
    );
  }
  return updated;
}

export function verifyReadmeBadges(text: string, values: ReadmeBadges, file: string): void {
  if (updateReadmeBadges(text, values, file) !== text) {
    throw new Error(`${file} badges are stale; run vpx scripts/release-metadata.ts`);
  }
}
