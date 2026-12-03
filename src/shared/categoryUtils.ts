export function normalizeCategoryIdList(
  categoryIds?: number[] | null,
  legacyCategoryId?: number | null,
): number[] {
  const source =
    Array.isArray(categoryIds) && categoryIds.length > 0
      ? categoryIds
      : legacyCategoryId != null
        ? [legacyCategoryId]
        : [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of source) {
    const num = Number(id);
    if (Number.isInteger(num) && num > 0 && !seen.has(num)) {
      seen.add(num);
      out.push(num);
    }
  }
  return out;
}

export function parseCategoryIdsJson(
  jsonStr?: string | null,
  fallbackId?: number | null,
): number[] {
  if (jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return normalizeCategoryIdList(parsed, fallbackId);
      }
    } catch {
      // ignore invalid JSON and fall back
    }
  }
  return fallbackId != null && Number.isInteger(fallbackId) && fallbackId > 0 ? [fallbackId] : [];
}

