import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeHtml(html: string): string {
  return html
    .replace(/<\s*(script|iframe|object|embed|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|style)[^>]*\/?\s*>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

function formatErrorSummary(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b|invalid api key/i.test(message)) {
    return 'The configured Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|quota/i.test(message)) {
    return 'The Gemini API quota has been reached. Please try again later or select a billing-enabled key in Settings > Secrets.';
  }
  if (error instanceof Error && error.message) {
    return error.message.slice(0, 200);
  }
  return 'Unknown Gemini API error';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health/ai', (_req, res) => {
    res.json({ configured: Boolean(getGeminiClient()) });
  });

  app.get('/robots.txt', (_req, res) => {
    res
      .type('text/plain; charset=utf-8')
      .set('Cache-Control', 'public, max-age=3600')
      .send('User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://stillsearching.in/sitemap.xml\n');
  });

  app.get('/sitemap.xml', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://stillsearching.in/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;
    res
      .type('application/xml; charset=utf-8')
      .set('Cache-Control', 'public, max-age=3600')
      .send(xml);
  });

  app.post('/api/ideas/titles', async (req, res) => {
    const domain = typeof req.body?.domain === 'string' ? req.body.domain.trim().slice(0, 120) : 'IoT';
    const theme = typeof req.body?.theme === 'string' ? req.body.theme.trim().slice(0, 120) : 'Smart';
    const context = typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 300) : '';

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'The AI idea generator is missing its API key. Please add GEMINI_API_KEY in Settings > Secrets and restart the server.',
      });
    }

    try {
      const prompt = [
        'Generate exactly 10 creative, practical electronics project titles for college students.',
        `Domain: ${domain}`,
        `Theme: ${theme}`,
        context ? `Additional Context: ${context}` : '',
        'Keep each title concise (3 to 7 words) and distinct.',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      });

      const rawText = (interaction.output_text ?? '')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/, '')
        .replace(/\s*```$/, '')
        .trim();

      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((item) => typeof item === 'string')) {
        return res.json({ titles: parsed.slice(0, 10) });
      }
      return res.status(502).json({
        error: 'Unable to parse generated project ideas. Please try again.',
      });
    } catch (error) {
      console.error('Gemini Titles Error:', error);
      return res.status(502).json({
        error: formatErrorSummary(error),
      });
    }
  });

  app.post('/api/ideas/detail', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 200) : '';
    if (!title) {
      return res.status(400).json({ error: 'Please provide a project title.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'The AI project guide generator is missing its API key. Please add GEMINI_API_KEY in Settings > Secrets and restart the server.',
      });
    }

    try {
      const prompt = [
        `Provide a detailed, practical electronics project guide for: "${title}".`,
        'Target audience: College engineering students.',
        'Format: Clean HTML snippet using only <h3>, <h4>, <p>, <ul>, <li>, <strong>, <code> tags. No <html>, <head>, <body>, or markdown code fences.',
        'Include these sections: Overview, Components Required, Working Principle, Build Steps, and Real-World Applications.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        generation_config: { thinking_level: 'low' },
      });

      const rawHtml = (interaction.output_text ?? '')
        .trim()
        .replace(/^```html\s*/i, '')
        .replace(/^```\s*/, '')
        .replace(/\s*```$/, '')
        .trim();

      if (!rawHtml) {
        return res.status(502).json({ error: 'No project details were returned. Please try again.' });
      }
      return res.json({ html: sanitizeHtml(rawHtml) });
    } catch (error) {
      console.error('Gemini Details Error:', error);
      return res.status(502).json({
        error: formatErrorSummary(error),
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/images', express.static(path.join(distPath, 'images'), { maxAge: '7d' }));
    app.use('/assets', express.static(path.join(distPath, 'assets'), { maxAge: '30d', immutable: true }));
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.set('Cache-Control', 'public, max-age=0, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
