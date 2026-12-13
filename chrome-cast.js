/* Shared Desktop Chrome Cast, Chromecast Hardware Volume, Cast Audio Deck & TV Stage
 * Works across all standalone Bandcamp players with real volume & mute control while casting.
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
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
          '<line x1="23" y1="9" x2="17" y2="15"/>' +
          '<line x1="17" y1="9" x2="23" y2="15"/>' +
        '</svg>'
      );
    }
    if (level < 0.5) {
      return (
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
          '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>' +
        '</svg>'
      );
    }
    return (
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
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
   * CAST AUDIO & VOLUME ENGINE (Dual: Google Cast SDK + HTML5 Cast Audio Deck)
   * ========================================================================= */
  const castState = {
    mode: "idle", // "idle" | "local-cast" | "chromecast"
    volume: loadSavedVolume(),
    muted: loadSavedMuted(),
    activeKey: "",
    activeMeta: null,
    tracks: [],
    trackIndex: 0,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    error: "",
    sdkReady: false,
    deviceName: ""
  };

  let remotePlayer = null;
  let remotePlayerController = null;
  let castSession = null;

  const audioEl = new Audio();
  audioEl.preload = "auto";
  audioEl.volume = castState.muted ? 0 : castState.volume;
  audioEl.muted = castState.muted;

  audioEl.addEventListener("play", () => {
    castState.isPlaying = true;
    castState.isLoading = false;
    castState.error = "";
    renderCastControls();
  });

  audioEl.addEventListener("pause", () => {
    if (castState.mode === "local-cast") {
      castState.isPlaying = false;
      renderCastControls();
    }
  });

  audioEl.addEventListener("timeupdate", () => {
    if (castState.mode !== "local-cast") return;
    castState.currentTime = audioEl.currentTime || 0;
    castState.duration = Number.isFinite(audioEl.duration) ? audioEl.duration : (getCurrentTrack()?.duration || 0);
    updateTimeDisplays();
  });

  audioEl.addEventListener("ended", () => {
    if (castState.mode !== "local-cast") return;
    if (castState.trackIndex + 1 < castState.tracks.length) {
      playLocalTrack(castState.trackIndex + 1);
    } else {
      castState.isPlaying = false;
      renderCastControls();
    }
  });

  audioEl.addEventListener("error", () => {
    if (castState.mode !== "local-cast") return;
    castState.isLoading = false;
    castState.isPlaying = false;
    castState.error = "Stream unavailable for this track.";
    renderCastControls();
  });

  function getCurrentTrack() {
    return castState.tracks[castState.trackIndex] || null;
  }

  function updateMediaSession(info) {
    if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    try {
      const trk = castState.mode !== "idle" ? getCurrentTrack() : null;
      const artwork = [];
      if (info.thumb) artwork.push({ src: info.thumb, sizes: "350x350", type: "image/jpeg" });
      if (info.cover) artwork.push({ src: info.cover, sizes: "1200x1200", type: "image/jpeg" });
      navigator.mediaSession.metadata = new MediaMetadata({
        title: (trk && trk.title) || info.title || info.collection,
        artist: info.artist || info.collection,
        album: info.title || info.collection,
        artwork
      });
      if (castState.mode !== "idle") {
        navigator.mediaSession.setActionHandler("play", () => toggleCastPlayPause());
        navigator.mediaSession.setActionHandler("pause", () => toggleCastPlayPause());
        navigator.mediaSession.setActionHandler("previoustrack", () => stepTrack(-1));
        navigator.mediaSession.setActionHandler("nexttrack", () => stepTrack(1));
      }
    } catch (_) {}
  }

  async function fetchTracksForRelease(parsedKey) {
    const url = "/api/bc-cast-media?type=" + encodeURIComponent(parsedKey.type) + "&id=" + encodeURIComponent(parsedKey.id);
    const res = await fetch(url);
    if (!res.ok) throw new Error("Could not load album audio (" + res.status + ")");
    const data = await res.json();
    if (!data || !data.ok || !Array.isArray(data.tracks) || !data.tracks.length) {
      throw new Error("No streamable tracks returned for this release.");
    }
    return data;
  }

  function applyAudioGain() {
    const v = Math.max(0, Math.min(1, Number(castState.volume) || 0));
    castState.volume = v;
    persistVolume(v, castState.muted);

    if (castState.mode === "chromecast" && remotePlayer && remotePlayerController && remotePlayer.isConnected) {
      try {
        if (remotePlayer.canControlVolume) {
          remotePlayer.volumeLevel = v;
          remotePlayerController.setVolumeLevel();
          if (Boolean(remotePlayer.isMuted) !== Boolean(castState.muted)) {
            remotePlayerController.muteOrUnmute();
          }
        }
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

    // If user drags volume slider inside Cast/TV Stage while idle on a player, automatically engage Cast Audio
    if (options.autoStart && !isIndexPage && castState.mode === "idle" && !castState.isLoading) {
      startLocalCastAudio({ fromVolumeAdjust: true });
    }
    if (options.showOsd) {
      showTvVolumeOsd();
    }
  }

  function toggleCastMute(opts) {
    const options = opts || {};
    if (castState.mode === "chromecast" && remotePlayer && remotePlayerController && remotePlayer.isConnected) {
      try {
        remotePlayerController.muteOrUnmute();
        castState.muted = !castState.muted;
        persistVolume(castState.volume, castState.muted);
      } catch (_) {}
    } else {
      castState.muted = !castState.muted;
      applyAudioGain();
      if (options.autoStart && !isIndexPage && castState.mode === "idle" && !castState.isLoading) {
        startLocalCastAudio({ fromVolumeAdjust: true });
      }
    }
    renderVolumeDisplays();
    if (options.showOsd) showTvVolumeOsd();
  }

  function playLocalTrack(idx) {
    if (!castState.tracks.length) return;
    const clamped = Math.max(0, Math.min(castState.tracks.length - 1, idx));
    castState.trackIndex = clamped;
    const trk = castState.tracks[clamped];
    if (!trk || !trk.streamUrl) return;

    castState.currentTime = 0;
    castState.duration = trk.duration || 0;
    castState.isLoading = true;
    castState.error = "";

    audioEl.src = trk.streamUrl;
    audioEl.muted = castState.muted;
    audioEl.volume = castState.muted ? 0 : castState.volume;
    const p = audioEl.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        castState.isLoading = false;
        castState.isPlaying = false;
        castState.error = "Click Play to start Cast Audio.";
        renderCastControls();
      });
    }
    const info = readNowPlaying();
    updateMediaSession(info);
    renderCastControls();
  }

  async function startLocalCastAudio(opts) {
    if (isIndexPage) return;
    const options = opts || {};
    const info = readNowPlaying();
    const parsed = parseBandcampKey(info.key || info.embedSrc || "");
    if (!parsed) {
      castState.error = "Select an album first to enable Cast volume control.";
      renderCastControls();
      return;
    }

    // Already loaded for this exact release
    if (castState.mode === "local-cast" && castState.activeKey === parsed.key && castState.tracks.length) {
      if (!castState.isPlaying && !options.noPlay) {
        audioEl.play().catch(() => {});
      }
      renderCastControls();
      return;
    }

    castState.isLoading = true;
    castState.error = "";
    castState.mode = "local-cast";
    castState.activeKey = parsed.key;
    castState.activeMeta = info;
    window.__BC_CAST_AUDIO_ACTIVE__ = true;
    if (typeof window.__BC_SUSPEND_EMBED__ === "function") {
      window.__BC_SUSPEND_EMBED__();
    }
    renderCastControls();

    try {
      const data = await fetchTracksForRelease(parsed);
      // Guard if user switched releases or stopped while fetching
      if (castState.mode !== "local-cast" || castState.activeKey !== parsed.key) return;
      castState.tracks = data.tracks;
      castState.trackIndex = 0;
      if (!info.cover && data.artUrl) {
        castState.activeMeta = Object.assign({}, info, { cover: data.artUrl, thumb: data.artUrl });
      }
      playLocalTrack(0);
    } catch (err) {
      if (castState.mode !== "local-cast") return;
      castState.isLoading = false;
      castState.isPlaying = false;
      castState.error = (err && err.message) || "Use Chrome's Cast menu or TV remote for volume offline.";
      renderCastControls();
    }
  }

  function stopCastAudio(opts) {
    const options = opts || {};
    if (castState.mode === "chromecast" && castSession && !options.keepChromecast) {
      try { castSession.endSession(true); } catch (_) {}
    }
    try {
      audioEl.pause();
      audioEl.removeAttribute("src");
      audioEl.load();
    } catch (_) {}

    castState.mode = "idle";
    castState.isPlaying = false;
    castState.isLoading = false;
    castState.activeKey = "";
    castState.tracks = [];
    castState.trackIndex = 0;
    castState.currentTime = 0;
    castState.duration = 0;
    castState.error = "";
    window.__BC_CAST_AUDIO_ACTIVE__ = false;

    if (typeof window.__BC_RESUME_EMBED__ === "function") {
      window.__BC_RESUME_EMBED__();
    }
    renderCastControls();
  }

  function toggleCastPlayPause() {
    if (castState.mode === "chromecast" && remotePlayerController && remotePlayer && remotePlayer.isConnected) {
      try { remotePlayerController.playOrPause(); } catch (_) {}
      return;
    }
    if (castState.mode === "idle") {
      startLocalCastAudio();
      return;
    }
    if (audioEl.paused) {
      if (!audioEl.src && castState.tracks.length) {
        playLocalTrack(castState.trackIndex);
      } else {
        audioEl.play().catch(() => {});
      }
    } else {
      audioEl.pause();
    }
  }

  function stepTrack(delta) {
    if (castState.mode === "chromecast" && castSession) {
      try {
        const media = castSession.getMediaSession();
        if (media) {
          if (delta > 0) media.queueNext(null, () => {}, () => {});
          else media.queuePrev(null, () => {}, () => {});
        }
      } catch (_) {}
      return;
    }
    if (castState.mode === "idle") {
      startLocalCastAudio();
      return;
    }
    if (!castState.tracks.length) return;
    const next = (castState.trackIndex + delta + castState.tracks.length) % castState.tracks.length;
    playLocalTrack(next);
  }

  /* =========================================================================
   * GOOGLE CAST WEB SENDER SDK (Real Hardware Chromecast / Nest Volume)
   * ========================================================================= */
  async function loadActiveReleaseOnChromecast() {
    if (!castSession || isIndexPage) return;
    const info = readNowPlaying();
    const parsed = parseBandcampKey(info.key || info.embedSrc || "");
    if (!parsed) return;

    castState.isLoading = true;
    castState.error = "";
    castState.activeKey = parsed.key;
    castState.activeMeta = info;
    renderCastControls();

    try {
      const data = await fetchTracksForRelease(parsed);
      if (!castSession || castState.mode !== "chromecast") return;
      castState.tracks = data.tracks;
      castState.trackIndex = 0;

      const artUrl = info.cover || data.artUrl || "";
      const queueItems = data.tracks.map(t => {
        const mediaInfo = new window.chrome.cast.media.MediaInfo(t.streamUrl, "audio/mpeg");
        const meta = new window.chrome.cast.media.MusicTrackMediaMetadata();
        meta.title = t.title;
        meta.artist = info.artist || data.artist || info.collection;
        meta.albumName = info.title || data.title || info.collection;
        meta.trackNumber = t.num;
        if (artUrl) {
          meta.images = [new window.chrome.cast.Image(artUrl)];
        }
        mediaInfo.metadata = meta;
        mediaInfo.streamType = window.chrome.cast.media.StreamType.BUFFERED;
        if (t.duration) mediaInfo.duration = t.duration;
        const qi = new window.chrome.cast.media.QueueItem(mediaInfo);
        qi.autoplay = true;
        return qi;
      });

      const req = new window.chrome.cast.media.LoadRequest(queueItems[0].media);
      if (queueItems.length > 1) {
        const qData = new window.chrome.cast.media.QueueData();
        qData.items = queueItems;
        qData.startIndex = 0;
        req.queueData = qData;
      }

      await castSession.loadMedia(req);
      castState.isLoading = false;
      castState.isPlaying = true;
      renderCastControls();
    } catch (err) {
      castState.isLoading = false;
      castState.error = (err && err.message) || "Could not load tracks onto Chromecast.";
      renderCastControls();
    }
  }

  function initGoogleCastSdk() {
    const browser = detectBrowser();
    if (!browser.isChrome && !browser.isEdge) return;
    if (window.__BC_CAST_SDK_REQUESTED__) return;
    window.__BC_CAST_SDK_REQUESTED__ = true;

    const prevHandler = window.__onGCastApiAvailable;
    window.__onGCastApiAvailable = function (isAvailable) {
      if (typeof prevHandler === "function") {
        try { prevHandler(isAvailable); } catch (_) {}
      }
      if (!isAvailable || !window.cast || !window.cast.framework || !window.chrome || !window.chrome.cast) return;
      try {
        const ctx = window.cast.framework.CastContext.getInstance();
        ctx.setOptions({
          receiverApplicationId: window.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
          autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED
        });

        remotePlayer = new window.cast.framework.RemotePlayer();
        remotePlayerController = new window.cast.framework.RemotePlayerController(remotePlayer);
        castState.sdkReady = true;

        const syncFromRemote = () => {
          if (!remotePlayer) return;
          if (remotePlayer.isConnected) {
            castSession = ctx.getCurrentSession();
            const wasConnected = castState.mode === "chromecast";
            castState.mode = "chromecast";
            castState.deviceName = (castSession && castSession.getCastDevice && castSession.getCastDevice().friendlyName) || "Chromecast";
            if (typeof remotePlayer.volumeLevel === "number" && Number.isFinite(remotePlayer.volumeLevel)) {
              castState.volume = remotePlayer.volumeLevel;
            }
            castState.muted = Boolean(remotePlayer.isMuted);
            castState.isPlaying = !remotePlayer.isPaused;
            if (!wasConnected) {
              try { audioEl.pause(); } catch (_) {}
              window.__BC_CAST_AUDIO_ACTIVE__ = true;
              if (typeof window.__BC_SUSPEND_EMBED__ === "function") window.__BC_SUSPEND_EMBED__();
              loadActiveReleaseOnChromecast();
            }
          } else if (castState.mode === "chromecast") {
            castSession = null;
            castState.deviceName = "";
            stopCastAudio({ keepChromecast: true });
          }
          renderCastControls();
        };

        const Ev = window.cast.framework.RemotePlayerEventType;
        remotePlayerController.addEventListener(Ev.IS_CONNECTED_CHANGED, syncFromRemote);
        remotePlayerController.addEventListener(Ev.VOLUME_LEVEL_CHANGED, () => {
          if (castState.mode === "chromecast" && typeof remotePlayer.volumeLevel === "number") {
            castState.volume = remotePlayer.volumeLevel;
            renderVolumeDisplays();
          }
        });
        remotePlayerController.addEventListener(Ev.IS_MUTED_CHANGED, () => {
          if (castState.mode === "chromecast") {
            castState.muted = Boolean(remotePlayer.isMuted);
            renderVolumeDisplays();
          }
        });
        remotePlayerController.addEventListener(Ev.IS_PAUSED_CHANGED, () => {
          if (castState.mode === "chromecast") {
            castState.isPlaying = !remotePlayer.isPaused;
            renderCastControls();
          }
        });
        remotePlayerController.addEventListener(Ev.CURRENT_TIME_CHANGED, () => {
          if (castState.mode === "chromecast") {
            castState.currentTime = remotePlayer.currentTime || 0;
            castState.duration = remotePlayer.duration || 0;
            updateTimeDisplays();
          }
        });

        renderCastControls();
      } catch (_) {}
    };

    const s = document.createElement("script");
    s.src = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";
    s.async = true;
    document.head.appendChild(s);
  }

  function requestChromecastSession() {
    if (!castState.sdkReady || !window.cast || !window.cast.framework) return;
    try {
      window.cast.framework.CastContext.getInstance().requestSession().catch(() => {});
    } catch (_) {}
  }

  /* =========================================================================
   * STYLES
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
      .bc-cast-trigger.is-casting {
        box-shadow: inset 0 0 0 1px #f5b942;
      }
      .bc-cast-trigger.is-casting svg { color: #f5b942; }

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

      /* Cast Volume & Transport Console */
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
      .bc-cast-btn.danger {
        border-color: rgba(255, 107, 107, 0.42);
        color: #ffb3b3;
      }
      .bc-cast-btn.danger:hover {
        background: rgba(255, 107, 107, 0.16);
        border-color: rgba(255, 107, 107, 0.72);
      }

      /* Floating Cast Volume Pill when casting outside modal / TV stage */
      .bc-cast-float {
        position: fixed;
        top: 12px;
        right: 14px;
        z-index: 9970;
        display: none;
        align-items: center;
        gap: 8px;
        padding: 7px 11px;
        border-radius: 6px;
        background: rgba(16, 17, 22, 0.94);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(245, 185, 66, 0.46);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
        color: #f4f5f7;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        max-width: calc(100vw - 24px);
      }
      .bc-cast-float.visible { display: flex; }
      .bc-cast-float-label {
        font-size: 12px;
        font-weight: 600;
        color: #ffffff;
        max-width: 150px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bc-cast-float-sub {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 9.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #f5b942;
      }
      .bc-cast-float .bc-cast-vol-slider {
        width: 92px;
        min-width: 72px;
        flex: 0 0 auto;
      }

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
        .bc-cast-float-label { max-width: 96px; }
      }
    `;
    document.head.appendChild(style);
  }

  let modalEl = null;
  let tvEl = null;
  let floatEl = null;
  let tvIdleTimer = null;
  let tvOsdTimer = null;

  function showTvVolumeOsd() {
    if (!tvEl || !tvEl.classList.contains("open")) return;
    const osd = tvEl.querySelector("#bcTvOsd");
    if (!osd) return;
    const pct = Math.round(castState.volume * 100);
    osd.innerHTML = speakerSvg(castState.volume, castState.muted) +
      "<span>" + (castState.muted ? "Muted" : ("Cast Volume · " + pct + "%")) + "</span>";
    osd.classList.add("show");
    clearTimeout(tvOsdTimer);
    tvOsdTimer = setTimeout(() => osd.classList.remove("show"), 1600);
  }

  function ensureUI() {
    if (modalEl) return;
    injectStyles();

    const browser = detectBrowser();
    const statusHtml = browser.isChrome
      ? '<div class="bc-cast-browser-note ok"><strong>Google Chrome detected.</strong> Adjust volume directly below when casting via Chromecast or Chrome Cast Tab.</div>'
      : browser.isEdge
        ? '<div class="bc-cast-browser-note ok"><strong>Microsoft Edge detected.</strong> Use Cast Audio below for live volume control, then right-click → <strong>Cast media to device</strong>.</div>'
        : '<div class="bc-cast-browser-note"><strong>Open in Google Chrome</strong> to cast directly to Chromecast, Google TV, or Nest speakers. Cast Volume works in this tab too.</div>';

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
                    '<div class="bc-cast-vol-kicker" id="bcModalVolKicker">Cast Audio · Ready</div>' +
                    '<div class="bc-cast-vol-track" id="bcModalVolTrack">Select any release to cast with volume control</div>' +
                  '</div>' +
                  '<div class="bc-cast-transport">' +
                    '<button type="button" class="bc-cast-icon-btn" id="bcModalPrevBtn" title="Previous track" aria-label="Previous track">' + PREV_SVG + '</button>' +
                    '<button type="button" class="bc-cast-icon-btn primary" id="bcModalPlayBtn" title="Play or pause Cast Audio" aria-label="Play or pause Cast Audio">' + PLAY_SVG + '</button>' +
                    '<button type="button" class="bc-cast-icon-btn" id="bcModalNextBtn" title="Next track" aria-label="Next track">' + NEXT_SVG + '</button>' +
                  '</div>' +
                '</div>' +
                '<div class="bc-cast-vol-row">' +
                  '<button type="button" class="bc-cast-icon-btn" id="bcModalMuteBtn" title="Mute / Unmute Cast Audio" aria-label="Mute or unmute">' + speakerSvg(castState.volume, castState.muted) + '</button>' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolDown" title="Volume down 10%" aria-label="Decrease Cast volume">−</button>' +
                  '<input type="range" class="bc-cast-vol-slider" id="bcModalVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" aria-label="Cast Volume">' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolUp" title="Volume up 10%" aria-label="Increase Cast volume">+</button>' +
                  '<span class="bc-cast-vol-pct" id="bcModalVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
                '</div>' +
                '<div class="bc-cast-vol-hint" id="bcModalVolHint">' +
                  '<span>Moving the slider or pressing Play routes audio through Cast Volume Control.</span>' +
                  '<span id="bcModalTime"></span>' +
                '</div>' +
              '</div>'
            : '<div class="bc-cast-vol-panel" id="bcModalVolPanel">' +
                '<div class="bc-cast-vol-top">' +
                  '<div class="bc-cast-vol-meta">' +
                    '<div class="bc-cast-vol-kicker" id="bcModalVolKicker">Cast Volume</div>' +
                    '<div class="bc-cast-vol-track" id="bcModalVolTrack">Open any player or connect Chromecast to control volume</div>' +
                  '</div>' +
                '</div>' +
                '<div class="bc-cast-vol-row">' +
                  '<button type="button" class="bc-cast-icon-btn" id="bcModalMuteBtn" title="Mute / Unmute" aria-label="Mute or unmute">' + speakerSvg(castState.volume, castState.muted) + '</button>' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolDown" aria-label="Decrease Cast volume">−</button>' +
                  '<input type="range" class="bc-cast-vol-slider" id="bcModalVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" aria-label="Cast Volume">' +
                  '<button type="button" class="bc-cast-step-btn" id="bcModalVolUp" aria-label="Increase Cast volume">+</button>' +
                  '<span class="bc-cast-vol-pct" id="bcModalVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
                '</div>' +
              '</div>') +
          statusHtml +
          '<ol class="bc-cast-steps">' +
            '<li><span class="bc-cast-step-num">1</span><div>Click <strong>Play</strong> above (or <strong>Cast to Device</strong>) so Cast Volume controls the live audio stream.</div></li>' +
            '<li><span class="bc-cast-step-num">2</span><div>For Chrome Cast Tab: <strong>Right-click page → Cast…</strong> (or Chrome <span class="bc-cast-kbd">⋮</span> → <strong>Cast, save, and share → Cast…</strong>) and choose your TV or speaker.</div></li>' +
            '<li><span class="bc-cast-step-num">3</span><div>Launch <strong>TV Stage</strong> for full-screen cover art with on-screen volume (<span class="bc-cast-kbd">↑</span>/<span class="bc-cast-kbd">↓</span>, <span class="bc-cast-kbd">M</span> to mute).</div></li>' +
          '</ol>' +
          '<div class="bc-cast-actions">' +
            '<button type="button" class="bc-cast-btn primary" id="bcDirectCastBtn" style="display:none;">' + CAST_ICON_SVG + '<span>Cast to Device</span></button>' +
            (!isIndexPage
              ? '<button type="button" class="bc-cast-btn primary" id="bcLaunchTvFsBtn">' + CAST_ICON_SVG + '<span>TV Stage + Fullscreen</span></button>' +
                '<button type="button" class="bc-cast-btn" id="bcLaunchTvBtn">TV Stage (Window)</button>' +
                '<button type="button" class="bc-cast-btn danger" id="bcStopCastBtn" style="display:none;">Stop Cast Audio</button>'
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
    modalEl.querySelector("#bcDirectCastBtn").addEventListener("click", requestChromecastSession);

    modalEl.querySelector("#bcModalMuteBtn").addEventListener("click", () => toggleCastMute({ autoStart: true }));
    modalEl.querySelector("#bcModalVolDown").addEventListener("click", () => setCastVolume(castState.volume - 0.1, { autoStart: true }));
    modalEl.querySelector("#bcModalVolUp").addEventListener("click", () => setCastVolume(castState.volume + 0.1, { autoStart: true }));
    modalEl.querySelector("#bcModalVolSlider").addEventListener("input", e => {
      setCastVolume(Number(e.target.value) / 100, { autoStart: true });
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
      modalEl.querySelector("#bcStopCastBtn").addEventListener("click", () => stopCastAudio());

      modalEl.querySelector("#bcLaunchTvBtn").addEventListener("click", () => {
        closeCastModal();
        openTvStage(false);
      });
      modalEl.querySelector("#bcLaunchTvFsBtn").addEventListener("click", () => {
        closeCastModal();
        openTvStage(true);
      });

      /* Floating Cast Volume Pill (shown while casting outside TV Stage/modal) */
      floatEl = document.createElement("div");
      floatEl.className = "bc-cast-float";
      floatEl.id = "bcCastFloatPill";
      floatEl.setAttribute("role", "region");
      floatEl.setAttribute("aria-label", "Active Cast Volume Control");
      floatEl.innerHTML =
        '<button type="button" class="bc-cast-icon-btn primary" id="bcFloatPlayBtn" title="Play / Pause Cast Audio" aria-label="Play or pause Cast Audio">' + PLAY_SVG + '</button>' +
        '<div>' +
          '<div class="bc-cast-float-sub" id="bcFloatSub">Cast Audio</div>' +
          '<div class="bc-cast-float-label" id="bcFloatLabel">—</div>' +
        '</div>' +
        '<button type="button" class="bc-cast-icon-btn" id="bcFloatMuteBtn" title="Mute / Unmute Cast" aria-label="Mute or unmute Cast">' + speakerSvg(castState.volume, castState.muted) + '</button>' +
        '<input type="range" class="bc-cast-vol-slider" id="bcFloatVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" aria-label="Cast Volume">' +
        '<span class="bc-cast-vol-pct" id="bcFloatVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
        '<button type="button" class="bc-cast-icon-btn" id="bcFloatTvBtn" title="Open TV Stage" aria-label="Open TV Stage">' + CAST_ICON_SVG + '</button>' +
        '<button type="button" class="bc-cast-x" id="bcFloatStopBtn" title="Stop Cast Audio" aria-label="Stop Cast Audio">×</button>';
      document.body.appendChild(floatEl);

      floatEl.querySelector("#bcFloatPlayBtn").addEventListener("click", toggleCastPlayPause);
      floatEl.querySelector("#bcFloatMuteBtn").addEventListener("click", () => toggleCastMute());
      floatEl.querySelector("#bcFloatVolSlider").addEventListener("input", e => {
        setCastVolume(Number(e.target.value) / 100);
      });
      floatEl.querySelector("#bcFloatTvBtn").addEventListener("click", () => openTvStage(false));
      floatEl.querySelector("#bcFloatStopBtn").addEventListener("click", () => stopCastAudio());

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
            '<button type="button" class="bc-cast-icon-btn primary" id="bcTvPlayBtn" title="Play / Pause Cast Audio (Space)" aria-label="Play or pause Cast Audio">' + PLAY_SVG + '</button>' +
            '<button type="button" class="bc-cast-icon-btn" id="bcTvNextBtn" title="Next track (→)" aria-label="Next track">' + NEXT_SVG + '</button>' +
          '</div>' +
          '<span class="bc-tv-sep" aria-hidden="true"></span>' +
          '<div class="bc-tv-vol-group">' +
            '<button type="button" class="bc-cast-icon-btn" id="bcTvMuteBtn" title="Mute / Unmute (M)" aria-label="Mute or unmute">' + speakerSvg(castState.volume, castState.muted) + '</button>' +
            '<button type="button" class="bc-cast-step-btn" id="bcTvVolDown" title="Volume down (↓)" aria-label="Decrease Cast volume">−</button>' +
            '<input type="range" class="bc-cast-vol-slider" id="bcTvVolSlider" min="0" max="100" step="1" value="' + Math.round(castState.volume * 100) + '" aria-label="Cast Volume">' +
            '<button type="button" class="bc-cast-step-btn" id="bcTvVolUp" title="Volume up (↑)" aria-label="Increase Cast volume">+</button>' +
            '<span class="bc-cast-vol-pct" id="bcTvVolPct">' + Math.round(castState.volume * 100) + '%</span>' +
          '</div>' +
          '<span class="bc-tv-sep" aria-hidden="true"></span>' +
          '<button type="button" class="bc-cast-btn" id="bcTvRandBtn" title="Pull another release">Random</button>' +
          '<button type="button" class="bc-cast-btn" id="bcTvFsBtn" title="Toggle Fullscreen">Fullscreen</button>' +
          '<button type="button" class="bc-cast-btn primary" id="bcTvExitBtn" title="Return to Bandcamp Deck (Esc)">Back to Deck</button>' +
        '</div>';

      document.body.appendChild(tvEl);

      tvEl.addEventListener("pointermove", wakeTvControls);
      tvEl.addEventListener("pointerdown", wakeTvControls);
      tvEl.querySelector("#bcTvPlayBtn").addEventListener("click", toggleCastPlayPause);
      tvEl.querySelector("#bcTvPrevBtn").addEventListener("click", () => stepTrack(-1));
      tvEl.querySelector("#bcTvNextBtn").addEventListener("click", () => stepTrack(1));
      tvEl.querySelector("#bcTvMuteBtn").addEventListener("click", () => toggleCastMute({ autoStart: true, showOsd: true }));
      tvEl.querySelector("#bcTvVolDown").addEventListener("click", () => setCastVolume(castState.volume - 0.1, { autoStart: true, showOsd: true }));
      tvEl.querySelector("#bcTvVolUp").addEventListener("click", () => setCastVolume(castState.volume + 0.1, { autoStart: true, showOsd: true }));
      tvEl.querySelector("#bcTvVolSlider").addEventListener("input", e => {
        setCastVolume(Number(e.target.value) / 100, { autoStart: true });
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

    renderCastControls();
  }

  function updateTimeDisplays() {
    const timeText = castState.mode !== "idle" && castState.duration > 0
      ? fmtDur(castState.currentTime) + " / " + fmtDur(castState.duration)
      : "";
    if (modalEl) {
      const el = modalEl.querySelector("#bcModalTime");
      if (el) el.textContent = timeText;
    }
    if (tvEl) {
      const tl = tvEl.querySelector("#bcTvTrackline");
      const trk = getCurrentTrack();
      if (tl && trk && castState.mode !== "idle") {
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
      modalEl && {
        slider: modalEl.querySelector("#bcModalVolSlider"),
        pctEl: modalEl.querySelector("#bcModalVolPct"),
        muteBtn: modalEl.querySelector("#bcModalMuteBtn")
      },
      tvEl && {
        slider: tvEl.querySelector("#bcTvVolSlider"),
        pctEl: tvEl.querySelector("#bcTvVolPct"),
        muteBtn: tvEl.querySelector("#bcTvMuteBtn")
      },
      floatEl && {
        slider: floatEl.querySelector("#bcFloatVolSlider"),
        pctEl: floatEl.querySelector("#bcFloatVolPct"),
        muteBtn: floatEl.querySelector("#bcFloatMuteBtn")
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
  }

  function renderCastControls() {
    const headerBtn = document.getElementById("bcCastHeaderBtn");
    const isActive = castState.mode !== "idle";
    if (headerBtn) {
      headerBtn.classList.toggle("is-casting", isActive);
    }

    const info = readNowPlaying();
    const trk = getCurrentTrack();
    const playIcon = castState.isPlaying ? PAUSE_SVG : PLAY_SVG;

    if (modalEl) {
      const directBtn = modalEl.querySelector("#bcDirectCastBtn");
      if (directBtn) {
        directBtn.style.display = castState.sdkReady ? "inline-flex" : "none";
        directBtn.querySelector("span").textContent =
          castState.mode === "chromecast"
            ? ("Connected: " + (castState.deviceName || "Chromecast"))
            : "Cast to Device";
      }

      const kicker = modalEl.querySelector("#bcModalVolKicker");
      const trackEl = modalEl.querySelector("#bcModalVolTrack");
      const playBtn = modalEl.querySelector("#bcModalPlayBtn");
      const stopBtn = modalEl.querySelector("#bcStopCastBtn");
      const hintEl = modalEl.querySelector("#bcModalVolHint");

      if (kicker) {
        if (castState.mode === "chromecast") {
          kicker.textContent = "Chromecast · " + (castState.deviceName || "Connected");
        } else if (castState.mode === "local-cast") {
          kicker.textContent = castState.isLoading
            ? "Cast Audio · Loading…"
            : (castState.isPlaying ? "Cast Audio · Playing (Volume Active)" : "Cast Audio · Paused");
        } else {
          kicker.textContent = "Cast Volume · Ready";
        }
      }

      if (trackEl && !isIndexPage) {
        if (trk && isActive) {
          trackEl.textContent = (castState.trackIndex + 1) + ". " + trk.title + " — " + info.title;
        } else {
          trackEl.textContent = info.artist && info.title && info.artist !== info.title
            ? (info.artist + " — " + info.title)
            : (info.title || "Select any release");
        }
      }

      if (playBtn) playBtn.innerHTML = playIcon;
      if (stopBtn) stopBtn.style.display = isActive ? "inline-flex" : "none";

      if (hintEl) {
        const span = hintEl.querySelector("span");
        hintEl.classList.toggle("err", Boolean(castState.error));
        if (span) {
          if (castState.error) {
            span.textContent = castState.error;
          } else if (castState.mode === "chromecast") {
            span.textContent = "Controls your Chromecast receiver hardware volume directly.";
          } else if (castState.mode === "local-cast") {
            span.textContent = "Real-time volume for Chrome Cast Tab & TV Stage. Bandcamp bar paused to avoid echo.";
          } else {
            span.textContent = "Press Play or slide volume to switch to volume-controlled Cast Audio.";
          }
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
          tl.textContent = "Loading album stream for Cast volume…";
        } else if (trk && isActive) {
          const numStr = String(castState.trackIndex + 1).padStart(2, "0") + "/" + String(castState.tracks.length).padStart(2, "0");
          tl.textContent = "Track " + numStr + " · " + trk.title;
        } else {
          tl.textContent = "Press Play or adjust Volume below for Cast Audio control";
        }
      }
    }

    if (floatEl) {
      const modalOpen = Boolean(modalEl && modalEl.classList.contains("open"));
      const tvOpen = Boolean(tvEl && tvEl.classList.contains("open"));
      floatEl.classList.toggle("visible", isActive && !modalOpen && !tvOpen);
      const fp = floatEl.querySelector("#bcFloatPlayBtn");
      const fs = floatEl.querySelector("#bcFloatSub");
      const fl = floatEl.querySelector("#bcFloatLabel");
      if (fp) fp.innerHTML = playIcon;
      if (fs) fs.textContent = castState.mode === "chromecast" ? (castState.deviceName || "Chromecast") : "Cast Volume";
      if (fl) fl.textContent = (trk && trk.title) || info.title || "Cast Audio";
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
    const info = readNowPlaying();
    updateMediaSession(info);

    // If Cast Audio or Chromecast is actively running and user picked a different album, follow smoothly!
    const parsed = parseBandcampKey(info.key || info.embedSrc || "");
    if (parsed && parsed.key && parsed.key !== castState.activeKey) {
      if (castState.mode === "local-cast") {
        startLocalCastAudio();
      } else if (castState.mode === "chromecast") {
        loadActiveReleaseOnChromecast();
      }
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
    initGoogleCastSdk();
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
    initGoogleCastSdk();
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

  /* Mount a seamless theme-matched Cast button into the header */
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
      btn.title = "Cast & Volume Control / TV Stage (Shift+T)";
      btn.setAttribute("aria-label", "Cast and Volume Control");
      btn.innerHTML = CAST_ICON_SVG + "<span>Cast</span>";
      btn.addEventListener("click", openCastModal);

      const bcLink = [...headerActions.querySelectorAll("a")].find(a =>
        /bandcamp\.com/i.test(a.getAttribute("href") || "")
      );
      if (bcLink) headerActions.insertBefore(btn, bcLink);
      else headerActions.appendChild(btn);
      return;
    }

    // Vol. 17 Campaign Game top nav support
    const topNav = document.querySelector(".top-nav");
    if (topNav) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "bcCastHeaderBtn";
      btn.className = "nav-link bc-cast-trigger";
      btn.title = "Cast & Volume Control / TV Stage (Shift+T)";
      btn.setAttribute("aria-label", "Cast and Volume Control");
      btn.innerHTML = CAST_ICON_SVG + "<span>Cast</span>";
      btn.addEventListener("click", openCastModal);
      topNav.appendChild(btn);
      return;
    }

    // Fallback for index.html main shelf masthead
    const mastRight = document.querySelector(".masthead-right") || document.querySelector(".view-toggle");
    if (mastRight) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "bcCastHeaderBtn";
      btn.className = "random-btn bc-cast-trigger";
      btn.title = "Cast & Volume Control";
      btn.innerHTML = CAST_ICON_SVG + "<span>Cast</span>";
      btn.addEventListener("click", openCastModal);
      mastRight.appendChild(btn);
    }
  }

  function init() {
    mountCastButton();
    initGoogleCastSdk();
    if (!isIndexPage) {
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
          setCastVolume(castState.volume + 0.05, { autoStart: true, showOsd: true });
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          wakeTvControls();
          setCastVolume(castState.volume - 0.05, { autoStart: true, showOsd: true });
          return;
        }
        if (e.key === "m" || e.key === "M") {
          e.preventDefault();
          wakeTvControls();
          toggleCastMute({ autoStart: true, showOsd: true });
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
