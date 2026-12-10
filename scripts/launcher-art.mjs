import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

// Deterministic launcher artwork. Match the native adaptive foreground vector.
const res = 'android/app/src/main/res';
const dice = `<path fill="#EAB966" d="M38 26 L76 32 Q82 33 81 39 L75 77 Q74 83 68 82 L30 76 Q24 75 25 69 L31 31 Q32 25 38 26Z"/><rect x="27" y="32" width="50" height="50" rx="8" fill="#FFF5DF"/>${[[42,47],[62,47],[52,57],[42,67],[62,67]].map(([cx,cy]) => `<circle cx="${cx}" cy="${cy}" r="4" fill="#123B39"/>`).join('')}`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="108" height="108" viewBox="0 0 108 108"><rect width="108" height="108" fill="#123B39"/>${dice}</svg>`;
for (const [density, size] of [['mdpi',80],['hdpi',120],['xhdpi',160],['xxhdpi',240],['xxxhdpi',320]]) {
  const dir = path.join(res, `mipmap-${density}`); await fs.mkdir(dir,{recursive:true});
  await sharp(Buffer.from(icon)).resize(size,size).png().toFile(path.join(dir,'ic_launcher.png'));
}
const banner = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#123B39"/><path d="M220 0 L320 90 L320 0Z M0 145 L35 180 H0Z" fill="#1C504B"/><rect x="14" y="14" width="292" height="152" rx="12" fill="none" stroke="#EAB966" stroke-opacity=".35"/><g transform="translate(-8 28) scale(1.1)">${dice}</g><g fill="#FFF5DF" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold"><text x="114" y="82" font-size="21">Настольные</text><text x="114" y="111" font-size="27">игры</text></g><rect x="115" y="129" width="44" height="3" rx="1.5" fill="#EAB966"/></svg>`;
await fs.mkdir(path.join(res,'drawable-xhdpi'),{recursive:true});
// Explicit bitmap for TV launchers that do not render inherited adaptive icons.
await sharp(Buffer.from(icon)).resize(160,160).png().toFile(path.join(res,'drawable-xhdpi/tv_launcher_icon.png'));
await sharp(Buffer.from(banner)).png().toFile(path.join(res,'drawable-xhdpi/tv_banner.png'));
console.log('Launcher icons and TV banner generated.');
