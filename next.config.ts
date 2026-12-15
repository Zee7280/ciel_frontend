import type { NextConfig } from "next";
import path from "node:path";

const projectRoot = path.join(__dirname);

const partnerLogosHost =
    process.env.NEXT_PUBLIC_PARTNER_LOGOS_BASE_URL?.replace(/^https?:\/\//, "").split("/")[0] ??
    "ciel-storage-2026.s3.eu-north-1.amazonaws.com";

const tailwindcssPath = path.join(projectRoot, "node_modules/tailwindcss");

/**
 * Security headers on every page. Framing is limited to our own pages (the impact package and
 * scoring viewers are framed same-origin); a full script CSP is not set because inline scripts,
 * maps and the S3 / API origins would all need allow-listing first.
 */
const securityHeaders = [
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Magic-link tokens travel in query strings: send only the origin to other sites.
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
    outputFileTracingRoot: projectRoot,
    async headers() {
        return [{ source: "/:path*", headers: securityHeaders }];
    },
    // Parent folder has its own package.json; pin bundlers to this app so CSS
    // `@import "tailwindcss"` resolves from ciel_frontend/node_modules.
    turbopack: {
        root: projectRoot,
        resolveAlias: {
            tailwindcss: tailwindcssPath,
        },
    },
    webpack: (config) => {
        config.resolve ??= {};
        config.resolve.alias = {
            ...config.resolve.alias,
            tailwindcss: tailwindcssPath,
        };
        return config;
    },
    images: {
        remotePatterns: [
            {
                protocol: "https",
                hostname: partnerLogosHost,
                pathname: "/**",
            },
        ],
    },
};

export default nextConfig;
