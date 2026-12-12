import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Deterministically generates public/m4violin.vcf (strict RFC 2426 vCard 3.0, CRLF, UTF-8)
 * from public/data/site.config.json without triggering redundant file-watch writes.
 */
function syncVcardFromSiteConfig() {
  const configPath = resolve(__dirname, 'public/data/site.config.json');
  const vcfPath = resolve(__dirname, 'public/m4violin.vcf');

  if (!existsSync(configPath)) return;

  const raw = readFileSync(configPath, 'utf8');
  const config = JSON.parse(raw);
  const contact = config?.contact ?? {};

  const whatsappDigits = String(contact.whatsappNumber || '').replace(/\D/g, '');
  const email = String(contact.email || 'miguelvlmusic@gmail.com').trim();

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:M4 Violin — Miguel Valdés',
    'N:Valdés;Miguel;;;',
    'ORG:M4 Violin',
    'TITLE:Violinista de Concierto & Eventos',
    ...(whatsappDigits ? [`TEL;TYPE=CELL,VOICE,WHATSAPP:+${whatsappDigits}`] : []),
    ...(email ? [`EMAIL;TYPE=INTERNET,WORK:${email}`] : []),
    'URL:https://m4violin.com',
    'ADR;TYPE=WORK:;;;Ciudad del Carmen;Campeche;;México',
    'NOTE:Violín acústico y eléctrico en vivo para bodas, galas y eventos privados en Ciudad del Carmen.',
    'END:VCARD',
  ];

  const nextContent = `${lines.join('\r\n')}\r\n`;
  const prevContent = existsSync(vcfPath) ? readFileSync(vcfPath, 'utf8') : null;

  if (prevContent !== nextContent) {
    writeFileSync(vcfPath, nextContent, 'utf8');
  }
}

function m4VcardPlugin() {
  const configPath = resolve(__dirname, 'public/data/site.config.json');

  return {
    name: 'm4-vcard-sync',
    buildStart() {
      syncVcardFromSiteConfig();
    },
    configureServer(server) {
      syncVcardFromSiteConfig();
      server.watcher.add(configPath);
      server.watcher.on('change', (changedPath) => {
        if (resolve(changedPath) === configPath) {
          try {
            syncVcardFromSiteConfig();
          } catch (err) {
            console.warn('[m4-vcard-sync] Error al sincronizar m4violin.vcf:', err);
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), m4VcardPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        live: resolve(__dirname, 'live/index.html'),
      },
    },
  },
});
