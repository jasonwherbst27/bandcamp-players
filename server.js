import express from 'express';
import path from 'path';
import { Readable } from 'stream';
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

async function getBandcampRelease(rawType, rawId, forceRefresh = false) {
  const cacheKey = `${rawType}:${rawId}`;
  if (!forceRefresh) {
    const cached = bcCastCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < BC_CAST_CACHE_TTL_MS) {
      return cached.payload;
    }
  }

  const tralbumType = rawType === 'track' ? 't' : 'a';
  const apiUrl = `https://bandcamp.com/api/mobile/25/tralbum_details?band_id=1&tralbum_type=${tralbumType}&tralbum_id=${rawId}`;
  const upstream = await fetch(apiUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });

  if (!upstream.ok) {
    throw new Error('Bandcamp upstream error: ' + upstream.status);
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

  return payload;
}

app.get('/api/bc-cast-media', async (req, res) => {
  const rawType = String(req.query.type || 'album').toLowerCase();
  const rawId = String(req.query.id || '').trim();

  if (rawType !== 'album' && rawType !== 'track') {
    return res.status(400).json({ ok: false, error: 'Invalid type' });
  }
  if (!/^\d{4,16}$/.test(rawId)) {
    return res.status(400).json({ ok: false, error: 'Invalid Bandcamp ID' });
  }

  try {
    const payload = await getBandcampRelease(rawType, rawId, false);
    const clientTracks = payload.tracks.map((t, idx) => ({
      num: t.num,
      id: t.id,
      title: t.title,
      duration: t.duration,
      streamUrl: `./api/bc-cast-audio?type=${encodeURIComponent(rawType)}&id=${encodeURIComponent(rawId)}&idx=${idx}`,
    }));
    return res.json({
      ok: true,
      id: payload.id,
      type: payload.type,
      title: payload.title,
      artist: payload.artist,
      artUrl: payload.artUrl,
      tracks: clientTracks,
    });
  } catch (err) {
    return res.status(502).json({ ok: false, error: 'Could not reach Bandcamp stream info' });
  }
});

app.get('/api/bc-cast-audio', async (req, res) => {
  const rawType = String(req.query.type || 'album').toLowerCase();
  const rawId = String(req.query.id || '').trim();
  const idx = parseInt(String(req.query.idx || '0'), 10);

  if (rawType !== 'album' && rawType !== 'track') {
    return res.status(400).send('Invalid type');
  }
  if (!/^\d{4,16}$/.test(rawId)) {
    return res.status(400).send('Invalid Bandcamp ID');
  }
  if (!Number.isInteger(idx) || idx < 0 || idx > 200) {
    return res.status(400).send('Invalid track index');
  }

  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    let payload = await getBandcampRelease(rawType, rawId, false);
    let track = payload.tracks[idx];
    if (!track || !track.streamUrl) {
      return res.status(404).send('Track not found');
    }

    const reqHeaders = {};
    if (typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/i.test(req.headers.range.trim())) {
      reqHeaders.Range = req.headers.range.trim();
    }

    let upstream = await fetch(track.streamUrl, {
      headers: reqHeaders,
      redirect: 'follow',
      signal: controller.signal,
    });

    // Retry once with fresh token if Bandcamp stream URL expired
    if (upstream.status === 403 || upstream.status === 410) {
      payload = await getBandcampRelease(rawType, rawId, true);
      track = payload.tracks[idx];
      if (!track || !track.streamUrl) {
        return res.status(404).send('Track not found');
      }
      upstream = await fetch(track.streamUrl, {
        headers: reqHeaders,
        redirect: 'follow',
        signal: controller.signal,
      });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(502).send('Upstream audio unavailable');
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (!upstream.body) {
      return res.end();
    }
    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (controller.signal.aborted) return;
    if (!res.headersSent) {
      res.status(502).send('Audio proxy error');
    }
  }
});

app.use(
  express.static(__dirname, {
    index: 'index.html',
    dotfiles: 'deny',
    setHeaders(res, filePath) {
      if (/\.(html|js)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    },
  })
);

app.listen(PORT, HOST, () => {
  console.log(`Bandcamp Players server running at http://${HOST}:${PORT}`);
});
