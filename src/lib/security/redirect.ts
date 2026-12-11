// SPDX-License-Identifier: MIT

const CONTROL_OR_WHITESPACE_REGEX = /[\u0000-\u001f\u007f\s]/;

export function sanitizeNextPath(
  next: string | null | undefined,
  fallback = "/chat",
): string {
  if (!next || typeof next !== "string") {
    return fallback;
  }

  if (CONTROL_OR_WHITESPACE_REGEX.test(next)) {
    return fallback;
  }

  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }

  if (next.includes("\\") || next.includes(":")) {
    return fallback;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return fallback;
  }

  if (
    CONTROL_OR_WHITESPACE_REGEX.test(decoded) ||
    !decoded.startsWith("/") ||
    decoded.startsWith("//") ||
    decoded.startsWith("/\\") ||
    decoded.includes("\\") ||
    decoded.includes(":")
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(next, "https://app.invalid");
    if (
      parsed.origin !== "https://app.invalid" ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
