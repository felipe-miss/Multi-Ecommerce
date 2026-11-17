const blobStoreHostname = process.env.BLOB_STORE_ID
  ?.replace(/^store_/, "")
  .toLowerCase()

// Baseline hardening for every response. No CSP here on purpose: Stripe Checkout, Blob images
// and Google sign-in need a tuned policy; add it separately once tested.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Anti-clickjacking while still allowing the v0 preview iframe.
  { key: "Content-Security-Policy", value: "frame-ancestors 'self' https://*.vusercontent.net https://v0.dev https://v0.app" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(self \"https://checkout.stripe.com\")" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
]

const nextConfig = {
  serverExternalPackages: ["sharp"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
  outputFileTracingIncludes: {
    "/api/internal/social-publish-due": ["./assets/fonts/*.ttf"],
  },
  images: {
    remotePatterns: blobStoreHostname
      ? [
          {
            protocol: "https",
            hostname: `${blobStoreHostname}.public.blob.vercel-storage.com`,
            port: "",
            pathname: "/uploads/**",
            search: "",
          },
        ]
      : [],
  },
}

module.exports = nextConfig
