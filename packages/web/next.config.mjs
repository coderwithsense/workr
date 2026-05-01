/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: [
      "@0gfoundation/0g-ts-sdk",
      "@0gfoundation/0g-compute-ts-sdk",
      "ethers",
    ],
  },

  // The 0G compute SDK targets Node by default. Its package.json declares
  // browser stubs for `fs`, `path`, `os` — but missed `fs/promises`. We stub
  // it here so client bundles compile. The runtime code paths that actually
  // touch fs/promises only run server-side (file uploads, etc.), so the stub
  // never fires from the browser flows we use.
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...(config.resolve.fallback ?? {}),
        fs: false,
        "fs/promises": false,
        path: false,
        os: false,
        child_process: false,
        readline: false,
        tls: false,
        net: false,
        worker_threads: false,
      };
    }
    return config;
  },
};

export default nextConfig;
