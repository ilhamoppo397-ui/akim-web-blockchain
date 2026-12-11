import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

// Netlify memberi tanda NETLIFY saat membangun. Paket Netlify hanya dipasang
// di server Netlify (lihat netlify.toml), jadi tidak perlu ada di laptop.
const adapter = process.env.NETLIFY
  ? (await import('@astrojs/netlify')).default()
  : vercel();

// https://astro.build/config
export default defineConfig({
  site: 'https://akim.web.id',
  output: 'server',
  adapter,
});
