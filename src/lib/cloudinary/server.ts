// SPDX-License-Identifier: MIT
import "server-only";
import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import type { AttachmentDeliveryType, AttachmentResourceType } from "@/types/domain";
import type { UploadKind } from "@/lib/cloudinary/validation";

let configured = false;

function getCloudinaryClient() {
  if (!configured) {
    cloudinary.config({
      cloud_name: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
      api_key: serverEnv.CLOUDINARY_API_KEY,
      api_secret: serverEnv.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

export interface SignedUploadParams {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  publicId: string;
  resourceType: AttachmentResourceType;
  deliveryType: AttachmentDeliveryType;
}

export function getDeliveryTypeForKind(kind: UploadKind): AttachmentDeliveryType {
  // Avatars use standard public 'upload' delivery so profile/group avatar URLs stored
  // in profiles.avatar_url and threads.avatar_url do not expire across sessions.
  // All private message attachments use 'authenticated' delivery.
  return kind === "avatar" ? "upload" : "authenticated";
}

export function buildUserScopedFolder(userId: string, threadId?: string): string {
  return `chat_private/${userId}/${threadId ?? "avatars"}`;
}

export function generateUploadSignature(params: {
  userId: string;
  threadId?: string;
  kind: UploadKind;
  resourceType: AttachmentResourceType;
}): SignedUploadParams {
  const client = getCloudinaryClient();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = buildUserScopedFolder(params.userId, params.threadId);
  const publicId = `${folder}/${crypto.randomUUID()}`;
  const deliveryType = getDeliveryTypeForKind(params.kind);

  // Signing full public_id (with folder path) guarantees consistent pathing in both
  // Cloudinary fixed-folder and dynamic-folder product environments.
  const paramsToSign: Record<string, string | number> = {
    public_id: publicId,
    timestamp,
    type: deliveryType,
  };

  const signature = client.utils.api_sign_request(
    paramsToSign,
    serverEnv.CLOUDINARY_API_SECRET,
  );

  return {
    signature,
    timestamp,
    apiKey: serverEnv.CLOUDINARY_API_KEY,
    cloudName: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    folder,
    publicId,
    resourceType: params.resourceType,
    deliveryType,
  };
}

export interface VerifiedCloudinaryResource {
  publicId: string;
  resourceType: AttachmentResourceType;
  deliveryType: AttachmentDeliveryType;
  format: string | null;
  bytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  secureUrl: string;
}

export async function verifyCloudinaryAsset(params: {
  publicId: string;
  resourceType: AttachmentResourceType;
  deliveryType: AttachmentDeliveryType;
}): Promise<VerifiedCloudinaryResource> {
  const client = getCloudinaryClient();
  const resource = (await client.api.resource(params.publicId, {
    resource_type: params.resourceType,
    type: params.deliveryType,
  })) as {
    public_id: string;
    resource_type: string;
    type: string;
    format?: string;
    bytes: number;
    width?: number;
    height?: number;
    duration?: number;
    secure_url: string;
  };

  const durationMs =
    typeof resource.duration === "number" && Number.isFinite(resource.duration)
      ? Math.max(0, Math.round(resource.duration * 1000))
      : null;

  return {
    publicId: resource.public_id,
    resourceType: params.resourceType,
    deliveryType: params.deliveryType,
    format: resource.format ? resource.format.slice(0, 30) : null,
    bytes: resource.bytes,
    width:
      typeof resource.width === "number" && resource.width > 0 ? resource.width : null,
    height:
      typeof resource.height === "number" && resource.height > 0 ? resource.height : null,
    durationMs,
    secureUrl: resource.secure_url,
  };
}

export function buildAvatarDeliveryUrl(publicId: string): string {
  const client = getCloudinaryClient();
  return client.url(publicId, {
    resource_type: "image",
    type: "upload",
    secure: true,
    urlAnalytics: false,
    transformation: [
      {
        width: 512,
        height: 512,
        crop: "limit",
        fetch_format: "auto",
        quality: "auto",
      },
    ],
  });
}

export function buildSignedThumbnailUrl(params: {
  publicId: string;
  resourceType: AttachmentResourceType;
  deliveryType?: AttachmentDeliveryType;
  ttlSeconds?: number;
}): string {
  const client = getCloudinaryClient();
  const deliveryType = params.deliveryType ?? "authenticated";

  if (params.resourceType === "raw") {
    return buildPrivateDownloadUrl({
      publicId: params.publicId,
      deliveryType,
      ttlSeconds: params.ttlSeconds ?? 300,
    });
  }

  return client.url(params.publicId, {
    resource_type: params.resourceType,
    type: deliveryType,
    secure: true,
    sign_url: deliveryType === "authenticated",
    urlAnalytics: false,
    transformation: [{ fetch_format: "auto", quality: "auto" }],
  });
}

export function buildPrivateDownloadUrl(params: {
  publicId: string;
  format?: string | null;
  deliveryType?: AttachmentDeliveryType;
  ttlSeconds?: number;
  attachment?: boolean;
}): string {
  const client = getCloudinaryClient();
  const expiresAt = Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? 300);

  return client.utils.private_download_url(params.publicId, params.format ?? "", {
    resource_type: "raw",
    type: params.deliveryType ?? "authenticated",
    expires_at: expiresAt,
    attachment: params.attachment ?? true,
  });
}

export async function destroyCloudinaryAsset(params: {
  publicId: string;
  resourceType: AttachmentResourceType;
  deliveryType: AttachmentDeliveryType;
}): Promise<void> {
  const client = getCloudinaryClient();
  await client.uploader.destroy(params.publicId, {
    resource_type: params.resourceType,
    type: params.deliveryType,
    invalidate: true,
  });
}
