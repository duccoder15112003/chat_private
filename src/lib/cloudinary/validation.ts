// SPDX-License-Identifier: MIT
import type { AttachmentResourceType } from "@/types/domain";

export type UploadKind = "image" | "video" | "audio" | "file" | "avatar";

export const MAX_STANDARD_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB
export const MAX_MEDIA_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB

export const BLOCKED_FILE_EXTENSIONS = new Set<string>([
  "exe",
  "bat",
  "cmd",
  "com",
  "msi",
  "scr",
  "ps1",
  "vbs",
  "js",
  "mjs",
  "cjs",
  "html",
  "htm",
  "svg",
  "sh",
  "php",
  "py",
  "rb",
  "jar",
]);

export const BLOCKED_MIME_TYPES = new Set<string>([
  "text/html",
  "application/javascript",
  "text/javascript",
  "image/svg+xml",
  "application/x-msdownload",
  "application/x-sh",
  "application/x-bat",
]);

const IMAGE_MIME_ALLOWLIST = new Set<string>([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const VIDEO_MIME_ALLOWLIST = new Set<string>([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

const AUDIO_MIME_ALLOWLIST = new Set<string>([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  // Browser MediaRecorder often reports audio-only WebM recordings as video/webm
  "video/webm",
]);

const FILE_MIME_ALLOWLIST = new Set<string>([
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/json",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

export function normalizeMimeType(mimeType: string): string {
  return (mimeType.split(";")[0] ?? "").trim().toLowerCase();
}

export function extractFileExtension(fileName: string): string | null {
  const trimmed = fileName.trim();
  const stripped = trimmed.replace(/\.+$/, "");
  if (!stripped) {
    return null;
  }
  const lastDot = stripped.lastIndexOf(".");
  if (lastDot < 0 || lastDot === stripped.length - 1) {
    return null;
  }
  return stripped.slice(lastDot + 1).toLowerCase();
}

export function isBlockedFileExtension(fileName: string): boolean {
  const trimmed = fileName.trim();
  if (!trimmed || /^\.+$/.test(trimmed)) {
    return true;
  }
  const ext = extractFileExtension(trimmed);
  return ext !== null && BLOCKED_FILE_EXTENSIONS.has(ext);
}

const IMAGE_RESOURCE_FORMATS = new Set<string>([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "avif",
]);

const VIDEO_RESOURCE_FORMATS = new Set<string>(["mp4", "webm", "mov", "qt"]);

const AUDIO_RESOURCE_FORMATS = new Set<string>([
  "webm",
  "ogg",
  "oga",
  "mp3",
  "mp4",
  "m4a",
  "wav",
  "aac",
  "opus",
]);

export function validateCloudinaryResourceFormat(
  kind: UploadKind,
  format: string | null | undefined,
): { valid: true } | { valid: false; error: string } {
  const normalized = (format ?? "").trim().toLowerCase().replace(/^\.+/, "");

  switch (kind) {
    case "image":
    case "avatar":
      if (!IMAGE_RESOURCE_FORMATS.has(normalized)) {
        return {
          valid: false,
          error: "Định dạng hình ảnh thực tế không được hỗ trợ.",
        };
      }
      return { valid: true };
    case "video":
      if (!VIDEO_RESOURCE_FORMATS.has(normalized)) {
        return {
          valid: false,
          error: "Định dạng video thực tế không được hỗ trợ.",
        };
      }
      return { valid: true };
    case "audio":
      if (!AUDIO_RESOURCE_FORMATS.has(normalized)) {
        return {
          valid: false,
          error: "Định dạng âm thanh thực tế không được hỗ trợ.",
        };
      }
      return { valid: true };
    case "file":
      if (normalized && BLOCKED_FILE_EXTENSIONS.has(normalized)) {
        return {
          valid: false,
          error: "Định dạng tệp thực tế bị chặn vì lý do bảo mật.",
        };
      }
      return { valid: true };
    default:
      return {
        valid: false,
        error: "Loại tệp không hợp lệ.",
      };
  }
}

export function getMaxBytesForKind(kind: UploadKind): number {
  return kind === "video" || kind === "audio"
    ? MAX_MEDIA_UPLOAD_BYTES
    : MAX_STANDARD_UPLOAD_BYTES;
}

export function mapKindToResourceType(kind: UploadKind): AttachmentResourceType {
  if (kind === "image" || kind === "avatar") {
    return "image";
  }
  if (kind === "video" || kind === "audio") {
    return "video";
  }
  return "raw";
}

export function isAllowedMimeTypeForKind(kind: UploadKind, mimeType: string): boolean {
  const normalized = normalizeMimeType(mimeType);
  if (!normalized || BLOCKED_MIME_TYPES.has(normalized)) {
    return false;
  }

  switch (kind) {
    case "image":
    case "avatar":
      return IMAGE_MIME_ALLOWLIST.has(normalized);
    case "video":
      return VIDEO_MIME_ALLOWLIST.has(normalized);
    case "audio":
      return AUDIO_MIME_ALLOWLIST.has(normalized);
    case "file":
      return FILE_MIME_ALLOWLIST.has(normalized);
    default:
      return false;
  }
}

export interface UploadValidationInput {
  kind: UploadKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export type UploadValidationResult =
  | {
      valid: true;
      normalizedMimeType: string;
      resourceType: AttachmentResourceType;
      maxBytes: number;
    }
  | {
      valid: false;
      error: string;
    };

export function validateUploadMetadata(
  input: UploadValidationInput,
): UploadValidationResult {
  const trimmedName = input.fileName.trim();
  if (trimmedName.length < 1 || trimmedName.length > 255) {
    return { valid: false, error: "Tên tệp không hợp lệ." };
  }

  if (/^\.+$/.test(trimmedName) || isBlockedFileExtension(trimmedName)) {
    return {
      valid: false,
      error: "Định dạng tệp này bị chặn vì lý do bảo mật.",
    };
  }

  const normalizedMimeType = normalizeMimeType(input.mimeType);
  if (!isAllowedMimeTypeForKind(input.kind, normalizedMimeType)) {
    return {
      valid: false,
      error: "Loại tệp không được hỗ trợ cho mục đích tải lên này.",
    };
  }

  const maxBytes = getMaxBytesForKind(input.kind);
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { valid: false, error: "Kích thước tệp không hợp lệ." };
  }

  if (input.sizeBytes > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      error: `Tệp vượt quá giới hạn tối đa ${limitMb} MB.`,
    };
  }

  return {
    valid: true,
    normalizedMimeType,
    resourceType: mapKindToResourceType(input.kind),
    maxBytes,
  };
}
