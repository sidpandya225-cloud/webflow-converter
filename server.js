const express = require('express');
const cors = require('cors');
const cheerio = require('cheerio');
const archiver = require('archiver');
const path = require('path');

const app = express();
app.use(cors());

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/convert', async (req, res) => {
  const targetUrl = req.query.url;
  const framework = req.query.framework || 'astro';

  if (!targetUrl) {
    return res.status(400).json({ error: 'URL missing che' });
  }

  try {
    const response = await fetch(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });

    if (!response.ok) throw new Error(`Site fetch nathi thai (Status: ${response.status})`);

    const html = await response.text();
    const $ = cheerio.load(html);
    $('.w-webflow-badge').remove();

    const title = $('title').text() || 'Webflow Site';
    const stylesheets = [];
    $('head link[rel="stylesheet"]').each((_, el) => {
      const href = $(el).attr('href');
      if (href) stylesheets.push(href);
    });
    const bodyHtml = $('body').html() || '';

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="webflow-to-${framework}.zip"`);

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.pipe(res);

    if (framework === 'astro') {
      const pkg = JSON.stringify({
        name: 'webflow-astro',
        type: 'module',
        version: '0.0.1',
        scripts: { dev: 'astro dev', build: 'astro build' },
        dependencies: { astro: '^4.15.0' }
      }, null, 2);

      const linksHtml = stylesheets.map(h => `<link rel="stylesheet" href="${h}" />`).join('\n    ');
      const page = `---\n---\n<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${title}</title>\n  ${linksHtml}\n</head>\n<body>\n${bodyHtml}\n</body>\n</html>`;

      archive.append(pkg, { name: 'package.json' });
      archive.append(`import { defineConfig } from 'astro/config';\nexport default defineConfig({});\n`, { name: 'astro.config.mjs' });
      archive.append(page, { name: 'src/pages/index.astro' });
    } else if (framework === 'nextjs') {
      const pkg = JSON.stringify({
        name: 'webflow-nextjs',
        version: '0.1.0',
        scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
        dependencies: { next: '14.2.5', react: '^18', 'react-dom': '^18' }
      }, null, 2);

      const linksJsx = stylesheets.map(h => `<link rel="stylesheet" href="${h}" />`).join('\n        ');
      const layout = `export const metadata = { title: ${JSON.stringify(title)} };\nexport default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <head>\n        ${linksJsx}\n      </head>\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
      const page = `export default function Home() {\n  return <div dangerouslySetInnerHTML={{ __html: ${JSON.stringify(bodyHtml)} }} />;\n}\n`;

      archive.append(pkg, { name: 'package.json' });
      archive.append(layout, { name: 'app/layout.js' });
      archive.append(page, { name: 'app/page.js' });
    } else {
      const pkg = JSON.stringify({
        name: 'webflow-react',
        version: '0.1.0',
        type: 'module',
        scripts: { dev: 'vite', build: 'vite build' },
        dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1' },
        devDependencies: { vite: '^5.4.0', '@vitejs/plugin-react': '^4.3.1' }
      }, null, 2);

      const linksHtml = stylesheets.map(h => `<link rel="stylesheet" href="${h}" />`).join('\n    ');
      const indexHtml = `<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>${title}</title>\n    ${linksHtml}\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.jsx"></script>\n  </body>\n</html>`;
      const mainJsx = `import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App';\nReactDOM.createRoot(document.getElementById('root')).render(<App />);\n`;
      const appJsx = `export default function App() {\n  return <div dangerouslySetInnerHTML={{ __html: ${JSON.stringify(bodyHtml)} }} />;\n}\n`;

      archive.append(pkg, { name: 'package.json' });
      archive.append(indexHtml, { name: 'index.html' });
      archive.append(mainJsx, { name: 'src/main.jsx' });
      archive.append(appJsx, { name: 'src/App.jsx' });
    }

    await archive.finalize();
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5050;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`App ready on port ${PORT}`);
});