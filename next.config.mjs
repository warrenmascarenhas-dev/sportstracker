/** @type {import('next').NextConfig} */
export default {
  serverExternalPackages: ["@electric-sql/pglite"],
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};
