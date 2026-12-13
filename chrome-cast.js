/* Shared Desktop Chrome Cast Tab Guide, Built-In Volume-Controlled Player Deck & Living-Room TV Stage
 * - Keeps Chrome's native "Cast tab" completely intact (no cast_sender.js override).
 * - Automatically upgrades the bottom player bar into a native-themed, volume-controlled audio deck
 *   backed by the same-origin /api/bc-cast-audio proxy so 0-100% volume & mute work IMMEDIATELY
 *   locally and while casting — with a 1-click switch to the original Bandcamp iframe anytime.
 * - Falls back gracefully to Bandcamp's embed for streaming-disabled releases or offline viewing.
 */
(function () {
  "use strict";
  if (window.__BC_CHROME_CAST_INIT__) return;
  window.__BC_CHROME_CAST_INIT__ = true;

  const CAST_ICON_SVG =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/>' +
      '<path d="M2 12a9 9 0 0 1 8 8"/>' +
      '<path d="M2 16a5 5 0 0 1 4 4"/>' +
      '<line x1="2" y1="20" x2="2.01" y2="20"/>' +
    '</svg>';

  const PLAY_SVG =
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
      '<path d="M4 2.5L13.5 8L4 13.5V2.5Z"/>' +
    '</svg>';

  const PAUSE_SVG =
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
      '<rect x="3.5" y="2.5" width="3.2" height="11" rx="0.6"/>' +
      '<rect x="9.3" y="2.5" width="3.2" height="11" rx="0.6"/>' +
    '</svg>';

  const PREV_SVG =
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
      '<rect x="2.5" y="3" width="2" height="10"/>' +
      '<path d="M13 3L5.5 8L13 13V3Z"/>' +
    '</svg>';

  const NEXT_SVG =
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
      '<rect x="11.5" y="3" width="2" height="10"/>' +
      '<path d="M3 3L10.5 8L3 13V3Z"/>' +
    '</svg>';

  function speakerSvg(level, isMuted) {
    if (isMuted || level <= 0.001) {
      return (
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
          '<line x1="23" y1="9" x2="17" y2="15"/>' +
          '<line x1="17" y1="9" x2="23" y2="15"/>' +
        '</svg>'
      );
    }
    if (level < 0.5) {
      return (
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
          '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>' +
        '</svg>'
      );
    }
    return (
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
        '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>' +
        '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>' +
      '</svg>'
    );
  }

  const VOL_STORAGE_KEY = "bc_cast_volume_v1";
  const MUTE_STORAGE_KEY = "bc_cast_muted_v1";

  const isIndexPage =
    /(?:^|\/)index\.html$/i.test(window.location.pathname) ||
    window.location.pathname === "/" ||
    Boolean(document.getElementById("player-grid"));

  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function loadSavedVolume() {
    try {
      const v = parseFloat(localStorage.getItem(VOL_STORAGE_KEY) || "");
      if (Number.isFinite(v) && v >= 0 && v <= 1) return v;
    } catch (_) {}
    return 0.85;
  }

  function loadSavedMuted() {
    try {
      return localStorage.getItem(MUTE_STORAGE_KEY) === "1";
    } catch (_) {}
    return false;
  }

  function persistVolume(vol, muted) {
    try {
      localStorage.setItem(VOL_STORAGE_KEY, String(vol));
      localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch (_) {}
  }

  function detectBrowser() {
    const ua = navigator.userAgent || "";
    const isEdge = /Edg\//.test(ua);
    const isOpera = /OPR\//.test(ua);
    const isFirefox = /Firefox\//.test(ua);
    const isSafari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua);
    const isChrome = (/Chrome\//.test(ua) || /Chromium\//.test(ua)) && !isEdge && !isOpera;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
    return { isChrome, isEdge, isOpera, isFirefox, isSafari, isMobile };
  }

  function upgradeArtUrl(src) {
    if (!src) return "";
    return src.replace(/(f4\.bcbits\.com\/img\/a\d+_)(\d+)(\.jpg)/i, "$110$3");
  }

  function cleanText(el) {
    return el ? (el.textContent || "").replace(/\s+/g, " ").trim() : "";
  }

  function fmtDur(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function parseBandcampKey(keyOrSrc) {
    if (!keyOrSrc) return null;
    const m = String(keyOrSrc).match(/(album|track)=(\d{4,16})/i);
    if (!m) return null;
    return { type: m[1].toLowerCase(), id: m[2], key: m[1].toLowerCase() + "=" + m[2] };
  }

  function readNowPlaying() {
    if (window.__BC_NOW_PLAYING__ && window.__BC_NOW_PLAYING__.title) {
      const base = Object.assign({}, window.__BC_NOW_PLAYING__);
      if (!base.key && base.embedSrc) {
        const parsed = parseBandcampKey(base.embedSrc);
        if (parsed) base.key = parsed.key;
      }
      return base;
    }

    const brandEl =
      document.querySelector(".brand") ||
      document.querySelector(".brand-title") ||
      document.querySelector(".brand-wordmark") ||
      document.querySelector(".masthead-brand");
    const collection = cleanText(brandEl) || document.title.split("—")[0].trim() || "Bandcamp Archive";

    const detailRoot =
      document.getElementById("detail") ||
      document.querySelector("main.detail") ||
      document.querySelector("main") ||
      document.body;

    let coverSrc = "";
    if (detailRoot) {
      const candidates = [
        detailRoot.querySelector(".booth-cover-btn img"),
        detailRoot.querySelector(".hero-art img"),
        detailRoot.querySelector("img.hero-art"),
        detailRoot.querySelector(".cover-frame img"),
        detailRoot.querySelector(".detail-cover img"),
        detailRoot.querySelector("article img"),
        detailRoot.querySelector("img[src*='bcbits.com']")
      ].filter(Boolean);
      for (const img of candidates) {
        if (img.src && !img.closest(".strip-grid") && !img.closest(".history-strip")) {
          coverSrc = img.src;
          break;
        }
      }
    }

    let title = "";
    let artist = "";
    let meta = "";

    const boothArtist = detailRoot && detailRoot.querySelector(".booth-artist");
    const boothAlbum = detailRoot && detailRoot.querySelector(".booth-album");
    const heroTitle = detailRoot && detailRoot.querySelector(".hero-title, .detail-title, h1");
    const heroSub = detailRoot && detailRoot.querySelector(".hero-artist, .artist-credit, .hero-sub, .detail-artist, h2");

    if (boothArtist && boothAlbum) {
      artist = cleanText(boothArtist);
      title = cleanText(boothAlbum);
    } else if (heroTitle) {
      title = cleanText(heroTitle);
      if (heroSub && !heroSub.closest(".shelf-section")) {
        artist = cleanText(heroSub);
      }
    }

    if (!artist) artist = collection;
    if (!title) title = collection;

    const metaEl =
      detailRoot &&
      (detailRoot.querySelector(".meta-line") ||
        detailRoot.querySelector(".hero-meta-line") ||
        detailRoot.querySelector(".hero-meta") ||
        detailRoot.querySelector(".booth-loc"));
    if (metaEl) meta = cleanText(metaEl);

    let key = "";
    const iframe =
      document.getElementById("bcPersistentIframe") ||
      document.querySelector('iframe[src*="bandcamp.com/EmbeddedPlayer"]');
    if (iframe) {
      const parsed = parseBandcampKey(iframe.dataset.castSuspendedSrc || iframe.getAttribute("src") || "");
      if (parsed) key = parsed.key;
    }

    return {
      key,
      collection,
      artist,
      title,
      meta,
      cover: upgradeArtUrl(coverSrc),
      thumb: coverSrc
    };
  }

  /* =========================================================================
   * BUILT-IN VOLUME-CONTROLLED AUDIO DECK (Same-Origin Stream Proxy)
   * ========================================================================= */
  const castState = {
    deckEnabled: false,       // True when built-in Volume Deck is active in the player bar
    preferBandcamp: false,    // User explicitly toggled back to Bandcamp iframe
    available: true,          // False if release has no streams or server proxy unavailable
    volume: loadSavedVolume(),
    muted: loadSavedMuted(),
    activeKey: "",
    tracks: [],
    trackIndex: 0,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    error: ""
  };

  let loadSeq = 0;
  let isSeeking = false;
  let iosAudioCtx = null;
  let iosGainNode = null;

  const audioEl = new Audio();
  audioEl.preload = "metadata";
  audioEl.volume = castState.muted ? 0 : castState.volume;
  audioEl.muted = castState.muted;

  function ensureIosGainGraph() {
    if (!isIOS) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!iosAudioCtx) {
        iosAudioCtx = new AC();
        const src = iosAudioCtx.createMediaElementSource(audioEl);
        iosGainNode = iosAudioCtx.createGain();
        src.connect(iosGainNode);
        iosGainNode.connect(iosAudioCtx.destination);
      }
      if (iosAudioCtx.state === "suspended") {
        iosAudioCtx.resume().catch(() => {});
      }
      if (iosGainNode) {
        iosGainNode.gain.setTargetAtTime(castState.muted ? 0 : castState.volume, iosAudioCtx.currentTime, 0.015);
      }
    } catch (_) {}
  }

  audioEl.addEventListener("playing", () => {
    castState.isPlaying = true;
    castState.isLoading = false;
    castState.error = "";
    if (typeof window.__BC_MARK_PLAYING__ === "function") {
      window.__BC_MARK_PLAYING__();
    }
    renderCastControls();
  });

  audioEl.addEventListener("waiting", () => {
    if (castState.deckEnabled && !audioEl.paused) {
      castState.isLoading = true;
      renderCastControls();
    }
  });

  audioEl.addEventListener("canplay", () => {
    if (castState.deckEnabled) {
      castState.isLoading = false;
      renderCastControls();
    }
  });

  audioEl.addEventListener("pause", () => {
    castState.isPlaying = false;
    renderCastControls();
  });

  audioEl.addEventListener("timeupdate", () => {
    if (!castState.deckEnabled) return;
    castState.currentTime = audioEl.currentTime || 0;
    castState.duration = Number.isFinite(audioEl.duration) ? audioEl.duration : (getCurrentTrack()?.duration || 0);
    updateTimeDisplays();
  });

  audioEl.addEventListener("ended", () => {
    if (!castState.deckEnabled) return;
    if (castState.trackIndex + 1 < castState.tracks.length) {
      playTrackAt(castState.trackIndex + 1, true);
    } else {
      castState.isPlaying = false;
      renderCastControls();
    }
  });

  audioEl.addEventListener("error", () => {
    if (!castState.deckEnabled) return;
    castState.isLoading = false;
    castState.isPlaying = false;
    castState.error = "Stream hiccup — click Play to retry or use Bandcamp Embed.";
    renderCastControls();
  });

  function getCurrentTrack() {
    return castState.tracks[castState.trackIndex] || null;
  }

  function updateMediaSession(info) {
    if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    try {
      const trk = castState.deckEnabled ? getCurrentTrack() : null;
      const artwork = [];
      if (info.thumb) artwork.push({ src: info.thumb, sizes: "350x350", type: "image/jpeg" });
      if (info.cover) artwork.push({ src: info.cover, sizes: "1200x1200", type: "image/jpeg" });
      navigator.mediaSession.metadata = new MediaMetadata({
        title: (trk && trk.title) || info.title || info.collection,
        artist: info.artist || info.collection,
        album: info.title || info.collection,
        artwork
      });
      if (castState.deckEnabled) {
        navigator.mediaSession.setActionHandler("play", () => toggleCastPlayPause());
        navigator.mediaSession.setActionHandler("pause", () => toggleCastPlayPause());
        navigator.mediaSession.setActionHandler("previoustrack", () => stepTrack(-1));
        navigator.mediaSession.setActionHandler("nexttrack", () => stepTrack(1));
      }
    } catch (_) {}
  }

  async function fetchTracksForRelease(parsedKey) {
    const query = "?type=" + encodeURIComponent(parsedKey.type) + "&id=" + encodeURIComponent(parsedKey.id);
    const relUrl = new URL("./api/bc-cast-media" + query, window.location.href).href;
    let res = await fetch(relUrl, { cache: "no-store" });
    if (res.status === 404 && relUrl !== window.location.origin + "/api/bc-cast-media" + query) {
      res = await fetch("/api/bc-cast-media" + query, { cache: "no-store" });
    }
    if (!res.ok) {
      throw new Error("HTTP " + res.status);
    }
    const data = await res.json();
    if (!data || !data.ok || !Array.isArray(data.tracks) || !data.tracks.length) {
      throw new Error("No streamable tracks");
    }
    return data;
  }

  function applyAudioGain() {
    const v = Math.max(0, Math.min(1, Number(castState.volume) || 0));
    castState.volume = v;
    persistVolume(v, castState.muted);

    if (isIOS && iosGainNode && iosAudioCtx) {
      audioEl.muted = castState.muted;
      audioEl.volume = 1;
      try {
        iosGainNode.gain.setTargetAtTime(castState.muted ? 0 : v, iosAudioCtx.currentTime, 0.015);
      } catch (_) {}
    } else {
      audioEl.muted = castState.muted;
      audioEl.volume = castState.muted ? 0 : v;
    }
    renderVolumeDisplays();
  }

  function setCastVolume(nextLevel, opts) {
    const options = opts || {};
    const clamped = Math.max(0, Math.min(1, Number(nextLevel)));
    castState.volume = clamped;
    if (clamped > 0 && castState.muted && !options.keepMuted) {
      castState.muted = false;
    }
    applyAudioGain();

    if (castState.preferBandcamp && options.fromUser && !isIndexPage) {
      enableVolumeDeck(true);
    }
    if (options.showOsd) {
      showTvVolumeOsd();
    }
  }

  function toggleCastMute(opts) {
    const options = opts || {};
    castState.muted = !castState.muted;
    applyAudioGain();
    if (castState.preferBandcamp && options.fromUser && !isIndexPage) {
      enableVolumeDeck(true);
    }
    if (options.showOsd) showTvVolumeOsd();
  }

  function playTrackAt(idx, shouldPlay) {
    if (!castState.tracks.length) return;
    const clamped = Math.max(0, Math.min(castState.tracks.length - 1, idx));
    castState.trackIndex = clamped;
    const trk = castState.tracks[clamped];
    if (!trk || !trk.streamUrl) return;

    castState.currentTime = 0;
    castState.duration = trk.duration || 0;
    castState.error = "";

    const resolvedUrl = new URL(trk.streamUrl, window.location.href).href;
    if (audioEl.src !== resolvedUrl) {
      audioEl.src = resolvedUrl;
    }
    applyAudioGain();

    if (shouldPlay) {
      castState.isLoading = true;
      ensureIosGainGraph();
      const p = audioEl.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          castState.isLoading = false;
          castState.isPlaying = false;
          castState.error = "Click Play to start audio.";
          renderCastControls();
        });
      }
    } else {
      castState.isLoading = false;
      castState.isPlaying = false;
    }
    updateMediaSession(readNowPlaying());
    renderCastControls();
  }

  async function prepareReleaseInDeck(parsed, autoPlay) {
    if (isIndexPage || !parsed) return;
    const mySeq = ++loadSeq;
    const wasPlaying = castState.isPlaying;
    const shouldAutoPlay = Boolean(autoPlay || wasPlaying);

    castState.activeKey = parsed.key;
    castState.isLoading = true;
    castState.error = "";
    renderCastControls();

    try {
      const data = await fetchTracksForRelease(parsed);
      if (mySeq !== loadSeq) return;
      if (castState.preferBandcamp) return;

      castState.available = true;
      castState.deckEnabled = true;
      castState.tracks = data.tracks;
      castState.trackIndex = 0;
      window.__BC_CAST_AUDIO_ACTIVE__ = true;
      if (typeof window.__BC_SUSPEND_EMBED__ === "function") {
        window.__BC_SUSPEND_EMBED__();
      }
      renderTrackLists();
      playTrackAt(0, shouldAutoPlay);
    } catch (_) {
      if (mySeq !== loadSeq) return;
      // Release not streamable or server endpoint offline -> stay on Bandcamp embed cleanly
      castState.available = false;
      castState.deckEnabled = false;
      castState.isLoading = false;
      castState.isPlaying = false;
      castState.tracks = [];
      window.__BC_CAST_AUDIO_ACTIVE__ = false;
      if (typeof window.__BC_RESUME_EMBED__ === "function") {
        window.__BC_RESUME_EMBED__();
      }
      renderCastControls();
    }
  }

  function enableVolumeDeck(autoPlay) {
    if (isIndexPage) return;
    castState.preferBandcamp = false;
    const info = readNowPlaying();
    const parsed = parseBandcampKey(info.key || info.embedSrc || "");
    if (!parsed) return;
    if (castState.tracks.length && castState.activeKey === parsed.key) {
      castState.deckEnabled = true;
      castState.available = true;
      window.__BC_CAST_AUDIO_ACTIVE__ = true;
      if (typeof window.__BC_SUSPEND_EMBED__ === "function") {
        window.__BC_SUSPEND_EMBED__();
      }
      playTrackAt(castState.trackIndex, Boolean(autoPlay));
      return;
    }
    prepareReleaseInDeck(parsed, Boolean(autoPlay));
  }

  function switchToBandcampEmbed(opts) {
    const options = opts || {};
    ++loadSeq;
    try {
      audioEl.pause();
    } catch (_) {}

    castState.preferBandcamp = !options.resetPreference;
    castState.deckEnabled = false;
    castState.isPlaying = false;
    castState.isLoading = false;
    castState.error = "";
    window.__BC_CAST_AUDIO_ACTIVE__ = false;

    if (!options.skipResumeEmbed && typeof window.__BC_RESUME_EMBED__ === "function") {
      window.__BC_RESUME_EMBED__();
    }
    renderCastControls();
  }

  function stopCompletely() {
    ++loadSeq;
    try {
      audioEl.pause();
      audioEl.removeAttribute("src");
      audioEl.load();
    } catch (_) {}
    castState.deckEnabled = false;
    castState.isPlaying = false;
    castState.isLoading = false;
    castState.activeKey = "";
    castState.tracks = [];
    castState.trackIndex = 0;
    castState.currentTime = 0;
    castState.duration = 0;
    castState.error = "";
    window.__BC_CAST_AUDIO_ACTIVE__ = false;
    renderTrackLists();
    renderCastControls();
  }

  function toggleCastPlayPause() {
    if (!castState.deckEnabled) {
      enableVolumeDeck(true);
      return;
    }
    if (!castState.tracks.length) {
      const info = readNowPlaying();
      const parsed = parseBandcampKey(info.key || info.embedSrc || "");
      if (parsed) prepareReleaseInDeck(parsed, true);
      return;
    }
    if (audioEl.paused) {
      ensureIosGainGraph();
      applyAudioGain();
      if (!audioEl.src) {
        playTrackAt(castState.trackIndex, true);
      } else {
        audioEl.play().catch(() => {
          castState.error = "Click Play again to start audio.";
          renderCastControls();
        });
      }
    } else {
      audioEl.pause();
    }
  }

  function stepTrack(delta) {
    if (!castState.deckEnabled || !castState.tracks.length) {
      enableVolumeDeck(true);
      return;
    }
    const next = (castState.trackIndex + delta + castState.tracks.length) % castState.tracks.length;
    playTrackAt(next, true);
  }

  /* =========================================================================
   * STYLES (Built-In Player Bar Volume + Inline Deck + Cast Modal + TV Stage)
   * ========================================================================= */
  function injectStyles() {
    if (document.getElementById("bc-cast-styles")) return;
    const style = document.createElement("style");
    style.id = "bc-cast-styles";
    style.textContent = `
      .bc-cast-trigger {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
      }
      .bc-cast-trigger svg { flex-shrink: 0; }

      /* BUILT-IN VOLUME ROW INSIDE THE PLAYER BAR ITSELF (ALL 19 PLAYERS) */
      .bc-dock-vol-row {
        display: flex;
        align-items: center;
        gap: 7px;
        margin-top: 3px;
        padding-top: 4px;
        border-top: 1px solid var(--bc-np-border, rgba(255, 255, 255, 0.12));
        min-width: 0;
      }
      .bc-dock-vol-row.is-embed-only {
        opacity: 0.72;
      }
      .bc-dock-vol-btn {
        width: 24px;
        height: 24px;
        border-radius: 2px;
        border: 1px solid var(--bc-np-border-strong, rgba(255, 255, 255, 0.22));
        background: var(--bc-np-btn-bg, rgba(255, 255, 255, 0.06));
        color: var(--bc-np-ink, #f2ede2);
        cursor: pointer;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        padding: 0;
        transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
      }
      .bc-dock-vol-btn:hover {
        background: var(--bc-np-btn-hover, rgba(255, 255, 255, 0.14));
        border-color: var(--bc-np-accent, #e0b254);
      }
      .bc-dock-vol-btn.muted {
        color: #e05252;
        border-color: rgba(224, 82, 82, 0.55);
      }
      .bc-dock-vol-slider {
        -webkit-appearance: none;
        appearance: none;
        flex: 1;
        min-width: 68px;
        height: 5px;
        border-radius: 3px;
        background: linear-gradient(
          to right,
          var(--bc-np-accent, #e0b254) 0%,
          var(--bc-np-accent, #e0b254) var(--vol-pct, 85%),
          var(--bc-np-border-strong, rgba(255, 255, 255, 0.22)) var(--vol-pct, 85%),
          var(--bc-np-border-strong, rgba(255, 255, 255, 0.22)) 100%
        );
        outline: none;
        cursor: pointer;
      }
      .bc-dock-vol-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--bc-np-ink, #ffffff);
        border: 2px solid var(--bc-np-accent, #e0b254);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
        cursor: pointer;
      }
      .bc-dock-vol-slider::-moz-range-thumb {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--bc-np-ink, #ffffff);
        border: 2px solid var(--bc-np-accent, #e0b254);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
        cursor: pointer;
      }
      .bc-dock-vol-pct {
        font-family: var(--bc-np-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 10.5px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--bc-np-ink-mid, #c7c0b0);
        min-width: 34px;
        text-align: right;
        flex-shrink: 0;
      }
      .bc-dock-vol-enable {
        padding: 2px 7px;
        border-radius: 2px;
        border: 1px solid var(--bc-np-accent, #e0b254);
        background: transparent;
        color: var(--bc-np-accent, #e0b254);
        font-family: var(--bc-np-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 10px;
        font-weight: 600;
        cursor: pointer;
        flex-shrink: 0;
      }

      /* Hide compact volume row when phone bar is minimized */
      html.is-mobile-phone .bc-np-bar.mobile-minimized .bc-dock-vol-row,
      .bc-dock.minimized .bc-dock-vol-row {
        display: none;
      }

      /* INLINE VOLUME AUDIO DECK INSIDE THE PLAYER BOX */
      .bc-dock-cast-deck {
        display: none;
        flex-direction: column;
        justify-content: center;
        gap: 9px;
        height: var(--bc-np-player-h, var(--dock-h, 120px));
        min-height: 120px;
        padding: 12px 16px;
        background: var(--bc-np-slot-bg, #0a0908);
        color: var(--bc-np-ink, #f2ede2);
        box-sizing: border-box;
        overflow: hidden;
      }
      .bc-dock-cast-deck.active {
        display: flex;
      }
      .bc-dock-deck-top {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .bc-dock-deck-transport {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .bc-dock-deck-btn {
        width: 32px;
        height: 32px;
        border-radius: 2px;
        border: 1px solid var(--bc-np-border-strong, rgba(255, 255, 255, 0.24));
        background: var(--bc-np-btn-bg, rgba(255, 255, 255, 0.07));
        color: var(--bc-np-ink, #f2ede2);
        cursor: pointer;
        display: grid;
        place-items: center;
        padding: 0;
        flex-shrink: 0;
        transition: background-color 0.12s ease, border-color 0.12s ease;
      }
      .bc-dock-deck-btn:hover {
        background: var(--bc-np-btn-hover, rgba(255, 255, 255, 0.15));
        border-color: var(--bc-np-accent, #e0b254);
      }
      .bc-dock-deck-btn.primary {
        width: 36px;
        height: 36px;
        background: var(--bc-np-accent, #e0b254);
        border-color: var(--bc-np-accent, #e0b254);
        color: var(--bc-np-accent-ink, #090c0e);
      }
      .bc-dock-deck-track-meta {
        min-width: 0;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .bc-dock-deck-track-title {
        font-size: 13.5px;
        font-weight: 600;
        color: var(--bc-np-ink, #f2ede2);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bc-dock-deck-sub {
        font-family: var(--bc-np-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 10.5px;
        color: var(--bc-np-ink-muted, #8d9699);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bc-dock-deck-sub.err { color: #e05252; }
      .bc-dock-deck-back {
        padding: 5px 10px;
        border-radius: 2px;
        border: 1px solid var(--bc-np-border-strong, rgba(255, 255, 255, 0.24));
        background: var(--bc-np-btn-bg, rgba(255, 255, 255, 0.06));
        color: var(--bc-np-ink-mid, #c7c0b0);
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .bc-dock-deck-back:hover {
        background: var(--bc-np-btn-hover, rgba(255, 255, 255, 0.14));
        border-color: var(--bc-np-accent, #e0b254);
        color: var(--bc-np-ink, #ffffff);
      }
      .bc-dock-seek-row {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .bc-dock-seek-time {
        font-family: var(--bc-np-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        color: var(--bc-np-ink-mid, #c7c0b0);
        min-width: 36px;
        flex-shrink: 0;
      }
      .bc-dock-seek-time.end { text-align: right; }
      .bc-dock-seek-slider {
        -webkit-appearance: none;
        appearance: none;
        flex: 1;
        height: 5px;
        border-radius: 3px;
        background: linear-gradient(
          to right,
          var(--bc-np-accent, #e0b254) 0%,
          var(--bc-np-accent, #e0b254) var(--seek-pct, 0%),
          var(--bc-np-border-strong, rgba(255, 255, 255, 0.20)) var(--seek-pct, 0%),
          var(--bc-np-border-strong, rgba(255, 255, 255, 0.20)) 100%
        );
        outline: none;
        cursor: pointer;
      }
      .bc-dock-seek-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: var(--bc-np-accent, #e0b254);
        cursor: pointer;
      }
      .bc-dock-seek-slider::-moz-range-thumb {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        border: 0;
        background: var(--bc-np-accent, #e0b254);
        cursor: pointer;
      }
      .bc-dock-tracklist {
        display: none;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        border-top: 1px solid var(--bc-np-border, rgba(255, 255, 255, 0.12));
        padding-top: 6px;
        margin-top: 2px;
      }
      .bc-np-bar.expanded .bc-dock-cast-deck.active .bc-dock-tracklist,
      .bc-dock-cast-deck.active.is-tall .bc-dock-tracklist {
        display: block;
      }
      .bc-dock-trk-item {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 5px 8px;
        border: 0;
        border-radius: 2px;
        background: transparent;
        color: var(--bc-np-ink-mid, #c7c0b0);
        font-size: 12px;
        text-align: left;
        cursor: pointer;
      }
      .bc-dock-trk-item:hover {
        background: var(--bc-np-btn-bg, rgba(255, 255, 255, 0.06));
        color: var(--bc-np-ink, #ffffff);
      }
      .bc-dock-trk-item.current {
        background: var(--bc-np-btn-hover, rgba(255, 255, 255, 0.12));
        color: var(--bc-np-accent, #e0b254);
        font-weight: 600;
      }
      .bc-dock-trk-item .t-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .bc-dock-trk-item .t-dur {
        font-family: var(--bc-np-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 11px;
        opacity: 0.72;
        flex-shrink: 0;
      }

      /* CAST MODAL */
      .bc-cast-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9980;
        background: rgba(6, 7, 10, 0.78);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 20px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .bc-cast-backdrop.open { display: flex; }

      .bc-cast-dialog {
        width: 100%;
        max-width: 540px;
        max-height: calc(100vh - 36px);
        overflow-y: auto;
        background: #14151a;
        color: #f0f1f4;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 6px;
        box-shadow: 0 28px 72px rgba(0, 0, 0, 0.72);
      }

      .bc-cast-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 15px 20px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.10);
        background: rgba(255, 255, 255, 0.02);
      }
      .bc-cast-head-title {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 16px;
        font-weight: 600;
        letter-spacing: 0.01em;
      }
      .bc-cast-head-title svg { color: #f5b942; }

      .bc-cast-x {
        width: 32px;
        height: 32px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 4px;
        background: transparent;
        color: #b4b8c2;
        font-size: 16px;
        cursor: pointer;
        display: grid;
        place-items: center;
      }
      .bc-cast-x:hover { color: #fff; border-color: rgba(255, 255, 255, 0.36); }

      .bc-cast-body {
        padding: 16px 20px 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        font-size: 13.5px;
        line-height: 1.5;
        color: #c6cbd4;
      }

      .bc-cast-vol-panel {
        background: #0d0e13;
        border: 1px solid rgba(245, 185, 66, 0.28);
        border-radius: 5px;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .bc-cast-vol-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .bc-cast-vol-meta {
        min-width: 0;
        flex: 1;
      }
      .bc-cast-vol-kicker {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 10.5px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #f5b942;
      }
      .bc-cast-vol-track {
        font-size: 13px;
        font-weight: 600;
        color: #ffffff;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bc-cast-transport {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .bc-cast-track-select {
        width: 100%;
        padding: 6px 10px;
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: #181a22;
        color: #f0f1f4;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 12px;
        display: none;
      }
      .bc-cast-track-select.visible { display: block; }

      .bc-cast-icon-btn {
        width: 32px;
        height: 32px;
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.06);
        color: #f0f1f4;
        cursor: pointer;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        padding: 0;
        transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
      }
      .bc-cast-icon-btn:hover {
        background: rgba(255, 255, 255, 0.14);
        border-color: rgba(255, 255, 255, 0.36);
      }
      .bc-cast-icon-btn.primary {
        background: #f5b942;
        border-color: #f5b942;
        color: #14110a;
      }
      .bc-cast-icon-btn.primary:hover {
        background: #ffca5c;
        border-color: #ffca5c;
      }
      .bc-cast-icon-btn.muted {
        color: #ff6b6b;
        border-color: rgba(255, 107, 107, 0.45);
        background: rgba(255, 107, 107, 0.12);
      }
      .bc-cast-step-btn {
        width: 26px;
        height: 28px;
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.05);
        color: #e4e7ee;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 14px;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        padding: 0;
      }
      .bc-cast-step-btn:hover {
        background: rgba(255, 255, 255, 0.14);
        border-color: rgba(245, 185, 66, 0.55);
      }

      .bc-cast-vol-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .bc-cast-vol-slider {
        -webkit-appearance: none;
        appearance: none;
        flex: 1;
        min-width: 96px;
        height: 6px;
        border-radius: 3px;
        background: linear-gradient(
          to right,
          #f5b942 0%,
          #f5b942 var(--vol-pct, 85%),
          rgba(255, 255, 255, 0.16) var(--vol-pct, 85%),
          rgba(255, 255, 255, 0.16) 100%
        );
        outline: none;
        cursor: pointer;
      }
      .bc-cast-vol-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #ffffff;
        border: 2px solid #f5b942;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55);
        cursor: pointer;
      }
      .bc-cast-vol-slider::-moz-range-thumb {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #ffffff;
        border: 2px solid #f5b942;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55);
        cursor: pointer;
      }
      .bc-cast-vol-pct {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: #f4f5f7;
        min-width: 38px;
        text-align: right;
      }
      .bc-cast-vol-hint {
        font-size: 11.5px;
        color: #9aa1ae;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .bc-cast-vol-hint.err { color: #ff8c8c; }

      .bc-cast-browser-note {
        padding: 9px 12px;
        border-radius: 4px;
        background: rgba(245, 185, 66, 0.10);
        border: 1px solid rgba(245, 185, 66, 0.28);
        color: #f3d796;
        font-size: 12px;
      }
      .bc-cast-browser-note.ok {
        background: rgba(94, 211, 148, 0.10);
        border-color: rgba(94, 211, 148, 0.28);
        color: #b5ecd0;
      }

      .bc-cast-steps {
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 0;
        padding: 0;
      }
      .bc-cast-steps li {
        display: grid;
        grid-template-columns: 22px 1fr;
        gap: 9px;
        align-items: start;
        font-size: 12.5px;
      }
      .bc-cast-step-num {
        width: 22px;
        height: 22px;
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #fff;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        font-weight: 600;
        display: grid;
        place-items: center;
        margin-top: 1px;
      }
      .bc-cast-steps strong { color: #fff; font-weight: 600; }
      .bc-cast-kbd {
        display: inline-block;
        padding: 1px 6px;
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.10);
        border: 1px solid rgba(255, 255, 255, 0.16);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        color: #fff;
      }

      .bc-cast-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding-top: 2px;
      }
      .bc-cast-btn {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 13px;
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.20);
        background: #20232b;
        color: #f0f1f4;
        font-size: 12.5px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        transition: background-color 0.14s ease, border-color 0.14s ease;
      }
      .bc-cast-btn:hover { background: #2a2e38; border-color: rgba(255, 255, 255, 0.42); }
      .bc-cast-btn.primary {
        background: #f5b942;
        border-color: #f5b942;
        color: #14110a;
        font-weight: 600;
      }
      .bc-cast-btn.primary:hover { background: #ffca5c; border-color: #ffca5c; }

      /* Living-Room TV / Cast Stage Overlay */
      .bc-tv-stage {
        position: fixed;
        inset: 0;
        z-index: 9990;
        background: #08090c;
        color: #f4f5f7;
        display: none;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        padding: clamp(24px, 5vw, 72px);
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .bc-tv-stage.open { display: flex; }

      .bc-tv-bg {
        position: absolute;
        inset: -10%;
        background-size: cover;
        background-position: center;
        filter: blur(72px) saturate(0.85) brightness(0.36);
        transform: scale(1.12);
        transition: background-image 0.9s ease;
        pointer-events: none;
      }
      .bc-tv-vignette {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 38% 50%, rgba(8, 9, 12, 0.22) 0%, rgba(8, 9, 12, 0.86) 82%);
        pointer-events: none;
      }

      .bc-tv-content {
        position: relative;
        z-index: 2;
        width: 100%;
        max-width: 1260px;
        display: grid;
        grid-template-columns: minmax(260px, 44vh) minmax(0, 1fr);
        gap: clamp(28px, 4.5vw, 68px);
        align-items: center;
      }

      .bc-tv-art-wrap {
        width: 100%;
        aspect-ratio: 1 / 1;
        border-radius: 4px;
        overflow: hidden;
        background: #101218;
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 36px 90px rgba(0, 0, 0, 0.78);
      }
      .bc-tv-art-wrap img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .bc-tv-info {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .bc-tv-kicker {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: clamp(11px, 1.1vw, 14px);
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: #f5b942;
      }
      .bc-tv-artist {
        font-size: clamp(2rem, 4.2vw, 4.1rem);
        font-weight: 700;
        line-height: 1.04;
        letter-spacing: -0.015em;
        color: #ffffff;
        text-wrap: balance;
      }
      .bc-tv-album {
        font-size: clamp(1.25rem, 2.2vw, 2.1rem);
        font-weight: 400;
        line-height: 1.28;
        color: rgba(244, 245, 247, 0.82);
        text-wrap: balance;
      }
      .bc-tv-trackline {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: clamp(12px, 1.2vw, 15px);
        color: #f5b942;
        min-height: 20px;
      }
      .bc-tv-meta {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: clamp(12px, 1.1vw, 14px);
        color: rgba(244, 245, 247, 0.56);
        margin-top: 2px;
      }

      .bc-tv-osd {
        position: fixed;
        top: 28px;
        right: 32px;
        z-index: 12;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 16px;
        border-radius: 6px;
        background: rgba(14, 15, 20, 0.9);
        border: 1px solid rgba(245, 185, 66, 0.45);
        color: #ffffff;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 13px;
        font-weight: 600;
        opacity: 0;
        transform: translateY(-6px);
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s ease;
      }
      .bc-tv-osd.show {
        opacity: 1;
        transform: translateY(0);
      }

      .bc-tv-bar {
        position: fixed;
        left: 50%;
        bottom: 24px;
        transform: translateX(-50%);
        z-index: 10;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
        max-width: calc(100vw - 24px);
        padding: 9px 14px;
        border-radius: 6px;
        background: rgba(14, 15, 20, 0.90);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border: 1px solid rgba(255, 255, 255, 0.16);
        transition: opacity 0.35s ease, transform 0.35s ease;
      }
      .bc-tv-stage.idle .bc-tv-bar {
        opacity: 0;
        transform: translate(-50%, 10px);
        pointer-events: none;
      }
      .bc-tv-sep {
        width: 1px;
        height: 22px;
        background: rgba(255, 255, 255, 0.16);
        margin: 0 2px;
      }
      .bc-tv-vol-group {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .bc-tv-vol-group .bc-cast-vol-slider {
        width: 124px;
        flex: 0 0 auto;
      }

      @media (max-width: 820px) {
        .bc-tv-content {
          grid-template-columns: 1fr;
          text-align: center;
          max-width: 460px;
        }
        .bc-tv-art-wrap { max-width: 260px; margin: 0 auto; }
        .bc-tv-sep { display: none; }
      }
    `;
    document.head.appendChild(style);
  }

  let modalEl = null;
  let tvEl = null;
  let dockVolRowEl = null;
  let dockCastDeckEl = null;
  let tvIdleTimer = null;
  let tvOsdTimer = null;

  /* =========================================================================
   * MOUNT BUILT-IN VOLUME & INLINE DECK DIRECTLY INSIDE THE PLAYER BAR
   * ========================================================================= */
  function mountBuiltInDockVolume() {
    if (isIndexPage) return false;
    injectStyles();

    const infoCol =
      document.querySelector("#bcNowPlayingBar .bc-np-info") ||
      document.querySelector("#bcDock .dock-info");
    const playerCol =
      document.getElementById("bcNpPlayerCol") ||
      document.getElementById("dockPlayerWrap");

    if (!infoCol || !playerCol) return false;

    if (!document.getElementById("bcDockVolRow")) {
      dockVolRowEl = document.createElement("div");
      dockVolRowEl.id = "bcDockVolRow";
      dockVolRowEl.className = "bc-dock-vol-row";
      dockVolRowEl.setAttribute("role", "group");
      dockVolRowEl.setAttribute("aria-label", "Player Volume Control");
      dockVolRowEl.innerHTML =
        '<button type="button" class="bc-dock-vol-btn" id="bcDockMuteBtn" title="Mute / Unmute" aria-label="Mute or unmute">' +
          speakerSvg(castState.volume, castState.muted) +
        '</button>' +
        '<input type="range" class="bc-dock-vol-slider" id="bcDockVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" title="Volume (works locally and while casting)" aria-label="Volume">' +
        '<span class="bc-dock-vol-pct" id="bcDockVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
        '<button type="button" class="bc-dock-vol-enable" id="bcDockEnableVolBtn" style="display:none;" title="Switch to built-in volume-controlled player">Enable</button>';
      infoCol.appendChild(dockVolRowEl);

      dockVolRowEl.querySelector("#bcDockMuteBtn").addEventListener("click", () => {
        toggleCastMute({ fromUser: true });
      });
      dockVolRowEl.querySelector("#bcDockVolSlider").addEventListener("input", e => {
        setCastVolume(Number(e.target.value) / 100, { fromUser: true });
      });
      dockVolRowEl.querySelector("#bcDockEnableVolBtn").addEventListener("click", () => {
        enableVolumeDeck(true);
      });
    } else {
      dockVolRowEl = document.getElementById("bcDockVolRow");
    }

    if (!document.getElementById("bcDockCastDeck")) {
      dockCastDeckEl = document.createElement("div");
      dockCastDeckEl.id = "bcDockCastDeck";
      dockCastDeckEl.className = "bc-dock-cast-deck";
      dockCastDeckEl.innerHTML =
        '<div class="bc-dock-deck-top">' +
          '<div class="bc-dock-deck-transport">' +
            '<button type="button" class="bc-dock-deck-btn" id="bcDockPrevBtn" title="Previous track" aria-label="Previous track">' + PREV_SVG + '</button>' +
            '<button type="button" class="bc-dock-deck-btn primary" id="bcDockPlayBtn" title="Play / Pause" aria-label="Play or pause">' + PLAY_SVG + '</button>' +
            '<button type="button" class="bc-dock-deck-btn" id="bcDockNextBtn" title="Next track" aria-label="Next track">' + NEXT_SVG + '</button>' +
          '</div>' +
          '<div class="bc-dock-deck-track-meta">' +
            '<div class="bc-dock-deck-track-title" id="bcDockDeckTrack">Ready</div>' +
            '<div class="bc-dock-deck-sub" id="bcDockDeckSub">Press Play · Volume Slider Active</div>' +
          '</div>' +
          '<button type="button" class="bc-dock-deck-back" id="bcDockReturnBtn" title="Switch to original Bandcamp embed">Bandcamp Embed</button>' +
        '</div>' +
        '<div class="bc-dock-seek-row">' +
          '<span class="bc-dock-seek-time" id="bcDockCurTime">0:00</span>' +
          '<input type="range" class="bc-dock-seek-slider" id="bcDockSeekSlider" min="0" max="1000" step="1" value="0" aria-label="Seek track">' +
          '<span class="bc-dock-seek-time end" id="bcDockDurTime">0:00</span>' +
        '</div>' +
        '<div class="bc-dock-tracklist" id="bcDockTracklist"></div>';
      playerCol.appendChild(dockCastDeckEl);

      dockCastDeckEl.querySelector("#bcDockPlayBtn").addEventListener("click", toggleCastPlayPause);
      dockCastDeckEl.querySelector("#bcDockPrevBtn").addEventListener("click", () => stepTrack(-1));
      dockCastDeckEl.querySelector("#bcDockNextBtn").addEventListener("click", () => stepTrack(1));
      dockCastDeckEl.querySelector("#bcDockReturnBtn").addEventListener("click", () => switchToBandcampEmbed());

      const seekEl = dockCastDeckEl.querySelector("#bcDockSeekSlider");
      seekEl.addEventListener("pointerdown", () => { isSeeking = true; });
      seekEl.addEventListener("pointerup", () => { isSeeking = false; });
      seekEl.addEventListener("change", () => {
        isSeeking = false;
        const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : (castState.duration || 0);
        if (dur > 0) {
          audioEl.currentTime = (Number(seekEl.value) / 1000) * dur;
        }
      });
      seekEl.addEventListener("input", () => {
        const pct = Math.max(0, Math.min(100, Number(seekEl.value) / 10));
        seekEl.style.setProperty("--seek-pct", pct + "%");
        const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : (castState.duration || 0);
        if (dur > 0) {
          const curEl = dockCastDeckEl.querySelector("#bcDockCurTime");
          if (curEl) curEl.textContent = fmtDur((pct / 100) * dur);
        }
      });

      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(entries => {
          for (const ent of entries) {
            dockCastDeckEl.classList.toggle("is-tall", ent.contentRect.height > 175);
          }
        });
        ro.observe(dockCastDeckEl);
      }
    } else {
      dockCastDeckEl = document.getElementById("bcDockCastDeck");
    }

    renderVolumeDisplays();
    renderTrackLists();
    renderCastControls();
    return true;
  }

  function showTvVolumeOsd() {
    if (!tvEl || !tvEl.classList.contains("open")) return;
    const osd = tvEl.querySelector("#bcTvOsd");
    if (!osd) return;
    const pct = Math.round(castState.volume * 100);
    osd.innerHTML = speakerSvg(castState.volume, castState.muted) +
      "<span>" + (castState.muted ? "Muted" : ("Volume · " + pct + "%")) + "</span>";
    osd.classList.add("show");
    clearTimeout(tvOsdTimer);
    tvOsdTimer = setTimeout(() => osd.classList.remove("show"), 1600);
  }

  function renderTrackLists() {
    if (modalEl) {
      const sel = modalEl.querySelector("#bcModalTrackSelect");
      if (sel) {
        sel.innerHTML = "";
        if (!castState.tracks.length || castState.tracks.length <= 1) {
          sel.classList.remove("visible");
        } else {
          castState.tracks.forEach((t, idx) => {
            const opt = document.createElement("option");
            opt.value = String(idx);
            opt.textContent = String(t.num || idx + 1).padStart(2, "0") + ". " + t.title + (t.duration ? " (" + fmtDur(t.duration) + ")" : "");
            if (idx === castState.trackIndex) opt.selected = true;
            sel.appendChild(opt);
          });
          sel.classList.add("visible");
        }
      }
    }

    if (dockCastDeckEl) {
      const list = dockCastDeckEl.querySelector("#bcDockTracklist");
      if (list) {
        list.innerHTML = "";
        castState.tracks.forEach((t, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "bc-dock-trk-item" + (idx === castState.trackIndex ? " current" : "");
          const nameSpan = document.createElement("span");
          nameSpan.className = "t-name";
          nameSpan.textContent = String(t.num || idx + 1).padStart(2, "0") + ". " + t.title;
          const durSpan = document.createElement("span");
          durSpan.className = "t-dur";
          durSpan.textContent = t.duration ? fmtDur(t.duration) : "";
          btn.appendChild(nameSpan);
          btn.appendChild(durSpan);
          btn.addEventListener("click", () => playTrackAt(idx, true));
          list.appendChild(btn);
        });
      }
    }
  }

  function ensureUI() {
    if (modalEl) return;
    injectStyles();

    const browser = detectBrowser();
    const statusHtml = browser.isChrome
      ? '<div class="bc-cast-browser-note ok"><strong>Google Chrome detected.</strong> Use Chrome\'s built-in <strong>Cast tab</strong> to stream audio + screen to any Chromecast TV, Google TV, or Nest speaker. The built-in volume slider controls cast audio volume live.</div>'
      : browser.isEdge
        ? '<div class="bc-cast-browser-note ok"><strong>Microsoft Edge detected.</strong> Right-click anywhere → <strong>Cast media to device</strong>, and adjust volume using the built-in player slider.</div>'
        : '<div class="bc-cast-browser-note"><strong>Open in Desktop Google Chrome</strong> to cast tab audio and visuals directly to Chromecast, Google TV, or Nest speakers.</div>';

    modalEl = document.createElement("div");
    modalEl.className = "bc-cast-backdrop";
    modalEl.id = "bcCastModal";
    modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-modal", "true");
    modalEl.setAttribute("aria-label", "Cast and Volume Controls");
    modalEl.innerHTML =
      '<div class="bc-cast-dialog">' +
        '<div class="bc-cast-head">' +
          '<div class="bc-cast-head-title">' + CAST_ICON_SVG + '<span>Cast &amp; Volume Control</span></div>' +
          '<button type="button" class="bc-cast-x" id="bcCastCloseX" aria-label="Close">×</button>' +
        '</div>' +
        '<div class="bc-cast-body">' +
          (!isIndexPage
            ? '<div class="bc-cast-vol-panel" id="bcModalVolPanel">' +
                '<div class="bc-cast-vol-top">' +
                  '<div class="bc-cast-vol-meta">' +
                    '<div class="bc-cast-vol-kicker" id="bcModalVolKicker">Player Volume · Ready</div>' +
                    '<div class="bc-cast-vol-track" id="bcModalVolTrack">Select any release</div>' +
                  '</div>' +
                  '<div class="bc-cast-transport">' +
                    '<button type="button" class="bc-cast-icon-btn" id="bcModalPrevBtn" title="Previous track" aria-label="Previous track">' + PREV_SVG + '</button>' +
                    '<button type="button" class="bc-cast-icon-btn primary" id="bcModalPlayBtn" title="Play or pause" aria-label="Play or pause">' + PLAY_SVG + '</button>' +
                    '<button type="button" class="bc-cast-icon-btn" id="bcModalNextBtn" title="Next track" aria-label="Next track">' + NEXT_SVG + '</button>' +
                  '</div>' +
                '</div>' +
                '<select class="bc-cast-track-select" id="bcModalTrackSelect" aria-label="Select track"></select>' +
                '<div class="bc-cast-vol-row">' +
                  '<button type="button" class="bc-cast-icon-btn" id="bcModalMuteBtn" title="Mute / Unmute" aria-label="Mute or unmute">' + speakerSvg(castState.volume, castState.muted) + '</button>' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolDown" title="Volume down 10%" aria-label="Decrease volume">−</button>' +
                  '<input type="range" class="bc-cast-vol-slider" id="bcModalVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" aria-label="Volume">' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolUp" title="Volume up 10%" aria-label="Increase volume">+</button>' +
                  '<span class="bc-cast-vol-pct" id="bcModalVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
                '</div>' +
                '<div class="bc-cast-vol-hint" id="bcModalVolHint">' +
                  '<span>Synced with the built-in volume slider on the bottom player bar.</span>' +
                  '<span id="bcModalTime"></span>' +
                '</div>' +
              '</div>'
            : '<div class="bc-cast-vol-panel" id="bcModalVolPanel">' +
                '<div class="bc-cast-vol-top">' +
                  '<div class="bc-cast-vol-meta">' +
                    '<div class="bc-cast-vol-kicker" id="bcModalVolKicker">Default Cast Volume</div>' +
                    '<div class="bc-cast-vol-track" id="bcModalVolTrack">Saved across all 19 Bandcamp players</div>' +
                  '</div>' +
                '</div>' +
                '<div class="bc-cast-vol-row">' +
                  '<button type="button" class="bc-cast-icon-btn" id="bcModalMuteBtn" title="Mute / Unmute" aria-label="Mute or unmute">' + speakerSvg(castState.volume, castState.muted) + '</button>' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolDown" aria-label="Decrease volume">−</button>' +
                  '<input type="range" class="bc-cast-vol-slider" id="bcModalVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" aria-label="Volume">' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolUp" aria-label="Increase volume">+</button>' +
                  '<span class="bc-cast-vol-pct" id="bcModalVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
                '</div>' +
              '</div>') +
          statusHtml +
          '<ol class="bc-cast-steps">' +
            '<li><span class="bc-cast-step-num">1</span><div><strong>Right-click anywhere on this page → Cast…</strong> (or Chrome <span class="bc-cast-kbd">⋮</span> → <strong>Cast, save, and share → Cast…</strong>) and choose your TV or speaker.</div></li>' +
            '<li><span class="bc-cast-step-num">2</span><div>Hit <strong>Play</strong> on the bottom player bar and drag the built-in <strong>Volume</strong> slider anytime for live 0–100% volume and mute.</div></li>' +
            '<li><span class="bc-cast-step-num">3</span><div>Launch <strong>TV Stage</strong> for full-screen cover art with on-screen volume (<span class="bc-cast-kbd">↑</span>/<span class="bc-cast-kbd">↓</span>, <span class="bc-cast-kbd">M</span> to mute).</div></li>' +
          '</ol>' +
          '<div class="bc-cast-actions">' +
            (!isIndexPage
              ? '<button type="button" class="bc-cast-btn primary" id="bcLaunchTvFsBtn">' + CAST_ICON_SVG + '<span>TV Stage + Fullscreen</span></button>' +
                '<button type="button" class="bc-cast-btn" id="bcLaunchTvBtn">TV Stage (Window)</button>'
              : '<button type="button" class="bc-cast-btn primary" id="bcFsIndexBtn">Fullscreen Shelf</button>') +
            '<button type="button" class="bc-cast-btn" id="bcCopyCastUrlBtn">Copy Link</button>' +
            '<button type="button" class="bc-cast-btn" id="bcCastDoneBtn">Close</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modalEl);

    modalEl.addEventListener("click", e => {
      if (e.target === modalEl) closeCastModal();
    });
    modalEl.querySelector("#bcCastCloseX").addEventListener("click", closeCastModal);
    modalEl.querySelector("#bcCastDoneBtn").addEventListener("click", closeCastModal);

    modalEl.querySelector("#bcModalMuteBtn").addEventListener("click", () => toggleCastMute({ fromUser: true }));
    modalEl.querySelector("#bcModalVolDown").addEventListener("click", () => setCastVolume(castState.volume - 0.1, { fromUser: true }));
    modalEl.querySelector("#bcModalVolUp").addEventListener("click", () => setCastVolume(castState.volume + 0.1, { fromUser: true }));
    modalEl.querySelector("#bcModalVolSlider").addEventListener("input", e => {
      setCastVolume(Number(e.target.value) / 100, { fromUser: true });
    });

    modalEl.querySelector("#bcCopyCastUrlBtn").addEventListener("click", () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(window.location.href).then(() => {
          const b = modalEl.querySelector("#bcCopyCastUrlBtn");
          b.textContent = "Link Copied ✓";
          setTimeout(() => { b.textContent = "Copy Link"; }, 1600);
        }).catch(() => {});
      }
    });

    if (!isIndexPage) {
      modalEl.querySelector("#bcModalPlayBtn").addEventListener("click", toggleCastPlayPause);
      modalEl.querySelector("#bcModalPrevBtn").addEventListener("click", () => stepTrack(-1));
      modalEl.querySelector("#bcModalNextBtn").addEventListener("click", () => stepTrack(1));
      modalEl.querySelector("#bcModalTrackSelect").addEventListener("change", e => {
        playTrackAt(parseInt(e.target.value, 10) || 0, true);
      });

      modalEl.querySelector("#bcLaunchTvBtn").addEventListener("click", () => {
        closeCastModal();
        openTvStage(false);
      });
      modalEl.querySelector("#bcLaunchTvFsBtn").addEventListener("click", () => {
        closeCastModal();
        openTvStage(true);
      });

      /* Living-Room TV Stage */
      tvEl = document.createElement("section");
      tvEl.className = "bc-tv-stage";
      tvEl.id = "bcTvStage";
      tvEl.setAttribute("aria-label", "Living-room TV Cast Display");
      tvEl.innerHTML =
        '<div class="bc-tv-bg" id="bcTvBg" aria-hidden="true"></div>' +
        '<div class="bc-tv-vignette" aria-hidden="true"></div>' +
        '<div class="bc-tv-osd" id="bcTvOsd" aria-live="polite"></div>' +
        '<div class="bc-tv-content">' +
          '<div class="bc-tv-art-wrap"><img id="bcTvArt" src="" alt="" referrerpolicy="no-referrer"></div>' +
          '<div class="bc-tv-info">' +
            '<div class="bc-tv-kicker" id="bcTvKicker"></div>' +
            '<div class="bc-tv-artist" id="bcTvArtist"></div>' +
            '<div class="bc-tv-album" id="bcTvAlbum"></div>' +
            '<div class="bc-tv-trackline" id="bcTvTrackline"></div>' +
            '<div class="bc-tv-meta" id="bcTvMeta"></div>' +
          '</div>' +
        '</div>' +
        '<div class="bc-tv-bar">' +
          '<div class="bc-cast-transport">' +
            '<button type="button" class="bc-cast-icon-btn" id="bcTvPrevBtn" title="Previous track (←)" aria-label="Previous track">' + PREV_SVG + '</button>' +
            '<button type="button" class="bc-cast-icon-btn primary" id="bcTvPlayBtn" title="Play / Pause (Space)" aria-label="Play or pause">' + PLAY_SVG + '</button>' +
            '<button type="button" class="bc-cast-icon-btn" id="bcTvNextBtn" title="Next track (→)" aria-label="Next track">' + NEXT_SVG + '</button>' +
          '</div>' +
          '<span class="bc-tv-sep" aria-hidden="true"></span>' +
          '<div class="bc-tv-vol-group">' +
            '<button type="button" class="bc-cast-icon-btn" id="bcTvMuteBtn" title="Mute / Unmute (M)" aria-label="Mute or unmute">' + speakerSvg(castState.volume, castState.muted) + '</button>' +
            '<button type="button" class="bc-cast-step-btn" id="bcTvVolDown" title="Volume down (↓)" aria-label="Decrease volume">−</button>' +
            '<input type="range" class="bc-cast-vol-slider" id="bcTvVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" aria-label="Volume">' +
            '<button type="button" class="bc-cast-step-btn" id="bcTvVolUp" title="Volume up (↑)" aria-label="Increase volume">+</button>' +
            '<span class="bc-cast-vol-pct" id="bcTvVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
          '</div>' +
          '<span class="bc-tv-sep" aria-hidden="true"></span>' +
          '<button type="button" class="bc-cast-btn" id="bcTvRandBtn" title="Pull another release">Random</button>' +
          '<button type="button" class="bc-cast-btn" id="bcTvFsBtn" title="Toggle Fullscreen">Fullscreen</button>' +
          '<button type="button" class="bc-cast-btn primary" id="bcTvExitBtn" title="Return to Deck (Esc)">Back to Deck</button>' +
        '</div>';

      document.body.appendChild(tvEl);

      tvEl.addEventListener("pointermove", wakeTvControls);
      tvEl.addEventListener("pointerdown", wakeTvControls);
      tvEl.querySelector("#bcTvPlayBtn").addEventListener("click", toggleCastPlayPause);
      tvEl.querySelector("#bcTvPrevBtn").addEventListener("click", () => stepTrack(-1));
      tvEl.querySelector("#bcTvNextBtn").addEventListener("click", () => stepTrack(1));
      tvEl.querySelector("#bcTvMuteBtn").addEventListener("click", () => toggleCastMute({ fromUser: true, showOsd: true }));
      tvEl.querySelector("#bcTvVolDown").addEventListener("click", () => setCastVolume(castState.volume - 0.1, { fromUser: true, showOsd: true }));
      tvEl.querySelector("#bcTvVolUp").addEventListener("click", () => setCastVolume(castState.volume + 0.1, { fromUser: true, showOsd: true }));
      tvEl.querySelector("#bcTvVolSlider").addEventListener("input", e => {
        setCastVolume(Number(e.target.value) / 100, { fromUser: true });
      });
      tvEl.querySelector("#bcTvExitBtn").addEventListener("click", closeTvStage);
      tvEl.querySelector("#bcTvFsBtn").addEventListener("click", toggleFullscreen);
      tvEl.querySelector("#bcTvRandBtn").addEventListener("click", () => {
        const rand = document.getElementById("randomBtn") || document.getElementById("quickRandomBtn");
        if (rand) rand.click();
        setTimeout(syncNowPlaying, 160);
      });
    } else {
      modalEl.querySelector("#bcFsIndexBtn").addEventListener("click", () => {
        closeCastModal();
        toggleFullscreen();
      });
    }

    renderTrackLists();
    renderCastControls();
  }

  function updateTimeDisplays() {
    const cur = castState.currentTime || 0;
    const dur = castState.duration || 0;
    const timeText = castState.deckEnabled && dur > 0 ? (fmtDur(cur) + " / " + fmtDur(dur)) : "";

    if (modalEl) {
      const el = modalEl.querySelector("#bcModalTime");
      if (el) el.textContent = timeText;
    }

    if (dockCastDeckEl) {
      const curEl = dockCastDeckEl.querySelector("#bcDockCurTime");
      const durEl = dockCastDeckEl.querySelector("#bcDockDurTime");
      const seekEl = dockCastDeckEl.querySelector("#bcDockSeekSlider");
      if (curEl && !isSeeking) curEl.textContent = fmtDur(cur);
      if (durEl) durEl.textContent = fmtDur(dur);
      if (seekEl && !isSeeking) {
        const ratio = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
        seekEl.value = String(Math.round(ratio * 1000));
        seekEl.style.setProperty("--seek-pct", (ratio * 100).toFixed(1) + "%");
      }
    }

    if (tvEl) {
      const tl = tvEl.querySelector("#bcTvTrackline");
      const trk = getCurrentTrack();
      if (tl && trk && castState.deckEnabled) {
        const numStr = String(castState.trackIndex + 1).padStart(2, "0") + "/" + String(castState.tracks.length).padStart(2, "0");
        tl.textContent = "Track " + numStr + " · " + trk.title + (timeText ? "  [" + timeText + "]" : "");
      }
    }
  }

  function renderVolumeDisplays() {
    const pct = Math.round(castState.volume * 100);
    const displayPct = castState.muted ? 0 : pct;
    const pctStr = castState.muted ? "MUTE" : (pct + "%");
    const icon = speakerSvg(castState.volume, castState.muted);

    const pairs = [
      dockVolRowEl && {
        slider: dockVolRowEl.querySelector("#bcDockVolSlider"),
        pctEl: dockVolRowEl.querySelector("#bcDockVolPct"),
        muteBtn: dockVolRowEl.querySelector("#bcDockMuteBtn")
      },
      modalEl && {
        slider: modalEl.querySelector("#bcModalVolSlider"),
        pctEl: modalEl.querySelector("#bcModalVolPct"),
        muteBtn: modalEl.querySelector("#bcModalMuteBtn")
      },
      tvEl && {
        slider: tvEl.querySelector("#bcTvVolSlider"),
        pctEl: tvEl.querySelector("#bcTvVolPct"),
        muteBtn: tvEl.querySelector("#bcTvMuteBtn")
      }
    ].filter(Boolean);

    pairs.forEach(p => {
      if (p.slider) {
        p.slider.value = String(displayPct);
        p.slider.style.setProperty("--vol-pct", displayPct + "%");
      }
      if (p.pctEl) p.pctEl.textContent = pctStr;
      if (p.muteBtn) {
        p.muteBtn.innerHTML = icon;
        p.muteBtn.classList.toggle("muted", castState.muted || pct === 0);
      }
    });

    if (dockVolRowEl) {
      const embedOnly = castState.preferBandcamp || !castState.available;
      dockVolRowEl.classList.toggle("is-embed-only", embedOnly);
      const enBtn = dockVolRowEl.querySelector("#bcDockEnableVolBtn");
      if (enBtn) {
        enBtn.style.display = castState.preferBandcamp ? "inline-block" : "none";
      }
    }
  }

  function renderCastControls() {
    const info = readNowPlaying();
    const trk = getCurrentTrack();
    const playIcon = castState.isPlaying ? PAUSE_SVG : PLAY_SVG;

    if (dockCastDeckEl) {
      dockCastDeckEl.classList.toggle("active", castState.deckEnabled);
      if (castState.deckEnabled) {
        const playBtn = dockCastDeckEl.querySelector("#bcDockPlayBtn");
        const titleEl = dockCastDeckEl.querySelector("#bcDockDeckTrack");
        const subEl = dockCastDeckEl.querySelector("#bcDockDeckSub");
        if (playBtn) playBtn.innerHTML = playIcon;
        if (titleEl) {
          if (trk) {
            const numStr = String(castState.trackIndex + 1).padStart(2, "0") + "/" + String(castState.tracks.length).padStart(2, "0");
            titleEl.textContent = numStr + " · " + trk.title;
          } else {
            titleEl.textContent = info.title || "Loading album…";
          }
        }
        if (subEl) {
          subEl.classList.toggle("err", Boolean(castState.error));
          if (castState.error) subEl.textContent = castState.error;
          else if (castState.isLoading) subEl.textContent = "Buffering track…";
          else if (castState.isPlaying) subEl.textContent = "Playing · Live Volume & Cast Ready";
          else subEl.textContent = "Ready · Press Play (Volume Slider Active)";
        }
        const items = dockCastDeckEl.querySelectorAll(".bc-dock-trk-item");
        items.forEach((el, idx) => el.classList.toggle("current", idx === castState.trackIndex));
      }
    }

    if (modalEl) {
      const kicker = modalEl.querySelector("#bcModalVolKicker");
      const trackEl = modalEl.querySelector("#bcModalVolTrack");
      const playBtn = modalEl.querySelector("#bcModalPlayBtn");
      const hintEl = modalEl.querySelector("#bcModalVolHint");
      const sel = modalEl.querySelector("#bcModalTrackSelect");

      if (sel && sel.classList.contains("visible")) {
        sel.value = String(castState.trackIndex);
      }

      if (kicker && !isIndexPage) {
        if (castState.isLoading) kicker.textContent = "Player Volume · Buffering…";
        else if (castState.deckEnabled && castState.isPlaying) kicker.textContent = "Player Volume · Playing";
        else if (castState.deckEnabled) kicker.textContent = "Player Volume · Ready";
        else kicker.textContent = "Bandcamp Embed Active";
      }

      if (trackEl && !isIndexPage) {
        if (trk && castState.deckEnabled) {
          trackEl.textContent = (castState.trackIndex + 1) + ". " + trk.title + " — " + info.title;
        } else {
          trackEl.textContent = info.artist && info.title && info.artist !== info.title
            ? (info.artist + " — " + info.title)
            : (info.title || "Select any release");
        }
      }

      if (playBtn) playBtn.innerHTML = playIcon;

      if (hintEl) {
        const span = hintEl.querySelector("span");
        hintEl.classList.toggle("err", Boolean(castState.error));
        if (span) {
          if (castState.error) span.textContent = castState.error;
          else if (castState.deckEnabled) span.textContent = "Synced with the built-in volume slider on the bottom player bar.";
          else span.textContent = "Click Play above to switch from Bandcamp Embed to Volume Control.";
        }
      }
    }

    if (tvEl) {
      const tvPlay = tvEl.querySelector("#bcTvPlayBtn");
      if (tvPlay) tvPlay.innerHTML = playIcon;
      const tl = tvEl.querySelector("#bcTvTrackline");
      if (tl) {
        if (castState.error) {
          tl.textContent = castState.error;
        } else if (castState.isLoading) {
          tl.textContent = "Buffering track…";
        } else if (trk && castState.deckEnabled) {
          const numStr = String(castState.trackIndex + 1).padStart(2, "0") + "/" + String(castState.tracks.length).padStart(2, "0");
          tl.textContent = "Track " + numStr + " · " + trk.title;
        } else {
          tl.textContent = "Press Play below for Volume-Controlled Cast Audio";
        }
      }
    }

    renderVolumeDisplays();
    updateTimeDisplays();
  }

  function wakeTvControls() {
    if (!tvEl) return;
    tvEl.classList.remove("idle");
    clearTimeout(tvIdleTimer);
    tvIdleTimer = setTimeout(() => {
      if (tvEl && tvEl.classList.contains("open")) tvEl.classList.add("idle");
    }, 4200);
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (_) {}
  }

  function syncNowPlaying() {
    if (isIndexPage) return;
    mountBuiltInDockVolume();
    const info = readNowPlaying();
    updateMediaSession(info);

    const parsed = parseBandcampKey(info.key || info.embedSrc || "");
    if (!castState.preferBandcamp && parsed && parsed.key && parsed.key !== castState.activeKey) {
      prepareReleaseInDeck(parsed, false);
    }

    if (tvEl) {
      const bg = tvEl.querySelector("#bcTvBg");
      const art = tvEl.querySelector("#bcTvArt");
      if (info.cover) {
        bg.style.backgroundImage = "url('" + info.cover + "')";
        if (art.src !== info.cover) {
          art.src = info.cover;
          art.alt = info.artist + " - " + info.title;
        }
      }
      tvEl.querySelector("#bcTvKicker").textContent = info.collection + " · Cast Stage";
      tvEl.querySelector("#bcTvArtist").textContent = info.artist;
      tvEl.querySelector("#bcTvAlbum").textContent =
        info.title && info.title !== info.artist ? info.title : "";
      tvEl.querySelector("#bcTvMeta").textContent =
        info.meta || "Use ↑/↓ for Volume · M to Mute · Space to Play/Pause";
    }
    renderCastControls();
  }

  function openCastModal() {
    ensureUI();
    syncNowPlaying();
    modalEl.classList.add("open");
    renderCastControls();
  }

  function closeCastModal() {
    if (modalEl) modalEl.classList.remove("open");
    renderCastControls();
  }

  function openTvStage(goFullscreen) {
    if (isIndexPage) return;
    ensureUI();
    syncNowPlaying();
    tvEl.classList.add("open");
    wakeTvControls();
    renderCastControls();
    if (goFullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  function closeTvStage() {
    if (tvEl) tvEl.classList.remove("open");
    clearTimeout(tvIdleTimer);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    renderCastControls();
  }

  function mountCastButton() {
    if (document.getElementById("bcCastHeaderBtn")) return;
    injectStyles();

    const headerActions = document.querySelector(".header-actions");
    if (headerActions) {
      const siblingBtn =
        headerActions.querySelector("button:not(.primary)") ||
        headerActions.querySelector("a:not(.back-link)");
      const baseClass = siblingBtn ? siblingBtn.className.replace(/\bactive\b/g, "").trim() : "";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "bcCastHeaderBtn";
      btn.className = (baseClass ? baseClass + " " : "") + "bc-cast-trigger";
      btn.title = "Cast & TV Stage (Shift+T)";
      btn.setAttribute("aria-label", "Cast and TV Stage");
      btn.innerHTML = CAST_ICON_SVG + "<span>Cast</span>";
      btn.addEventListener("click", openCastModal);

      const bcLink = [...headerActions.querySelectorAll("a")].find(a =>
        /bandcamp\.com/i.test(a.getAttribute("href") || "")
      );
      if (bcLink) headerActions.insertBefore(btn, bcLink);
      else headerActions.appendChild(btn);
      return;
    }

    const topNav = document.querySelector(".top-nav");
    if (topNav) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "bcCastHeaderBtn";
      btn.className = "nav-link bc-cast-trigger";
      btn.title = "Cast & TV Stage (Shift+T)";
      btn.setAttribute("aria-label", "Cast and TV Stage");
      btn.innerHTML = CAST_ICON_SVG + "<span>Cast</span>";
      btn.addEventListener("click", openCastModal);
      topNav.appendChild(btn);
      return;
    }

    const mastRight = document.querySelector(".masthead-right") || document.querySelector(".view-toggle");
    if (mastRight) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "bcCastHeaderBtn";
      btn.className = "random-btn bc-cast-trigger";
      btn.title = "Cast from Desktop Chrome";
      btn.innerHTML = CAST_ICON_SVG + "<span>Cast</span>";
      btn.addEventListener("click", openCastModal);
      mastRight.appendChild(btn);
    }
  }

  function init() {
    mountCastButton();
    if (!isIndexPage) {
      if (!mountBuiltInDockVolume() && typeof MutationObserver !== "undefined") {
        const bodyObs = new MutationObserver(() => {
          if (mountBuiltInDockVolume()) {
            bodyObs.disconnect();
            syncNowPlaying();
          }
        });
        bodyObs.observe(document.body, { childList: true, subtree: true });
      }
      syncNowPlaying();

      const target =
        document.getElementById("detail") ||
        document.querySelector("main.detail") ||
        document.querySelector("main");
      if (target && typeof MutationObserver !== "undefined") {
        let timer = null;
        const obs = new MutationObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(syncNowPlaying, 90);
        });
        obs.observe(target, { childList: true, subtree: true });
      }
      window.addEventListener("bc-now-playing-changed", () => syncNowPlaying());
      window.addEventListener("bc-dock-stopped", () => stopCompletely());
    }

    document.addEventListener("keydown", e => {
      const tag = (e.target && e.target.tagName) || "";
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      const tvOpen = Boolean(tvEl && tvEl.classList.contains("open"));

      if (e.key === "Escape") {
        if (tvOpen) {
          e.stopPropagation();
          closeTvStage();
          return;
        }
        if (modalEl && modalEl.classList.contains("open")) {
          e.stopPropagation();
          closeCastModal();
          return;
        }
      }
      if (inInput) return;

      if (tvOpen) {
        if (e.key === "ArrowUp") {
          e.preventDefault();
          wakeTvControls();
          setCastVolume(castState.volume + 0.05, { fromUser: true, showOsd: true });
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          wakeTvControls();
          setCastVolume(castState.volume - 0.05, { fromUser: true, showOsd: true });
          return;
        }
        if (e.key === "m" || e.key === "M") {
          e.preventDefault();
          wakeTvControls();
          toggleCastMute({ fromUser: true, showOsd: true });
          return;
        }
        if (e.key === " ") {
          e.preventDefault();
          wakeTvControls();
          toggleCastPlayPause();
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          wakeTvControls();
          stepTrack(-1);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          wakeTvControls();
          stepTrack(1);
          return;
        }
      }

      if (e.shiftKey && (e.key === "T" || e.key === "t") && !isIndexPage) {
        e.preventDefault();
        if (tvOpen) closeTvStage();
        else openTvStage(false);
      }
    }, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
