/** @type {import('next').NextConfig} */
export default {
  serverExternalPackages: ["@electric-sql/pglite"],
  devIndicators: false,
  // These addresses contain secrets, so other sites aren't told them.
  headers: () => ["/join/:path*", "/password/:path*"].map((source) => ({ source, headers: [{ key: "Referrer-Policy", value: "same-origin" }] })),
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};
