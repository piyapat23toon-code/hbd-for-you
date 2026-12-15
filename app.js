/**
 * Editorial Pink-White Birthday Scrapbook — Application Script
 * Pure Vanilla JavaScript (No frameworks, fast static load for GitHub Pages)
 */

(function () {
  "use strict";

  const CONFIG = window.BIRTHDAY_CONFIG || {};
  const STORAGE_KEY = "bd_scrapbook_photo_overrides_v1";

  // Visual scrapbook framing presets (organic editorial tilt & washi-tape angle)
  const POLAROID_TILTS = [-1.6, 1.35, -1.05, 1.65, -1.4, 1.1];
  const TAPE_ANGLES = [-2.4, 1.9, -1.3, 2.3, -1.8, 1.5];

  // State
  let photoOverrides = loadStoredOverrides(); // { [slotId]: { previewUrl, focal: 50 } }
  const sessionSourceImages = {}; // { [slotId]: HTMLImageElement } for lossless re-cropping & full-res export
  let lightboxIndex = 0;
  let toastTimer = null;

  // Music state
  let isMusicPlaying = false;
  let userPausedMusic = false;
  let usingMusicBoxFallback = false;
  let audioCtx = null;
  let musicBoxTimer = null;
  let musicBoxStep = 0;

  // Petals canvas state
  let petalsAnimId = null;
  let petals = [];

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  /* ========================================================================
     1. INITIALIZATION & CONTENT HYDRATION FROM config.js
     ======================================================================== */
  function init() {
    hydrateContent();
    applyAllPhotoOverrides();
    setupEnvelope();
    setupScrollReveal();
    setupLightbox();
    setupCake();
    setupMusicPlayer();
    setupPhotoEditor();
  }

  function hydrateContent() {
    if (CONFIG.pageTitle) {
      document.title = CONFIG.pageTitle;
    }

    // Envelope
    setText("envelope-issue", CONFIG.editorialIssue || "Special Edition");
    setText("envelope-peek-date", CONFIG.birthdayDate || "");
    setText("envelope-to-label", CONFIG.envelope?.toLabel || "ถึงเธอ,");
    setText("envelope-recipient", CONFIG.recipientName || "");
    setText("wax-seal-initial", CONFIG.envelope?.waxInitial || "H");
    setText("envelope-hint", CONFIG.envelope?.openHint || "แตะตราครั่งเพื่อเปิดซองจดหมาย");

    // Hero Banner
    const heroImg = $("hero-banner-img");
    if (heroImg && CONFIG.hero?.image) {
      heroImg.src = CONFIG.hero.image;
      if (CONFIG.hero.objectPosition) {
        heroImg.style.objectPosition = CONFIG.hero.objectPosition;
      }
    }
    setText("hero-issue", CONFIG.editorialIssue || "");
    setText("hero-date", CONFIG.birthdayDate || "");
    setText("hero-title-en", CONFIG.hero?.titleEn || "Happy Birthday");
    setText("hero-recipient-name", CONFIG.recipientName || "");
    setText("hero-subtitle-th", CONFIG.hero?.subtitleTh || "");

    // Letter
    setText("letter-kicker", CONFIG.letter?.sectionLabel || "01 — A Letter For You");
    setText("letter-date-stamp", CONFIG.birthdayDate || "");
    setText("letter-heading", CONFIG.letter?.salutation || "");
    renderLetterParagraphs($("letter-body"), CONFIG.letter?.body || "");

    const quoteEl = $("letter-quote");
    if (quoteEl) {
      const q = (CONFIG.letter?.highlightQuote || "").trim();
      if (q) {
        quoteEl.textContent = q;
        quoteEl.hidden = false;
      } else {
        quoteEl.hidden = true;
      }
    }

    setText("letter-closing-label", CONFIG.letter?.closingLabel || "ด้วยรัก,");
    setText("letter-sender", CONFIG.senderName || "");

    // Gallery
    setText("gallery-kicker", CONFIG.gallery?.sectionLabel || "02 — Little Moments");
    setText("gallery-heading", CONFIG.gallery?.title || "ความทรงจำที่อยากเก็บไว้");
    setText("gallery-subtitle", CONFIG.gallery?.subtitle || "");
    renderGallery();

    // Cake
    setText("cake-kicker", CONFIG.cake?.sectionLabel || "03 — Make A Wish");
    setText("cake-heading", CONFIG.cake?.title || "หลับตาแล้วอธิษฐานนะ");
    setText("cake-instruction", CONFIG.cake?.instruction || "");
    setText("blow-btn", CONFIG.cake?.blowButtonText || "เป่าเทียนอธิษฐาน");
    setText("wish-granted-title", CONFIG.cake?.wishGrantedTitle || "");
    setText("wish-granted-text", CONFIG.cake?.wishGrantedMessage || "");
    setText("relight-btn", CONFIG.cake?.relightButtonText || "จุดเทียนอีกครั้ง");

    // Music
    setText("music-label", CONFIG.music?.title || "Our Song");

    // Footer
    setText("footer-closing", CONFIG.footer?.closingText || "");
    setText("footer-colophon", CONFIG.footer?.colophon || "Handmade Digital Scrapbook");
    setText("footer-date", CONFIG.birthdayDate || "");
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  /**
   * Safely renders multi-paragraph letter text with preserved single line breaks.
   * Blank lines create new paragraphs; single newlines create <br>.
   */
  function renderLetterParagraphs(container, rawText) {
    if (!container) return;
    container.innerHTML = "";
    const normalized = String(rawText).replace(/\r\n/g, "\n").trim();
    if (!normalized) return;

    const paragraphs = normalized.split(/\n{2,}/);
    paragraphs.forEach((paraText) => {
      const p = document.createElement("p");
      const lines = paraText.split("\n");
      lines.forEach((line, idx) => {
        if (idx > 0) p.appendChild(document.createElement("br"));
        p.appendChild(document.createTextNode(line));
      });
      container.appendChild(p);
    });
  }

  function renderGallery() {
    const grid = $("polaroid-grid");
    const photos = CONFIG.gallery?.photos || [];
    if (!grid) return;
    grid.innerHTML = "";

    photos.forEach((photo, index) => {
      const card = document.createElement("figure");
      card.className = "polaroid-card reveal-item";
      card.setAttribute("role", "listitem");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", `ดูรูปภาพที่ ${index + 1}: ${photo.caption || ""}`);
      card.dataset.index = String(index);
      card.dataset.photoId = photo.id;

      const tilt = POLAROID_TILTS[index % POLAROID_TILTS.length];
      const tapeRot = TAPE_ANGLES[index % TAPE_ANGLES.length];
      card.style.setProperty("--tilt", `${tilt}deg`);
      card.style.setProperty("--tape-rot", `${tapeRot}deg`);

      const tape = document.createElement("span");
      tape.className = "washi-tape";
      tape.setAttribute("aria-hidden", "true");

      const imgWrap = document.createElement("div");
      imgWrap.className = "polaroid-image-wrap";

      const img = document.createElement("img");
      img.id = `gallery-img-${photo.id}`;
      img.src = getActivePhotoSrc(photo.id, photo.file);
      img.alt = photo.caption || `ความทรงจำที่ ${index + 1}`;
      img.loading = "lazy";
      img.width = 1200;
      img.height = 1500;
      imgWrap.appendChild(img);

      const figcaption = document.createElement("figcaption");
      figcaption.className = "polaroid-caption-area";

      const meta = document.createElement("div");
      meta.className = "polaroid-meta";
      const numSpan = document.createElement("span");
      numSpan.textContent = String(index + 1).padStart(2, "0");
      const dateSpan = document.createElement("span");
      dateSpan.textContent = photo.date || "";
      meta.appendChild(numSpan);
      meta.appendChild(dateSpan);

      const captionP = document.createElement("p");
      captionP.className = "polaroid-caption";
      captionP.textContent = photo.caption || "";

      figcaption.appendChild(meta);
      figcaption.appendChild(captionP);

      card.appendChild(tape);
      card.appendChild(imgWrap);
      card.appendChild(figcaption);

      card.addEventListener("click", () => openLightbox(index));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openLightbox(index);
        }
      });

      grid.appendChild(card);
    });
  }

  /* ========================================================================
     2. INTERACTIVE WAX-SEAL ENVELOPE
     ======================================================================== */
  function setupEnvelope() {
    const screen = $("envelope-screen");
    const trigger = $("envelope-trigger");
    const main = $("main-content");
    const replayBtn = $("replay-envelope-btn");
    if (!screen || !trigger || !main) return;

    let opening = false;

    const openEnvelope = () => {
      if (opening) return;
      opening = true;
      trigger.classList.add("is-opening");

      // Automatically start the birthday song on the user's envelope tap
      if (!isMusicPlaying && !userPausedMusic && CONFIG.music?.enabled !== false) {
        startBackgroundMusic({ fromEnvelope: true });
      }

      window.setTimeout(() => {
        screen.classList.add("is-hidden");
        document.body.classList.remove("envelope-locked");
        main.classList.add("is-visible");
        main.setAttribute("aria-hidden", "false");
        revealVisibleElements();
      }, 950);
    };

    trigger.addEventListener("click", openEnvelope);
    trigger.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openEnvelope();
      }
    });

    if (replayBtn) {
      replayBtn.addEventListener("click", () => {
        opening = false;
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.setTimeout(() => {
          trigger.classList.remove("is-opening");
          screen.classList.remove("is-hidden");
          document.body.classList.add("envelope-locked");
          main.setAttribute("aria-hidden", "true");
        }, 380);
      });
    }
  }

  /* ========================================================================
     3. SMOOTH SCROLL REVEAL
     ======================================================================== */
  let revealObserver = null;

  function setupScrollReveal() {
    const items = document.querySelectorAll(".reveal-item");
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-revealed"));
      return;
    }

    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" }
    );

    items.forEach((el) => revealObserver.observe(el));
  }

  function revealVisibleElements() {
    document.querySelectorAll(".reveal-item").forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        el.classList.add("is-revealed");
        if (revealObserver) revealObserver.unobserve(el);
      }
    });
  }

  /* ========================================================================
     4. CLEAN LIGHTBOX
     ======================================================================== */
  function setupLightbox() {
    const lightbox = $("lightbox");
    const closeBtn = $("lightbox-close");
    const prevBtn = $("lightbox-prev");
    const nextBtn = $("lightbox-next");
    if (!lightbox) return;

    closeBtn?.addEventListener("click", closeLightbox);
    prevBtn?.addEventListener("click", () => stepLightbox(-1));
    nextBtn?.addEventListener("click", () => stepLightbox(1));

    lightbox.querySelectorAll("[data-close-lightbox]").forEach((el) => {
      el.addEventListener("click", closeLightbox);
    });

    document.addEventListener("keydown", (e) => {
      if (lightbox.hidden) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    });
  }

  function openLightbox(index) {
    const photos = CONFIG.gallery?.photos || [];
    if (!photos.length) return;
    lightboxIndex = (index + photos.length) % photos.length;
    updateLightboxView();

    const lightbox = $("lightbox");
    lightbox.hidden = false;
    document.body.classList.add("modal-open");
    $("lightbox-close")?.focus();
  }

  function closeLightbox() {
    const lightbox = $("lightbox");
    if (!lightbox) return;
    lightbox.hidden = true;
    document.body.classList.remove("modal-open");
  }

  function stepLightbox(delta) {
    const photos = CONFIG.gallery?.photos || [];
    if (!photos.length) return;
    lightboxIndex = (lightboxIndex + delta + photos.length) % photos.length;
    updateLightboxView();
  }

  function updateLightboxView() {
    const photos = CONFIG.gallery?.photos || [];
    const photo = photos[lightboxIndex];
    if (!photo) return;

    const img = $("lightbox-img");
    if (img) {
      img.src = getActivePhotoSrc(photo.id, photo.file);
      img.alt = photo.caption || "";
    }
    setText("lightbox-date", photo.date || `Memory ${String(lightboxIndex + 1).padStart(2, "0")}`);
    setText("lightbox-caption", photo.caption || "");

    const noteEl = $("lightbox-note");
    if (noteEl) {
      noteEl.textContent = photo.note || "";
      noteEl.hidden = !photo.note;
    }
  }

  /* ========================================================================
     5. INTERACTIVE BIRTHDAY CAKE & SOFT ROSE PETALS
     ======================================================================== */
  function setupCake() {
    const cakeStage = document.querySelector(".cake-stage");
    const cakeBtn = $("cake-interactive");
    const blowBtn = $("blow-btn");
    const relightBtn = $("relight-btn");
    const wishMsg = $("wish-message");

    if (!cakeStage || !cakeBtn || !blowBtn) return;

    const blowCandles = () => {
      if (cakeStage.classList.contains("is-blown")) return;
      cakeStage.classList.add("is-blown");
      cakeBtn.setAttribute("aria-label", "เทียนวันเกิดดับแล้ว");
      if (wishMsg) wishMsg.hidden = false;
      launchSoftPetals();
    };

    const relightCandles = () => {
      cakeStage.classList.remove("is-blown");
      cakeBtn.setAttribute("aria-label", "เป่าเทียนวันเกิด");
      if (wishMsg) wishMsg.hidden = true;
    };

    cakeBtn.addEventListener("click", blowCandles);
    blowBtn.addEventListener("click", blowCandles);
    relightBtn?.addEventListener("click", relightCandles);
  }

  function launchSoftPetals() {
    const canvas = $("petals-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const palette = [
      "rgba(247, 214, 224, 0.85)",
      "rgba(235, 179, 194, 0.78)",
      "rgba(252, 232, 238, 0.9)",
      "rgba(226, 149, 167, 0.65)",
      "rgba(255, 245, 248, 0.88)",
    ];

    // Spawn 52 delicate rose petals across the upper sky
    const count = Math.min(56, Math.max(32, Math.floor(window.innerWidth / 22)));
    for (let i = 0; i < count; i++) {
      petals.push({
        x: Math.random() * window.innerWidth,
        y: -20 - Math.random() * (window.innerHeight * 0.55),
        size: 6 + Math.random() * 8,
        speedY: 0.75 + Math.random() * 1.15,
        swayAmp: 0.5 + Math.random() * 1.1,
        swayFreq: 0.012 + Math.random() * 0.018,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.032,
        tilt: Math.random() * Math.PI,
        tiltSpeed: 0.02 + Math.random() * 0.025,
        color: palette[i % palette.length],
        opacity: 0.75 + Math.random() * 0.25,
      });
    }

    if (petalsAnimId) return;

    const renderFrame = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        p.phase += p.swayFreq;
        p.y += p.speedY;
        p.x += Math.sin(p.phase) * p.swayAmp;
        p.rot += p.rotSpeed;
        p.tilt += p.tiltSpeed;

        // Soft fade out near bottom
        const fadeStart = window.innerHeight * 0.78;
        let alpha = p.opacity;
        if (p.y > fadeStart) {
          alpha *= Math.max(0, 1 - (p.y - fadeStart) / (window.innerHeight * 0.24));
        }

        if (p.y > window.innerHeight + 30 || alpha <= 0.01) {
          petals.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.tilt)));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        // Organic rose-petal bezier silhouette
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * 0.95, -s * 0.65, s * 0.9, s * 0.65, 0, s);
        ctx.bezierCurveTo(-s * 0.9, s * 0.65, -s * 0.95, -s * 0.65, 0, -s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (petals.length > 0) {
        petalsAnimId = window.requestAnimationFrame(renderFrame);
      } else {
        petalsAnimId = null;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    petalsAnimId = window.requestAnimationFrame(renderFrame);
  }

  /* ========================================================================
     6. MINIMAL MUSIC PLAYER (music/bgm.mp3 + Gentle Music-Box Fallback)
     ======================================================================== */
  function setupMusicPlayer() {
    const toggleBtn = $("music-toggle");
    const audio = $("bgm-audio");
    if (!toggleBtn || !audio) return;

    if (CONFIG.music?.enabled === false) {
      toggleBtn.hidden = true;
      return;
    }

    if (CONFIG.music?.file) {
      audio.src = CONFIG.music.file;
      audio.volume = 0.55;
      audio.load();
    }

    audio.addEventListener("error", () => {
      usingMusicBoxFallback = true;
    });

    audio.addEventListener("play", () => {
      isMusicPlaying = true;
      updateMusicUI(toggleBtn, true);
    });

    audio.addEventListener("pause", () => {
      if (!musicBoxTimer) {
        isMusicPlaying = false;
        updateMusicUI(toggleBtn, false);
      }
    });

    toggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isMusicPlaying) {
        userPausedMusic = true;
        stopMusic(audio, toggleBtn);
        return;
      }
      userPausedMusic = false;
      startBackgroundMusic({ fromEnvelope: false });
    });

    // Attempt immediate autoplay on page load (works on browsers that allow it)
    if (CONFIG.music?.file) {
      startBackgroundMusic({ fromAutoplay: true });
    }

    // Fallback unlock for mobile/desktop browsers that block unmuted autoplay until first touch/click
    const unlockEvents = ["pointerdown", "touchstart", "click", "keydown"];
    const removeUnlockListeners = () => {
      unlockEvents.forEach((evt) => document.removeEventListener(evt, handleFirstGesture, true));
    };

    const handleFirstGesture = (e) => {
      if (e.target && toggleBtn.contains(e.target)) {
        removeUnlockListeners();
        return;
      }
      if (isMusicPlaying || userPausedMusic || usingMusicBoxFallback) {
        removeUnlockListeners();
        return;
      }
      startBackgroundMusic({ fromEnvelope: true }).then((started) => {
        if (started || isMusicPlaying || userPausedMusic) {
          removeUnlockListeners();
        }
      });
    };

    unlockEvents.forEach((evt) => {
      document.addEventListener(evt, handleFirstGesture, { capture: true, passive: true });
    });
  }

  async function startBackgroundMusic({ fromEnvelope = false, fromAutoplay = false } = {}) {
    const toggleBtn = $("music-toggle");
    const audio = $("bgm-audio");
    if (!toggleBtn || !audio || CONFIG.music?.enabled === false) return false;

    // First try playing user's music file (music/bgm.mp3)
    if (CONFIG.music?.file && !usingMusicBoxFallback) {
      try {
        if (!audio.src) {
          audio.src = CONFIG.music.file;
          audio.load();
        }
        await audio.play();
        isMusicPlaying = true;
        updateMusicUI(toggleBtn, true);
        return true;
      } catch (err) {
        // Autoplay restriction or transient abort: keep MP3 ready without switching to music box
        if (err && (err.name === "NotAllowedError" || err.name === "AbortError")) {
          if (!fromEnvelope && !fromAutoplay) {
            showToast("แตะปุ่มเพลงอีกครั้งเพื่อเริ่มเล่นเพลง");
          }
          return false;
        }
        // Only fall back to music box if the audio file truly failed to load / is unsupported
        if (audio.error || (err && err.name === "NotSupportedError")) {
          usingMusicBoxFallback = true;
        } else {
          return false;
        }
      }
    }

    if (!fromEnvelope && !fromAutoplay) {
      startMusicBoxFallback(toggleBtn);
      return true;
    }
    return false;
  }

  function stopMusic(audio, toggleBtn) {
    isMusicPlaying = false;
    audio.pause();
    stopMusicBoxFallback();
    updateMusicUI(toggleBtn, false);
  }

  function updateMusicUI(toggleBtn, playing) {
    toggleBtn.classList.toggle("is-playing", playing);
    toggleBtn.setAttribute("aria-pressed", String(playing));
  }

  // Gentle synthesized music-box rendition of "Happy Birthday" when bgm.mp3 is not added yet
  function startMusicBoxFallback(toggleBtn) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      showToast("วางไฟล์เพลงที่ music/bgm.mp3 เพื่อเปิดเพลงพื้นหลัง");
      return;
    }
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") audioCtx.resume();

    // Frequency table (Hz) in warm F-major music-box register
    const N = {
      C5: 523.25,
      D5: 587.33,
      E5: 659.25,
      F5: 698.46,
      G5: 783.99,
      A5: 880.0,
      Bb5: 932.33,
      C6: 1046.5,
      R: 0,
    };

    // [freq, beats]
    const melody = [
      [N.C5, 0.75], [N.C5, 0.25], [N.D5, 1], [N.C5, 1], [N.F5, 1], [N.E5, 2],
      [N.C5, 0.75], [N.C5, 0.25], [N.D5, 1], [N.C5, 1], [N.G5, 1], [N.F5, 2],
      [N.C5, 0.75], [N.C5, 0.25], [N.C6, 1], [N.A5, 1], [N.F5, 1], [N.E5, 1], [N.D5, 1.5], [N.R, 0.5],
      [N.Bb5, 0.75], [N.Bb5, 0.25], [N.A5, 1], [N.F5, 1], [N.G5, 1], [N.F5, 2.5], [N.R, 1],
    ];

    const beatMs = 470;
    isMusicPlaying = true;
    musicBoxStep = 0;
    updateMusicUI(toggleBtn, true);
    showToast("กำลังเล่นเสียงกล่องดนตรี (สามารถวางไฟล์ music/bgm.mp3 เพื่อใช้เพลงของคุณเอง)");

    const scheduleNext = () => {
      if (!isMusicPlaying) return;
      const [freq, beats] = melody[musicBoxStep % melody.length];
      if (freq > 0) playChimeNote(freq, beats * (beatMs / 1000));
      musicBoxStep++;
      musicBoxTimer = window.setTimeout(scheduleNext, beats * beatMs);
    };

    scheduleNext();
  }

  function playChimeNote(freq, durationSec) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const overtone = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const overGain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.7, durationSec * 1.45));

    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.linearRampToValueAtTime(0.012, now + 0.01);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    overtone.connect(overGain);
    gain.connect(audioCtx.destination);
    overGain.connect(audioCtx.destination);

    osc.start(now);
    overtone.start(now);
    const stopAt = now + Math.max(0.85, durationSec * 1.5);
    osc.stop(stopAt);
    overtone.stop(stopAt);
  }

  function stopMusicBoxFallback() {
    if (musicBoxTimer) {
      window.clearTimeout(musicBoxTimer);
      musicBoxTimer = null;
    }
  }

  /* ========================================================================
     7. LIVE PHOTO UPLOADER, SMART CROPPER & EXPORT (FileReader + LocalStorage)
     ======================================================================== */
  function getPhotoSlots() {
    const slots = [
      {
        id: "banner",
        label: "แบนเนอร์หลัก (Hero Banner)",
        filename: "banner.jpg",
        defaultSrc: CONFIG.hero?.image || "images/banner.jpg",
        width: 2000,
        height: 900,
        previewMaxW: 1200,
        isBanner: true,
      },
    ];

    (CONFIG.gallery?.photos || []).forEach((photo, idx) => {
      slots.push({
        id: photo.id,
        label: `รูปความทรงจำที่ ${idx + 1}`,
        filename: `${photo.id}.jpg`,
        defaultSrc: photo.file,
        width: 1200,
        height: 1500,
        previewMaxW: 720,
        isBanner: false,
      });
    });

    return slots;
  }

  function setupPhotoEditor() {
    const editorBtn = $("photo-editor-toggle");
    const drawer = $("photo-drawer");
    const closeBtn = $("drawer-close");
    const hideBtn = $("hide-editor-btn");
    const resetAllBtn = $("reset-all-photos-btn");
    if (!editorBtn || !drawer) return;

    // Determine visibility via URL override (?edit=1 / ?view=gift) or config.js
    const params = new URLSearchParams(window.location.search);
    let visible = CONFIG.showPhotoEditor !== false;
    if (params.get("edit") === "1") visible = true;
    if (params.get("edit") === "0" || params.get("view") === "gift") visible = false;

    editorBtn.hidden = !visible;

    const openDrawer = () => {
      renderPhotoEditorSlots();
      drawer.hidden = false;
      document.body.classList.add("modal-open");
    };

    const closeDrawer = () => {
      drawer.hidden = true;
      document.body.classList.remove("modal-open");
    };

    editorBtn.addEventListener("click", openDrawer);
    closeBtn?.addEventListener("click", closeDrawer);
    drawer.querySelectorAll("[data-close-drawer]").forEach((el) => {
      el.addEventListener("click", closeDrawer);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !drawer.hidden) closeDrawer();
    });

    hideBtn?.addEventListener("click", () => {
      closeDrawer();
      editorBtn.hidden = true;
      showToast("ซ่อนปุ่มจัดการรูปภาพแล้ว (รีเฟรชพร้อม ?edit=1 เพื่อเปิดกลับมาได้เสมอ)");
    });

    resetAllBtn?.addEventListener("click", () => {
      photoOverrides = {};
      Object.keys(sessionSourceImages).forEach((k) => delete sessionSourceImages[k]);
      saveStoredOverrides();
      applyAllPhotoOverrides();
      renderPhotoEditorSlots();
      showToast("รีเซ็ตรูปภาพทั้งหมดกลับเป็นไฟล์ต้นฉบับในโฟลเดอร์ images/ แล้ว");
    });
  }

  function renderPhotoEditorSlots() {
    const container = $("photo-slots-list");
    if (!container) return;
    container.innerHTML = "";

    const slots = getPhotoSlots();
    slots.forEach((slot) => {
      const override = photoOverrides[slot.id];
      const currentSrc = getActivePhotoSrc(slot.id, slot.defaultSrc);
      const focal = override?.focal ?? 50;
      const hasCustom = Boolean(override?.previewUrl);

      const card = document.createElement("div");
      card.className = "photo-slot-card";

      const top = document.createElement("div");
      top.className = "slot-top";

      const thumb = document.createElement("img");
      thumb.className = `slot-thumb${slot.isBanner ? " is-banner" : ""}`;
      thumb.src = currentSrc;
      thumb.alt = slot.label;

      const info = document.createElement("div");
      info.className = "slot-info";

      const title = document.createElement("p");
      title.className = "slot-name";
      title.textContent = slot.label;

      const spec = document.createElement("p");
      spec.className = "slot-spec";
      spec.textContent = `images/${slot.filename} · ${slot.width} × ${slot.height} px`;

      info.appendChild(title);
      info.appendChild(spec);

      if (hasCustom) {
        const badge = document.createElement("span");
        badge.className = "slot-status";
        badge.textContent = "กำลังแสดงรูปที่อัปโหลดใหม่";
        info.appendChild(badge);
      }

      top.appendChild(thumb);
      top.appendChild(info);
      card.appendChild(top);

      // Focal point slider when user has uploaded a source image in this session
      if (sessionSourceImages[slot.id]) {
        const cropRow = document.createElement("label");
        cropRow.className = "slot-crop-control";

        const cropText = document.createElement("span");
        cropText.textContent = "เลื่อนตำแหน่งครอป";

        const slider = document.createElement("input");
        slider.type = "range";
        slider.min = "0";
        slider.max = "100";
        slider.value = String(focal);
        slider.addEventListener("input", () => {
          const val = Number(slider.value);
          applyCropFromSessionImage(slot, val, thumb);
        });

        cropRow.appendChild(cropText);
        cropRow.appendChild(slider);
        card.appendChild(cropRow);
      }

      // Hidden file input
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/*";
      fileInput.hidden = true;
      fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        handlePhotoFileSelected(slot, file);
        fileInput.value = "";
      });

      // Actions
      const actions = document.createElement("div");
      actions.className = "slot-actions";

      const uploadBtn = document.createElement("button");
      uploadBtn.type = "button";
      uploadBtn.className = "drawer-btn primary";
      uploadBtn.textContent = hasCustom ? "เปลี่ยนรูปใหม่" : "เลือกรูปจากเครื่อง";
      uploadBtn.addEventListener("click", () => fileInput.click());

      const downloadBtn = document.createElement("button");
      downloadBtn.type = "button";
      downloadBtn.className = "drawer-btn";
      downloadBtn.textContent = `ดาวน์โหลด ${slot.filename}`;
      downloadBtn.disabled = !hasCustom;
      downloadBtn.addEventListener("click", () => downloadCroppedSlot(slot));

      actions.appendChild(uploadBtn);
      actions.appendChild(downloadBtn);

      if (hasCustom) {
        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "drawer-btn subtle";
        resetBtn.textContent = "รีเซ็ต";
        resetBtn.addEventListener("click", () => {
          delete photoOverrides[slot.id];
          delete sessionSourceImages[slot.id];
          saveStoredOverrides();
          applySlotImageToPage(slot.id, slot.defaultSrc);
          renderPhotoEditorSlots();
          showToast(`รีเซ็ต ${slot.filename} เรียบร้อยแล้ว`);
        });
        actions.appendChild(resetBtn);
      }

      card.appendChild(fileInput);
      card.appendChild(actions);
      container.appendChild(card);
    });
  }

  function handlePhotoFileSelected(slot, file) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        sessionSourceImages[slot.id] = img;
        const previewUrl = renderCroppedDataUrl(img, slot.width, slot.height, 50, slot.previewMaxW, 0.82);
        photoOverrides[slot.id] = { previewUrl, focal: 50 };
        saveStoredOverrides();
        applySlotImageToPage(slot.id, previewUrl);
        renderPhotoEditorSlots();
        showToast(`อัปเดต ${slot.label} แล้ว — กดดาวน์โหลดเพื่อนำไปวางใน images/ ได้เลย`);
      };
      img.onerror = () => showToast("ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาลองไฟล์ JPG หรือ PNG");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function applyCropFromSessionImage(slot, focalPercent, thumbEl) {
    const img = sessionSourceImages[slot.id];
    if (!img) return;
    const previewUrl = renderCroppedDataUrl(img, slot.width, slot.height, focalPercent, slot.previewMaxW, 0.82);
    photoOverrides[slot.id] = { previewUrl, focal: focalPercent };
    saveStoredOverrides();
    applySlotImageToPage(slot.id, previewUrl);
    if (thumbEl) thumbEl.src = previewUrl;
  }

  /**
   * Smart cover-crop onto an offscreen canvas with exact target aspect ratio.
   * focalPercent (0..100) shifts the crop window along the overflow axis.
   */
  function renderCroppedCanvas(img, targetW, targetH, focalPercent, maxOutW) {
    const scaleDown = maxOutW && targetW > maxOutW ? maxOutW / targetW : 1;
    const outW = Math.round(targetW * scaleDown);
    const outH = Math.round(targetH * scaleDown);

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const targetRatio = targetW / targetH;
    const t = Math.max(0, Math.min(1, focalPercent / 100));

    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (imgRatio > targetRatio) {
      // Source is wider -> crop horizontally
      sw = img.naturalHeight * targetRatio;
      sx = (img.naturalWidth - sw) * t;
    } else {
      // Source is taller -> crop vertically
      sh = img.naturalWidth / targetRatio;
      sy = (img.naturalHeight - sh) * t;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
    return canvas;
  }

  function renderCroppedDataUrl(img, targetW, targetH, focalPercent, maxOutW, quality) {
    const canvas = renderCroppedCanvas(img, targetW, targetH, focalPercent, maxOutW);
    return canvas.toDataURL("image/jpeg", quality);
  }

  function downloadCroppedSlot(slot) {
    const override = photoOverrides[slot.id];
    const focal = override?.focal ?? 50;
    const sourceImg = sessionSourceImages[slot.id];

    const triggerDownload = (canvas) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = slot.filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          showToast(`ดาวน์โหลด ${slot.filename} (${slot.width}×${slot.height} px) เรียบร้อยแล้ว`);
        },
        "image/jpeg",
        0.92
      );
    };

    if (sourceImg) {
      const fullCanvas = renderCroppedCanvas(sourceImg, slot.width, slot.height, focal, null);
      triggerDownload(fullCanvas);
      return;
    }

    if (override?.previewUrl) {
      const fallbackImg = new Image();
      fallbackImg.onload = () => {
        const fullCanvas = renderCroppedCanvas(fallbackImg, slot.width, slot.height, 50, null);
        triggerDownload(fullCanvas);
      };
      fallbackImg.src = override.previewUrl;
    }
  }

  function getActivePhotoSrc(slotId, defaultSrc) {
    return photoOverrides[slotId]?.previewUrl || defaultSrc;
  }

  function applySlotImageToPage(slotId, src) {
    if (slotId === "banner") {
      const heroImg = $("hero-banner-img");
      if (heroImg) heroImg.src = src;
      return;
    }
    const el = $(`gallery-img-${slotId}`);
    if (el) el.src = src;
  }

  function applyAllPhotoOverrides() {
    const slots = getPhotoSlots();
    slots.forEach((slot) => {
      applySlotImageToPage(slot.id, getActivePhotoSrc(slot.id, slot.defaultSrc));
    });
  }

  function loadStoredOverrides() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_err) {
      return {};
    }
  }

  function saveStoredOverrides() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(photoOverrides));
    } catch (_err) {
      showToast("พื้นที่จัดเก็บพรีวิวในเบราว์เซอร์เต็ม แต่คุณยังสามารถดาวน์โหลดรูปที่ครอปแล้วไปวางใน images/ ได้ตามปกติ");
    }
  }

  /* ========================================================================
     8. SUBTLE TOAST FEEDBACK
     ======================================================================== */
  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 3600);
  }

  // Boot
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
