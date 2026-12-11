// SPDX-License-Identifier: MIT
import imageCompression from "browser-image-compression";
import { type UploadKind, validateUploadMetadata } from "@/lib/cloudinary/validation";
import type { AttachmentDeliveryType, AttachmentResourceType } from "@/types/domain";

interface SignUploadResponse {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  publicId: string;
  resourceType: AttachmentResourceType;
  deliveryType: AttachmentDeliveryType;
}

export interface VerifiedAttachmentUpload {
  attachment: {
    cloudinaryPublicId: string;
    resourceType: AttachmentResourceType;
    deliveryType: AttachmentDeliveryType;
    format: string | null;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    durationMs: number | null;
  };
  attachmentToken: string;
  signedUrl: string;
}

export interface VerifiedAvatarUpload {
  avatarUrl: string;
  publicId: string;
}

export function detectUploadKindForFile(file: File): UploadKind {
  const mime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (mime.startsWith("image/") && mime !== "image/svg+xml") {
    return "image";
  }
  if (mime.startsWith("video/")) {
    return "video";
  }
  if (mime.startsWith("audio/")) {
    return "audio";
  }
  return "file";
}

async function maybeCompressImage(file: File, kind: UploadKind): Promise<File> {
  if (kind !== "image" && kind !== "avatar") {
    return file;
  }

  const normalizedMime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime === "image/gif") {
    return file;
  }

  try {
    const compressed = await imageCompression(file, {
      maxSizeMB: kind === "avatar" ? 1 : 4,
      maxWidthOrHeight: kind === "avatar" ? 1024 : 2048,
      useWebWorker: true,
      preserveExif: false,
    });
    return new File([compressed], file.name, {
      type: compressed.type || file.type,
    });
  } catch {
    return file;
  }
}

export async function uploadFileToCloudinary(params: {
  file: File;
  kind: UploadKind;
  threadId?: string;
}): Promise<VerifiedAttachmentUpload | VerifiedAvatarUpload> {
  const processedFile = await maybeCompressImage(params.file, params.kind);
  const mimeType = processedFile.type || "application/octet-stream";

  const validation = validateUploadMetadata({
    kind: params.kind,
    fileName: processedFile.name,
    mimeType,
    sizeBytes: processedFile.size,
  });

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const signResponse = await fetch("/api/cloudinary/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: params.kind,
      fileName: processedFile.name,
      mimeType: validation.normalizedMimeType,
      sizeBytes: processedFile.size,
      threadId: params.threadId,
    }),
  });

  const signJson = (await signResponse.json().catch(() => null)) as
    (SignUploadResponse & { error?: string }) | null;

  if (!signResponse.ok || !signJson || !signJson.signature) {
    throw new Error(signJson?.error ?? "Không thể xin chữ ký tải tệp lên.");
  }

  const formData = new FormData();
  formData.append("file", processedFile);
  formData.append("api_key", signJson.apiKey);
  formData.append("timestamp", String(signJson.timestamp));
  formData.append("signature", signJson.signature);
  formData.append("public_id", signJson.publicId);
  formData.append("type", signJson.deliveryType);

  const cloudinaryUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    signJson.cloudName,
  )}/${encodeURIComponent(signJson.resourceType)}/upload`;

  const uploadResponse = await fetch(cloudinaryUrl, {
    method: "POST",
    body: formData,
  });

  if (!uploadResponse.ok) {
    throw new Error("Tải tệp lên máy chủ lưu trữ thất bại. Vui lòng thử lại.");
  }

  const verifyResponse = await fetch("/api/cloudinary/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: params.kind,
      publicId: signJson.publicId,
      fileName: processedFile.name,
      mimeType: validation.normalizedMimeType,
      threadId: params.threadId,
    }),
  });

  const verifyJson = (await verifyResponse.json().catch(() => null)) as
    (VerifiedAttachmentUpload & VerifiedAvatarUpload & { error?: string }) | null;

  if (!verifyResponse.ok || !verifyJson) {
    throw new Error(verifyJson?.error ?? "Không thể xác minh tệp đã tải lên.");
  }

  return verifyJson;
}
