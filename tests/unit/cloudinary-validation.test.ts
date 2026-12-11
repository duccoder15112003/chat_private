// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  MAX_MEDIA_UPLOAD_BYTES,
  MAX_STANDARD_UPLOAD_BYTES,
  validateUploadMetadata,
} from "@/lib/cloudinary/validation";

describe("validateUploadMetadata", () => {
  it("enforces 10MB limit for images and files", () => {
    const okImage = validateUploadMetadata({
      kind: "image",
      fileName: "avatar.png",
      mimeType: "image/png",
      sizeBytes: MAX_STANDARD_UPLOAD_BYTES,
    });
    expect(okImage.valid).toBe(true);
    if (okImage.valid) {
      expect(okImage.resourceType).toBe("image");
      expect(okImage.maxBytes).toBe(MAX_STANDARD_UPLOAD_BYTES);
    }

    const oversizedImage = validateUploadMetadata({
      kind: "image",
      fileName: "huge.png",
      mimeType: "image/png",
      sizeBytes: MAX_STANDARD_UPLOAD_BYTES + 1,
    });
    expect(oversizedImage.valid).toBe(false);

    const oversizedFile = validateUploadMetadata({
      kind: "file",
      fileName: "report.pdf",
      mimeType: "application/pdf",
      sizeBytes: MAX_STANDARD_UPLOAD_BYTES + 1,
    });
    expect(oversizedFile.valid).toBe(false);
  });

  it("enforces 25MB limit for video and audio", () => {
    const okVideo = validateUploadMetadata({
      kind: "video",
      fileName: "clip.mp4",
      mimeType: "video/mp4",
      sizeBytes: MAX_MEDIA_UPLOAD_BYTES,
    });
    expect(okVideo.valid).toBe(true);
    if (okVideo.valid) {
      expect(okVideo.resourceType).toBe("video");
    }

    const oversizedVideo = validateUploadMetadata({
      kind: "video",
      fileName: "movie.mp4",
      mimeType: "video/mp4",
      sizeBytes: MAX_MEDIA_UPLOAD_BYTES + 1,
    });
    expect(oversizedVideo.valid).toBe(false);

    const oversizedAudio = validateUploadMetadata({
      kind: "audio",
      fileName: "voice.ogg",
      mimeType: "audio/ogg",
      sizeBytes: MAX_MEDIA_UPLOAD_BYTES + 1,
    });
    expect(oversizedAudio.valid).toBe(false);
  });

  it("blocks executable and script extensions", () => {
    const blockedCases = [
      { fileName: "malware.exe", mimeType: "application/pdf" },
      { fileName: "setup.bat", mimeType: "text/plain" },
      { fileName: "payload.js", mimeType: "text/plain" },
      { fileName: "index.html", mimeType: "text/plain" },
      { fileName: "vector.svg", mimeType: "image/png" },
      { fileName: "SCRIPT.JS", mimeType: "text/plain" },
    ];

    for (const testCase of blockedCases) {
      const res = validateUploadMetadata({
        kind: testCase.mimeType.startsWith("image/") ? "image" : "file",
        fileName: testCase.fileName,
        mimeType: testCase.mimeType,
        sizeBytes: 1024,
      });
      expect(res.valid).toBe(false);
    }
  });

  it("strips codec suffixes for audio MIME types and supports ogg/mp4/webm", () => {
    const opusAudio = validateUploadMetadata({
      kind: "audio",
      fileName: "voice-1.webm",
      mimeType: "audio/webm;codecs=opus",
      sizeBytes: 2048,
    });
    expect(opusAudio.valid).toBe(true);
    if (opusAudio.valid) {
      expect(opusAudio.normalizedMimeType).toBe("audio/webm");
      expect(opusAudio.resourceType).toBe("video");
    }

    const oggAudio = validateUploadMetadata({
      kind: "audio",
      fileName: "voice-2.ogg",
      mimeType: "audio/ogg; codecs=opus",
      sizeBytes: 2048,
    });
    expect(oggAudio.valid).toBe(true);
    if (oggAudio.valid) {
      expect(oggAudio.normalizedMimeType).toBe("audio/ogg");
    }

    const mp4Audio = validateUploadMetadata({
      kind: "audio",
      fileName: "voice-3.m4a",
      mimeType: "audio/mp4",
      sizeBytes: 2048,
    });
    expect(mp4Audio.valid).toBe(true);
    if (mp4Audio.valid) {
      expect(mp4Audio.normalizedMimeType).toBe("audio/mp4");
    }
  });

  it("rejects unsupported or blocked MIME types", () => {
    const svgImage = validateUploadMetadata({
      kind: "image",
      fileName: "fake.png",
      mimeType: "image/svg+xml",
      sizeBytes: 512,
    });
    expect(svgImage.valid).toBe(false);

    const htmlFile = validateUploadMetadata({
      kind: "file",
      fileName: "notes.txt",
      mimeType: "text/html",
      sizeBytes: 512,
    });
    expect(htmlFile.valid).toBe(false);

    const zeroBytes = validateUploadMetadata({
      kind: "file",
      fileName: "empty.pdf",
      mimeType: "application/pdf",
      sizeBytes: 0,
    });
    expect(zeroBytes.valid).toBe(false);
  });
});
