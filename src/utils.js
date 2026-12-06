import fs from 'fs';
import path from 'path';

export function loadUserAgents() {
  try {
    const uaFile = path.resolve(process.cwd(), 'user-agents.txt');
    const content = fs.readFileSync(uaFile, 'utf-8');
    return content.split('\n').map(line => line.trim()).filter(Boolean);
  } catch (err) {
    console.warn('Could not load user-agents.txt, using default.');
    return ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'];
  }
}

export function normalizeStatus(raw) {
  const s = (raw || '').toLowerCase().trim();
  if (s.includes('ongoing'))   return 'Ongoing';
  if (s.includes('complete'))  return 'Completed';
  if (s.includes('hiatus'))    return 'Hiatus';
  if (s.includes('dropped'))   return 'Dropped';
  return 'Unknown';
}

export function normalizeType(raw) {
  const s = (raw || '').toLowerCase().trim();
  if (s.includes('web novel'))   return 'Web Novel';
  if (s.includes('light novel')) return 'Light Novel';
  if (s.includes('manhwa'))      return 'Manhwa';
  if (s.includes('manhua'))      return 'Manhua';
  if (s.includes('manga'))       return 'Manga';
  if (s.includes('novel'))       return 'Novel';
  return 'Unknown';
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));
