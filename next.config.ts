import type {NextConfig} from "next";

const nextConfig: NextConfig = {
    images: {
        remotePatterns: [new URL('https://cdn.jsdelivr.net/**')],
    },
    // Tell Next.js to statically evaluate and include these imports during build
    outputFileTracingIncludes: {
        '/': ['./articles/**/*'],
    },
};

export default nextConfig;
