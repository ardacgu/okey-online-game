import type { MetadataRoute } from 'next';

const appDescription = 'Klassisches türkisches Okey als kostenlos spielbare Web-App.';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Okey Online',
    short_name: 'Okey',
    description: appDescription,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#1b0f08',
    theme_color: '#2a160c',
    icons: [
      {
        src: '/images/okey-logo.png',
        sizes: '1254x1254',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
