// SPDX-License-Identifier: MIT
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const isLocalSupabase =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1")) ||
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://localhost"));

const connectSrc = [
  "'self'",
  "https://*.supabase.co",
  "wss://*.supabase.co",
  "https://api.cloudinary.com",
  "https://res.cloudinary.com",
  "wss://*.livekit.cloud",
  "https://*.livekit.cloud",
  ...(isDev || isLocalSupabase
    ? [
        "http://127.0.0.1:54321",
        "ws://127.0.0.1:54321",
        "http://localhost:54321",
        "ws://localhost:54321",
      ]
    : []),
].join(" ");

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://res.cloudinary.com https://*.klipy.com https://lh3.googleusercontent.com",
  "media-src 'self' blob: https://res.cloudinary.com",
  `connect-src ${connectSrc}`,
  "font-src 'self'",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), notifications=(self)",
  },
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "*.klipy.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
