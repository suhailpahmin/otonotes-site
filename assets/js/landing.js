(function () {
  var root = document.documentElement;
  var langButtons = document.querySelectorAll('.lang button');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var currentLang = 'en';

  /* =========================================================
     0. SUBTLE HEADER SCROLL PROGRESS
     ========================================================= */
  var scrollBar = document.querySelector('.scroll-progress');
  if (scrollBar && !reduceMotion) {
    var scrollTicking = false;
    function updateScrollProgress() {
      scrollTicking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      scrollBar.style.setProperty('--scroll-p', p.toFixed(4));
    }
    window.addEventListener('scroll', function () {
      if (!scrollTicking) {
        scrollTicking = true;
        window.requestAnimationFrame(updateScrollProgress);
      }
    }, { passive: true });
    updateScrollProgress();
  }

  /* =========================================================
     1. BILINGUAL (EN / BM) SWITCHER
     ========================================================= */
  function setLang(lang) {
    currentLang = lang === 'ms' ? 'ms' : 'en';
    root.lang = currentLang;
    langButtons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.set === currentLang));
    });
    document.querySelectorAll('img[data-alt-en][data-alt-ms]').forEach(function (img) {
      img.alt = currentLang === 'ms' ? img.dataset.altMs : img.dataset.altEn;
    });
    renderTemplate(activeTemplateKey, false);
    renderAskOto(activeAskKey, false);
    try {
      localStorage.setItem('lang', currentLang);
    } catch (e) {}
  }

  langButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setLang(btn.dataset.set);
    });
  });

  /* =========================================================
     2. HERO 3D TILT, MODE SWITCHER, TIMER & 2D WAVEFORM CANVAS
     ========================================================= */
  var heroStage = document.getElementById('hero-3d-stage');
  var heroCaptions = document.getElementById('hero-captions');
  var heroModeBtns = document.querySelectorAll('[data-hero-mode]');
  var heroMode = 'private';

  heroModeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var nextMode = btn.dataset.heroMode === 'accurate' ? 'accurate' : 'private';
      if (nextMode === heroMode) return;
      heroMode = nextMode;
      heroModeBtns.forEach(function (b) {
        var active = b.dataset.heroMode === heroMode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (heroCaptions && !reduceMotion) {
        heroCaptions.classList.add('is-swapping');
        window.setTimeout(function () {
          if (heroStage) heroStage.dataset.mode = heroMode;
          heroCaptions.classList.remove('is-swapping');
        }, 120);
      } else if (heroStage) {
        heroStage.dataset.mode = heroMode;
      }
    });
  });

  var timerEl = document.getElementById('hero-timer');
  if (timerEl && !reduceMotion) {
    var secs = 24;
    window.setInterval(function () {
      secs = (secs + 1) % 3600;
      var m = String(Math.floor(secs / 60)).padStart(2, '0');
      var s = String(secs % 60).padStart(2, '0');
      timerEl.textContent = m + ':' + s;
    }, 1000);
  }

  if (heroStage && !reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    var heroParent = heroStage.parentElement;
    heroParent.addEventListener('pointermove', function (e) {
      var rect = heroParent.getBoundingClientRect();
      var nx = (e.clientX - rect.left) / rect.width - 0.5;
      var ny = (e.clientY - rect.top) / rect.height - 0.5;
      heroStage.style.setProperty('--ry', (nx * 10).toFixed(2) + 'deg');
      heroStage.style.setProperty('--rx', (-ny * 8).toFixed(2) + 'deg');
    });
    heroParent.addEventListener('pointerleave', function () {
      heroStage.style.setProperty('--ry', '-4deg');
      heroStage.style.setProperty('--rx', '2deg');
    });
  }

  if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('[data-tilt-card]').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
        card.style.setProperty('--my', (e.clientY - rect.top) + 'px');
      });
    });
  }

  /* Lightweight 2D acoustic wave canvas (~30fps, deferred after first paint) */
  var canvas = document.getElementById('hero-wave-canvas');
  if (canvas && !reduceMotion) {
    var ctx = canvas.getContext('2d');
    var wavePhase = 0;
    var waveActive = true;
    var lastFrame = 0;

    function drawWave(ts) {
      if (!ctx || !waveActive) return;
      if (ts - lastFrame >= 32) {
        lastFrame = ts;
        var w = canvas.width;
        var h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        var mid = h / 2;
        var palette = heroMode === 'accurate'
          ? ['rgba(240,90,96,0.92)', 'rgba(159,216,200,0.72)', 'rgba(169,200,245,0.68)']
          : ['rgba(159,216,200,0.86)', 'rgba(240,90,96,0.78)', 'rgba(244,239,230,0.36)'];

        for (var l = 0; l < 3; l++) {
          ctx.beginPath();
          ctx.strokeStyle = palette[l];
          ctx.lineWidth = l === 0 ? 2.4 : 1.5;
          for (var x = 0; x <= w; x += 6) {
            var norm = x / w;
            var env = Math.sin(norm * Math.PI);
            var freq = 0.022 + l * 0.011;
            var amp = (15 - l * 3.5) * env * (0.72 + 0.28 * Math.sin(wavePhase * 0.7 + l));
            var y = mid + Math.sin(x * freq - wavePhase * (1.2 + l * 0.35)) * amp;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        var barCount = 25;
        var gap = w / (barCount + 1);
        for (var i = 1; i <= barCount; i++) {
          var bx = i * gap;
          var bNorm = i / (barCount + 1);
          var bEnv = Math.sin(bNorm * Math.PI);
          var bh = (6 + Math.abs(Math.sin(wavePhase * 1.6 + i * 0.55)) * 28) * bEnv;
          ctx.fillStyle = i % 5 === 0 ? 'rgba(240,90,96,0.85)' : 'rgba(244,239,230,0.22)';
          ctx.fillRect(bx - 1.5, mid - bh / 2, 3, bh);
        }

        wavePhase += 0.08;
      }
      window.requestAnimationFrame(drawWave);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      var waveObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var wasActive = waveActive;
          waveActive = entry.isIntersecting;
          if (waveActive && !wasActive) {
            window.requestAnimationFrame(drawWave);
          }
        });
      });
      waveObs.observe(canvas);
    }

    window.setTimeout(function () {
      if (waveActive) window.requestAnimationFrame(drawWave);
    }, 180);
  }

  /* =========================================================
     3. INTERACTIVE SUMMARY STYLES SWITCHER (4 free + 4 Pro) (EN + BM)
     ========================================================= */
  var templateData = {
    minutes: {
      en: { title: 'Minutes', sections: [
          { h: 'Decisions', t: 'Launch checklist locked.' },
          { h: 'Action Items', l: ['Aisyah sends the final deck by Wednesday'] }
        ] },
      ms: { title: 'Minit', sections: [
          { h: 'Decisions', t: 'Senarai semak pelancaran dimuktamadkan.' },
          { h: 'Action Items', l: ['Aisyah hantar dek akhir sebelum Rabu'] }
        ] }
    },
    summary: {
      en: { title: 'Summary', sections: [
          { h: 'Overview', t: 'The team agreed the launch plan and who owns each part.' }
        ] },
      ms: { title: 'Ringkasan', sections: [
          { h: 'Overview', t: 'Pasukan bersetuju dengan pelan pelancaran dan siapa pegang setiap bahagian.' }
        ] }
    },
    actions: {
      en: { title: 'Actions', sections: [
          { h: 'Action Items', l: ['Aisyah: final deck by Wednesday', 'Daniel: report tomorrow'] }
        ] },
      ms: { title: 'Tindakan', sections: [
          { h: 'Action Items', l: ['Aisyah: dek akhir sebelum Rabu', 'Daniel: laporan esok'] }
        ] }
    },
    minitbm: {
      en: { title: 'Minit BM', sections: [
          { h: 'Keputusan', t: 'Tarikh pelancaran dipersetujui.' },
          { h: 'Tindakan', l: ['Daniel kongsi laporan esok'] }
        ] },
      ms: { title: 'Minit BM', sections: [
          { h: 'Keputusan', t: 'Tarikh pelancaran dipersetujui.' },
          { h: 'Tindakan', l: ['Daniel kongsi laporan esok'] }
        ] }
    },
    study: {
      en: { title: 'Study', sections: [
          { h: 'Core Concepts', l: ['Supply and demand'] },
          { h: 'Review Questions', l: ['What moves the price?'] }
        ] },
      ms: { title: 'Kajian', sections: [
          { h: 'Core Concepts', l: ['Permintaan dan penawaran'] },
          { h: 'Review Questions', l: ['Apa yang mengubah harga?'] }
        ] }
    },
    sales: {
      en: { title: 'Sales Call', sections: [
          { h: 'Client Needs & Objections', l: ['A shorter report'] },
          { h: 'Action Items', l: ['Send a sample on Monday'] }
        ] },
      ms: { title: 'Panggilan Jualan', sections: [
          { h: 'Client Needs & Objections', l: ['Laporan lebih ringkas'] },
          { h: 'Action Items', l: ['Hantar sampel pada Isnin'] }
        ] }
    },
    interview: {
      en: { title: 'Interview', sections: [
          { h: 'Candidate Highlights', l: ['Clear examples'] },
          { h: 'Action Items', l: ['Check references'] }
        ] },
      ms: { title: 'Temu Duga', sections: [
          { h: 'Candidate Highlights', l: ['Contoh yang jelas'] },
          { h: 'Action Items', l: ['Semak rujukan'] }
        ] }
    },
    oneonone: {
      en: { title: '1-on-1', sections: [
          { h: 'Wins & Blockers', l: ['Workload this month'] },
          { h: 'Action Items', l: ['Review on Friday'] }
        ] },
      ms: { title: '1-ke-1', sections: [
          { h: 'Wins & Blockers', l: ['Beban kerja bulan ini'] },
          { h: 'Action Items', l: ['Semak pada Jumaat'] }
        ] }
    }
  };

  var activeTemplateKey = 'minutes';
  var tplCard = document.getElementById('live-template-card');
  var tplTitleEl = document.getElementById('tpl-card-title');
  var tplSectionsEl = document.getElementById('tpl-sections');
  var tplChips = document.querySelectorAll('.tpl-chip');

  function renderTemplate(key, animate) {
    var entry = templateData[key] && templateData[key][currentLang];
    if (!entry || !tplCard || !tplTitleEl || !tplSectionsEl) return;
    activeTemplateKey = key;

    function updateDom() {
      tplTitleEl.textContent = entry.title;
      tplSectionsEl.innerHTML = '';

      entry.sections.forEach(function (section) {
        var sec = document.createElement('div');
        sec.className = 'tpl-sec';
        var h = document.createElement('h4');
        h.textContent = section.h;
        sec.appendChild(h);
        if (section.t) {
          var p = document.createElement('p');
          p.textContent = section.t;
          sec.appendChild(p);
        }
        if (section.l) {
          var ul = document.createElement('ul');
          section.l.forEach(function (item) {
            var li = document.createElement('li');
            li.textContent = item;
            ul.appendChild(li);
          });
          sec.appendChild(ul);
        }
        tplSectionsEl.appendChild(sec);
      });
    }

    if (animate && !reduceMotion) {
      tplCard.classList.add('is-swapping');
      window.setTimeout(function () {
        updateDom();
        tplCard.classList.remove('is-swapping');
      }, 150);
    } else {
      updateDom();
    }
  }

  tplChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var key = chip.dataset.tpl;
      tplChips.forEach(function (c) {
        var active = c === chip;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-pressed', String(active));
      });
      renderTemplate(key, true);
    });
  });

  /* =========================================================
     4. LIVE MULTILINGUAL FLOW + TRANSLATED SUBTITLES TOGGLE
     ========================================================= */
  var meetingPanel = document.getElementById('meeting-flow-panel');
  var replayBtn = document.getElementById('replay-meeting-btn');
  var subtitleToggle = document.getElementById('subtitle-toggle-btn');
  var meetingTimers = [];

  if (subtitleToggle && meetingPanel) {
    subtitleToggle.addEventListener('click', function () {
      var isOn = subtitleToggle.getAttribute('aria-pressed') === 'true';
      subtitleToggle.setAttribute('aria-pressed', String(!isOn));
      meetingPanel.classList.toggle('show-translations', !isOn);
    });
  }

  function playMeetingFlow() {
    if (!meetingPanel || reduceMotion || window.innerWidth <= 960) return;
    meetingTimers.forEach(function (t) { window.clearTimeout(t); });
    meetingTimers = [];

    var bubbles = meetingPanel.querySelectorAll('.caption-bubble');
    var minutesCard = meetingPanel.querySelector('.minutes-card');
    meetingPanel.classList.add('is-playing');
    bubbles.forEach(function (b) { b.classList.remove('is-shown'); });
    if (minutesCard) minutesCard.classList.remove('is-shown');

    bubbles.forEach(function (b, idx) {
      meetingTimers.push(window.setTimeout(function () {
        b.classList.add('is-shown');
      }, 140 + idx * 240));
    });

    if (minutesCard) {
      meetingTimers.push(window.setTimeout(function () {
        minutesCard.classList.add('is-shown');
      }, 140 + bubbles.length * 240 + 180));
    }
  }

  if (replayBtn) {
    replayBtn.addEventListener('click', playMeetingFlow);
  }

  /* =========================================================
     5. INTERACTIVE TAP-TO-REPLAY DEMO
     ========================================================= */
  var replayLines = document.querySelectorAll('[data-replay-line]');
  var replayFill = document.getElementById('replay-fill');
  var replayTimeEl = document.getElementById('replay-current-time');
  var replayPlayBtn = document.getElementById('replay-play-btn');
  var replaySpeedBtn = document.getElementById('replay-speed-btn');
  var replaySkipBtn = document.getElementById('replay-skip-btn');
  var replayPlaying = false;
  var replaySpeedIdx = 2;
  var replaySpeeds = ['1x', '1.25x', '1.5x', '2x'];
  var replayTimer = null;

  function setReplayPlayState(playing) {
    replayPlaying = playing;
    if (replayPlayBtn) {
      replayPlayBtn.setAttribute('aria-pressed', String(playing));
      replayPlayBtn.innerHTML = playing
        ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
        : '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>';
    }
  }

  function selectReplayLine(btn, startPlaying) {
    if (!btn) return;
    replayLines.forEach(function (line) {
      var active = line === btn;
      line.classList.toggle('is-active', active);
      line.setAttribute('aria-pressed', String(active));
    });
    if (replayTimeEl) replayTimeEl.textContent = btn.dataset.ts || '00:14';
    if (replayFill) replayFill.style.setProperty('--replay-pct', (btn.dataset.pct || '14') + '%');

    if (replayTimer) {
      window.clearTimeout(replayTimer);
      replayTimer = null;
    }

    if (startPlaying) {
      setReplayPlayState(true);
      if (!reduceMotion && replayFill) {
        var basePct = parseFloat(btn.dataset.pct || '14');
        var endPct = Math.min(100, basePct + 14);
        window.requestAnimationFrame(function () {
          replayFill.style.setProperty('--replay-pct', endPct + '%');
        });
        replayTimer = window.setTimeout(function () {
          setReplayPlayState(false);
        }, 2200);
      }
    }
  }

  replayLines.forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectReplayLine(btn, true);
    });
  });

  if (replayPlayBtn) {
    replayPlayBtn.addEventListener('click', function () {
      if (replayPlaying) {
        if (replayTimer) window.clearTimeout(replayTimer);
        setReplayPlayState(false);
      } else {
        var current = document.querySelector('.replay-line.is-active') || replayLines[0];
        selectReplayLine(current, true);
      }
    });
  }

  if (replaySpeedBtn) {
    replaySpeedBtn.addEventListener('click', function () {
      replaySpeedIdx = (replaySpeedIdx + 1) % replaySpeeds.length;
      replaySpeedBtn.textContent = replaySpeeds[replaySpeedIdx];
    });
  }

  if (replaySkipBtn) {
    replaySkipBtn.addEventListener('click', function () {
      var on = replaySkipBtn.getAttribute('aria-pressed') === 'true';
      replaySkipBtn.setAttribute('aria-pressed', String(!on));
      replaySkipBtn.classList.toggle('is-active', !on);
    });
  }

  /* =========================================================
     6. INTERACTIVE ASK OTO DEMO (EN + BM)
     ========================================================= */
  var askData = {
    deck: {
      en: {
        q: 'Who is sending the final deck, and when?',
        points: ['Aisyah will send the final deck', 'Before Wednesday'],
        meta: 'Product sync · Aisyah · 0:20',
        quote: '"Setuju. Aisyah akan hantar deck akhir sebelum hari Rabu."'
      },
      ms: {
        q: 'Siapa yang menghantar dek akhir, dan bila?',
        points: ['Aisyah akan menghantar dek akhir', 'Sebelum hari Rabu'],
        meta: 'Product sync · Aisyah · 0:20',
        quote: '"Setuju. Aisyah akan hantar deck akhir sebelum hari Rabu."'
      }
    },
    launch: {
      en: {
        q: 'When is the launch date?',
        points: ['Launch is locked for next Friday', 'Release checklist goes live on Monday'],
        meta: 'Product sync · Speaker 3 · 0:15',
        quote: '"Great. Can we lock the launch date so the team can prepare?"'
      },
      ms: {
        q: 'Bilakah tarikh pelancaran?',
        points: ['Pelancaran dimuktamadkan untuk Jumaat depan', 'Senarai semak pelancaran diterbitkan pada Isnin'],
        meta: 'Product sync · Penutur 3 · 0:15',
        quote: '"Great. Can we lock the launch date so the team can prepare?"'
      }
    },
    actions: {
      en: {
        q: 'List all action items from Product sync',
        points: [
          'Aisyah: send final deck before Wednesday',
          'Farhan: confirm test schedule with design by Thursday',
          'Mei Ling: publish release checklist on Monday'
        ],
        meta: 'Product sync · 3 sources cited',
        quote: '"Saya dah siapkan draf jadual pelancaran untuk minggu depan."'
      },
      ms: {
        q: 'Senaraikan semua item tindakan daripada Product sync',
        points: [
          'Aisyah: hantar dek akhir sebelum hari Rabu',
          'Farhan: sahkan jadual ujian dengan pasukan reka bentuk menjelang Khamis',
          'Mei Ling: terbitkan senarai semak pelancaran pada Isnin'
        ],
        meta: 'Product sync · 3 sumber dipetik',
        quote: '"Saya dah siapkan draf jadual pelancaran untuk minggu depan."'
      }
    }
  };

  var activeAskKey = 'deck';
  var askCanvas = document.getElementById('ask-oto-demo');
  var askQEl = document.getElementById('ask-q-text');
  var askPointsEl = document.getElementById('ask-a-points');
  var askMetaEl = document.getElementById('ask-source-meta');
  var askQuoteEl = document.getElementById('ask-source-quote');
  var askButtons = document.querySelectorAll('[data-ask]');

  function renderAskOto(key, animate) {
    var entry = askData[key] && askData[key][currentLang];
    if (!entry || !askCanvas) return;
    activeAskKey = key;

    function updateDom() {
      askQEl.textContent = entry.q;
      askPointsEl.innerHTML = '';
      entry.points.forEach(function (pt) {
        var li = document.createElement('li');
        li.textContent = pt;
        askPointsEl.appendChild(li);
      });
      askMetaEl.textContent = entry.meta;
      askQuoteEl.textContent = entry.quote;
    }

    if (animate && !reduceMotion) {
      askCanvas.classList.add('is-swapping');
      window.setTimeout(function () {
        updateDom();
        askCanvas.classList.remove('is-swapping');
      }, 150);
    } else {
      updateDom();
    }
  }

  askButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.dataset.ask;
      askButtons.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderAskOto(key, true);
    });
  });

  /* =========================================================
     7. SINGLE CLEAN REAL-APP PREVIEW TABS
     ========================================================= */
  var previewTabs = document.querySelectorAll('.preview-tab');
  var screenPanels = document.querySelectorAll('[data-screen-panel]');

  previewTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var screen = tab.dataset.screen;
      previewTabs.forEach(function (t) {
        var active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-pressed', String(active));
      });
      screenPanels.forEach(function (panel) {
        panel.classList.toggle('is-active', panel.dataset.screenPanel === screen);
      });
    });
  });

  /* =========================================================
     8. INTERACTIVE BILINGUAL FAQ ACCORDION + CATEGORY FILTER
     ========================================================= */
  var faqCatBtns = document.querySelectorAll('[data-faq-filter]');
  var faqItems = document.querySelectorAll('.faq-item');

  faqCatBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var cat = btn.dataset.faqFilter || 'all';
      faqCatBtns.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      var openedFirst = false;
      faqItems.forEach(function (item) {
        var show = cat === 'all' || item.dataset.faqCat === cat;
        item.hidden = !show;
        if (show && !openedFirst && cat !== 'all') {
          openedFirst = true;
          var trig = item.querySelector('.faq-trigger');
          if (trig) {
            item.classList.add('is-open');
            trig.setAttribute('aria-expanded', 'true');
          }
        }
      });
    });
  });

  document.querySelectorAll('.faq-trigger').forEach(function (trigger) {
    trigger.addEventListener('click', function () {
      var item = trigger.closest('.faq-item');
      if (!item) return;
      var willOpen = !item.classList.contains('is-open');
      item.classList.toggle('is-open', willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
    });
  });

  /* =========================================================
     9. SCROLL REVEAL & COUNTER ANIMATION
     ========================================================= */
  function countUpOnce(el) {
    var target = parseInt(el.getAttribute('data-count-to'), 10);
    if (!target || el.dataset.counted === '1') return;
    el.dataset.counted = '1';
    var start = null;
    var duration = 520;
    el.textContent = '0';

    function step(ts) {
      if (start === null) start = ts;
      var t = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = String(Math.round(eased * target));
      if (t < 1) window.requestAnimationFrame(step);
      else el.textContent = String(target);
    }
    window.requestAnimationFrame(step);
  }

  var reveals = document.querySelectorAll('[data-reveal]');
  if (reduceMotion || typeof IntersectionObserver === 'undefined') {
    reveals.forEach(function (el) { el.classList.add('in'); });
  } else {
    root.classList.add('js-ready');
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var target = entry.target;
        if (!target.classList.contains('in')) {
          target.classList.add('in');
          target.querySelectorAll('[data-count-to]').forEach(countUpOnce);
          if (target.id === 'live-demo') {
            playMeetingFlow();
          }
        }
        obs.unobserve(target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });

    reveals.forEach(function (el) { obs.observe(el); });
  }

  var savedLang = null;
  try { savedLang = localStorage.getItem('lang'); } catch (e) {}
  var defaultLang = (navigator.language || '').toLowerCase().indexOf('ms') === 0 ? 'ms' : 'en';
  setLang(savedLang || defaultLang);

  var yearEl = document.getElementById('footer-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
})();
