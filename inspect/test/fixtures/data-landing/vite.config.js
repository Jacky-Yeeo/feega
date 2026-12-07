import pg from 'pg';
import { defineConfig, loadEnv } from 'vite';

const DAY_MS = 86_400_000;
const DAYS = 14;

function visits() {
  return Array.from({ length: DAYS }, (_, i) => ({
    day: new Date(Date.UTC(2026, 11, 7) - (DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10),
    visits: 120 + ((i * 37) % 90) + i * 6
  }));
}

function api(url) {
  return {
    name: 'landing-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) {
          return next();
        }
        res.setHeader('content-type', 'application/json');
        if (req.url.startsWith('/api/visits')) {
          return res.end(JSON.stringify({ data: visits() }));
        }
        const client = new pg.Client({ connectionString: url });
        try {
          await client.connect();
          if (req.url.startsWith('/api/testimonials')) {
            return res.end(JSON.stringify((await client.query('select id, author, role, quote from testimonials where published order by id')).rows));
          }
          if (req.url.startsWith('/api/waitlist-count')) {
            return res.end(JSON.stringify((await client.query('select count(*)::int as n from waitlist')).rows[0]));
          }
          res.statusCode = 404;
          res.end('{}');
        } catch (error) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(error.message) }));
        } finally {
          await client.end().catch(() => undefined);
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => ({ plugins: [api(loadEnv(mode, process.cwd(), '').DATABASE_URL)] }));
