const backendUrl = process.env.RENDER_BACKEND_URL?.trim();

if (!backendUrl) {
  throw new Error('Configura RENDER_BACKEND_URL en Vercel con la URL HTTPS del backend.');
}

const backend = new URL(backendUrl);
if (
  backend.protocol !== 'https:' ||
  backend.username ||
  backend.password ||
  backend.pathname !== '/' ||
  backend.search ||
  backend.hash
) {
  throw new Error('RENDER_BACKEND_URL debe contener únicamente el origen HTTPS del backend.');
}

export const config = {
  framework: 'vite',
  installCommand: 'npm ci --include=dev --ignore-scripts',
  buildCommand: 'npm run build -w frontend',
  outputDirectory: 'frontend/dist',
  rewrites: [
    { source: '/api', destination: `${backend.origin}/api` },
    { source: '/api/:path*', destination: `${backend.origin}/api/:path*` },
    { source: '/(.*)', destination: '/index.html' },
  ],
};
