/**
 * Encodes a single dynamic URL path segment (IDs, codes, slugs) so characters
 * such as `/`, `?`, `#`, `%`, or `..` cannot alter the target API route.
 */
export function encodeSegment(value: string | number): string {
  return encodeURIComponent(String(value));
}
