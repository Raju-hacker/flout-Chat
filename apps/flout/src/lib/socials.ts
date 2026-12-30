export const SOCIALS = [
  { key: 'instagram', label: 'Instagram', base: 'https://instagram.com/' },
  { key: 'x', label: 'X (Twitter)', base: 'https://x.com/' },
  { key: 'tiktok', label: 'TikTok', base: 'https://tiktok.com/@' },
  { key: 'youtube', label: 'YouTube', base: 'https://youtube.com/@' },
  { key: 'linkedin', label: 'LinkedIn', base: 'https://linkedin.com/in/' },
  { key: 'github', label: 'GitHub', base: 'https://github.com/' },
  { key: 'facebook', label: 'Facebook', base: 'https://facebook.com/' },
  { key: 'snapchat', label: 'Snapchat', base: 'https://snapchat.com/add/' },
  { key: 'website', label: 'Website', base: '' },
] as const;

export function socialUrl(key: string, value: string) {
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return v;
  const s = SOCIALS.find(x => x.key === key);
  return s?.base ? s.base + v.replace(/^@/, '') : `https://${v}`;
}
