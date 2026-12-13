import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const BLOCKED_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
]);

app.use((req, res, next) => {
  const normalized = req.path.toLowerCase();
  if (
    BLOCKED_PATHS.has(normalized) ||
    normalized.startsWith('/node_modules') ||
    normalized.startsWith('/.')
  ) {
    return res.status(404).send('Not found');
  }
  next();
});

const bcCastCache = new Map();
const BC_CAST_CACHE_TTL_MS = 5 * 60 * 1000;
const BC_CAST_CACHE_MAX = 120;

app.get('/api/bc-cast-media', async (req, res) => {
  const rawType = String(req.query.type || 'album').toLowerCase();
  const rawId = String(req.query.id || '').trim();

  if (rawType !== 'album' && rawType !== 'track') {
    return res.status(400).json({ ok: false, error: 'Invalid type' });
  }
  if (!/^\d{4,16}$/.test(rawId)) {
    return res.status(400).json({ ok: false, error: 'Invalid Bandcamp ID' });
  }

  const cacheKey = `${rawType}:${rawId}`;
  const cached = bcCastCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < BC_CAST_CACHE_TTL_MS) {
    return res.json(cached.payload);
  }

  try {
    const tralbumType = rawType === 'track' ? 't' : 'a';
    const apiUrl = `https://bandcamp.com/api/mobile/25/tralbum_details?band_id=1&tralbum_type=${tralbumType}&tralbum_id=${rawId}`;
    const upstream = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BandcampCastPlayer/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!upstream.ok) {
      return res.status(502).json({ ok: false, error: 'Bandcamp upstream error' });
    }

    const data = await upstream.json();
    const rawTracks = Array.isArray(data.tracks) ? data.tracks : [];
    const tracks = rawTracks
      .map((t, idx) => {
        const streamUrl = t && t.streaming_url && t.streaming_url['mp3-128'];
        if (!streamUrl || typeof streamUrl !== 'string') return null;
        return {
          num: Number(t.track_num) || idx + 1,
          id: String(t.track_id || t.id || idx + 1),
          title: String(t.title || `Track ${idx + 1}`),
          duration: Number(t.duration) || 0,
          streamUrl,
        };
      })
      .filter(Boolean);

    const artId = data.art_id || (data.album_art_id ?? null);
    const artUrl = artId ? `https://f4.bcbits.com/img/a${artId}_10.jpg` : '';
    const payload = {
      ok: true,
      id: rawId,
      type: rawType,
      title: String(data.title || ''),
      artist: String((data.band && data.band.name) || data.tralbum_artist || ''),
      artUrl,
      tracks,
    };

    if (tracks.length > 0) {
      if (bcCastCache.size >= BC_CAST_CACHE_MAX) {
        const oldestKey = bcCastCache.keys().next().value;
        if (oldestKey) bcCastCache.delete(oldestKey);
      }
      bcCastCache.set(cacheKey, { ts: Date.now(), payload });
    }

    return res.json(payload);
  } catch (err) {
    return res.status(502).json({ ok: false, error: 'Could not reach Bandcamp stream info' });
  }
});

app.use(
  express.static(__dirname, {
    index: 'index.html',
    dotfiles: 'deny',
  })
);

app.listen(PORT, HOST, () => {
  console.log(`Bandcamp Players server running at http://${HOST}:${PORT}`);
});
