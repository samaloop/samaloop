/** @type {import('next').NextConfig} */
const nextConfig = {
    // Separate output allows production QA alongside an existing dev server.
    distDir: process.env.NEXT_BUILD_DIR || ".next",
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'v5.airtableusercontent.com'
            },
            {
                protocol: 'https',
                hostname: '**.supabase.co'
            }
        ]
    }
};

export default nextConfig;
