// SPDX-License-Identifier: MIT
import "server-only";
import { serverEnv } from "@/lib/env.server";
import type { GifItemDTO } from "@/types/domain";

export interface KlipyGifPage {
  items: GifItemDTO[];
  nextPos: string | null;
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as UnknownRecord;
  }
  return null;
}

function asPositiveInt(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  return fallback;
}

function sanitizeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractMediaCandidate(
  mediaNode: unknown,
): { url: string; width: number; height: number } | null {
  const node = asRecord(mediaNode);
  if (!node) {
    return null;
  }

  const directUrl = sanitizeHttpsUrl(node.url);
  if (directUrl) {
    const dims = Array.isArray(node.dims) ? node.dims : null;
    const width = asPositiveInt(dims?.[0] ?? node.width, 200);
    const height = asPositiveInt(dims?.[1] ?? node.height, 200);
    return { url: directUrl, width, height };
  }

  const gifObj = asRecord(node.gif) ?? asRecord(node.webp);
  if (gifObj) {
    const nestedUrl = sanitizeHttpsUrl(gifObj.url);
    if (nestedUrl) {
      return {
        url: nestedUrl,
        width: asPositiveInt(gifObj.width, 200),
        height: asPositiveInt(gifObj.height, 200),
      };
    }
  }

  return null;
}

function normalizeKlipyItem(raw: unknown): GifItemDTO | null {
  const item = asRecord(raw);
  if (!item) {
    return null;
  }

  const rawId = item.id ?? item.slug;
  const id =
    typeof rawId === "string" || typeof rawId === "number" ? String(rawId).trim() : "";
  if (!id) {
    return null;
  }

  const title =
    typeof item.title === "string" && item.title.trim().length > 0
      ? item.title.trim().slice(0, 200)
      : typeof item.content_description === "string"
        ? item.content_description.trim().slice(0, 200)
        : "GIF";

  const fileObj = asRecord(item.file);
  const mediaFormats = asRecord(item.media_formats);

  const fullCandidate =
    extractMediaCandidate(fileObj?.hd) ??
    extractMediaCandidate(fileObj?.md) ??
    extractMediaCandidate(mediaFormats?.gif) ??
    extractMediaCandidate(mediaFormats?.mediumgif) ??
    extractMediaCandidate(fileObj?.sm);

  const previewCandidate =
    extractMediaCandidate(fileObj?.sm) ??
    extractMediaCandidate(fileObj?.xs) ??
    extractMediaCandidate(mediaFormats?.tinygif) ??
    extractMediaCandidate(mediaFormats?.nanogif) ??
    fullCandidate;

  if (!fullCandidate || !previewCandidate) {
    return null;
  }

  return {
    id,
    title,
    previewUrl: previewCandidate.url,
    gifUrl: fullCandidate.url,
    width: fullCandidate.width,
    height: fullCandidate.height,
  };
}

export function parseKlipyResponse(payload: unknown, currentPage: number): KlipyGifPage {
  const root = asRecord(payload);
  if (!root) {
    return { items: [], nextPos: null };
  }

  const dataField = root.data;
  const dataRecord = asRecord(dataField);

  let rawItems: unknown[] = [];
  if (Array.isArray(dataField)) {
    rawItems = dataField;
  } else if (dataRecord && Array.isArray(dataRecord.data)) {
    rawItems = dataRecord.data;
  } else if (Array.isArray(root.results)) {
    rawItems = root.results;
  }

  const items: GifItemDTO[] = [];
  for (const rawItem of rawItems) {
    const normalized = normalizeKlipyItem(rawItem);
    if (normalized) {
      items.push(normalized);
    }
  }

  let nextPos: string | null = null;
  if (typeof root.next === "string" && root.next.trim().length > 0) {
    nextPos = root.next.trim();
  } else if (dataRecord?.has_next === true) {
    const pageNum =
      typeof dataRecord.current_page === "number" ? dataRecord.current_page : currentPage;
    nextPos = String(pageNum + 1);
  }

  return { items, nextPos };
}

function parsePageNumber(pos: string | undefined): number {
  if (!pos) {
    return 1;
  }
  const num = Number.parseInt(pos, 10);
  return Number.isFinite(num) && num >= 1 && num <= 100 ? num : 1;
}

async function fetchKlipyEndpoint(
  endpoint: "trending" | "search",
  params: { q?: string; pos?: string; limit?: number },
): Promise<KlipyGifPage> {
  const page = parsePageNumber(params.pos);
  const perPage = Math.min(Math.max(params.limit ?? 24, 1), 50);

  const url = new URL(
    `https://api.klipy.com/api/v1/${encodeURIComponent(serverEnv.KLIPY_API_KEY)}/gifs/${endpoint}`,
  );
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(perPage));
  url.searchParams.set("locale", "vi");
  if (endpoint === "search" && params.q) {
    url.searchParams.set("q", params.q);
  }

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Klipy API returned ${response.status}`);
  }

  const json: unknown = await response.json();
  return parseKlipyResponse(json, page);
}

export async function fetchTrendingGifs(pos?: string): Promise<KlipyGifPage> {
  return fetchKlipyEndpoint("trending", { pos });
}

export async function searchKlipyGifs(
  query: string,
  pos?: string,
): Promise<KlipyGifPage> {
  return fetchKlipyEndpoint("search", { q: query, pos });
}
