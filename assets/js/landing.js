(function () {
  var root = document.documentElement;
  var langButtons = document.querySelectorAll('.lang button');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var currentLang = 'en';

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
  var heroModeBtns = document.querySelectorAll('[data-hero-mode]');
  var heroMode = 'private';

  heroModeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      heroMode = btn.dataset.heroMode === 'accurate' ? 'accurate' : 'private';
      if (heroStage) heroStage.dataset.mode = heroMode;
      heroModeBtns.forEach(function (b) {
        var active = b.dataset.heroMode === heroMode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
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

  /* Lightweight 2D acoustic wave canvas (~30fps, deferred after first paint for LH 100) */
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
     3. INTERACTIVE 8 SUMMARY TEMPLATES SWITCHER (EN + BM)
     ========================================================= */
  var templateData = {
    standup: {
      en: {
        title: 'Standup Minutes',
        s1Title: 'Highlights',
        s1Text: 'Launch date locked for next Friday; onboarding screens ready for one final review.',
        s2Title: 'Action Items',
        s2List: ['Aisyah: send final deck before Wednesday', 'Mei Ling: publish release checklist on Monday']
      },
      ms: {
        title: 'Minit Standup',
        s1Title: 'Sorotan',
        s1Text: 'Tarikh pelancaran dimuktamadkan Jumaat depan; skrin pengenalan sedia untuk semakan terakhir.',
        s2Title: 'Item Tindakan',
        s2List: ['Aisyah: hantar dek akhir sebelum Rabu', 'Mei Ling: terbitkan senarai semak pada Isnin']
      }
    },
    client: {
      en: {
        title: 'Client Call Brief',
        s1Title: 'Client Priorities',
        s1Text: 'Team wants bilingual captions for regional calls and strict on-device audio privacy.',
        s2Title: 'Follow-ups',
        s2List: ['Share rollout timeline with procurement', 'Schedule pilot onboarding for Tuesday']
      },
      ms: {
        title: 'Ringkasan Panggilan Klien',
        s1Title: 'Keutamaan Klien',
        s1Text: 'Pasukan mahu sari kata dwibahasa untuk panggilan serantau dan privasi audio pada peranti.',
        s2Title: 'Susulan',
        s2List: ['Kongsi garis masa pelancaran dengan perolehan', 'Jadualkan sesi rintis pada Selasa']
      }
    },
    lecture: {
      en: {
        title: 'Lecture Notes',
        s1Title: 'Core Concept',
        s1Text: 'On-device neural engines cut latency while keeping sensitive speech off external servers.',
        s2Title: 'Key Takeaways',
        s2List: ['Compare local vs cloud accuracy tradeoffs', 'Review chapters 4 and 5 before Friday seminar']
      },
      ms: {
        title: 'Nota Kuliah',
        s1Title: 'Konsep Utama',
        s1Text: 'Enjin neural pada peranti mengurangkan kependaman sambil mengekalkan ucapan sensitif secara peribadi.',
        s2Title: 'Isi Penting',
        s2List: ['Bandingkan ketepatan tempatan vs awan', 'Ulang kaji bab 4 dan 5 sebelum seminar Jumaat']
      }
    },
    decision: {
      en: {
        title: 'Decision Log',
        s1Title: 'Approved Decisions',
        s1Text: 'Private mode ships free and unlimited on iPhone; Accurate mode remains strictly opt-in.',
        s2Title: 'Owners',
        s2List: ['Design: finalize consent sheet copy', 'QA: sign off release candidate on Thursday']
      },
      ms: {
        title: 'Log Keputusan',
        s1Title: 'Keputusan Diluluskan',
        s1Text: 'Mod Peribadi percuma dan tanpa had di iPhone; Mod Accurate kekal atas pilihan pengguna.',
        s2Title: 'Pemilik',
        s2List: ['Reka bentuk: muktamadkan teks helaian izin', 'QA: sahkan versi keluaran pada Khamis']
      }
    },
    oneonone: {
      en: {
        title: '1-on-1 Check-in',
        s1Title: 'Discussion',
        s1Text: 'Strong momentum on Q4 milestones; agreed to protect two focus mornings each week.',
        s2Title: 'Next Steps',
        s2List: ['Pair on architecture review Wednesday', 'Revisit roadmap priorities next Friday']
      },
      ms: {
        title: 'Semakan 1-ke-1',
        s1Title: 'Perbincangan',
        s1Text: 'Momentum kukuh untuk sasaran suku tahun; bersetuju menjaga dua pagi fokus setiap minggu.',
        s2Title: 'Langkah Seterusnya',
        s2List: ['Sesi semakan seni bina pada Rabu', 'Semak semula keutamaan pelan Jumaat depan']
      }
    },
    interview: {
      en: {
        title: 'Interview Summary',
        s1Title: 'Strengths Observed',
        s1Text: 'Deep Swift concurrency experience and strong instinct for tactile iOS interactions.',
        s2Title: 'Panel Follow-up',
        s2List: ['Collect scorecards by 5 PM today', 'Confirm final loop availability with candidate']
      },
      ms: {
        title: 'Ringkasan Temu Bual',
        s1Title: 'Kelebihan Dilihat',
        s1Text: 'Pengalaman mendalam dalam Swift dan naluri kuat terhadap interaksi iOS yang lancar.',
        s2Title: 'Susulan Panel',
        s2List: ['Kumpul penilaian sebelum jam 5 petang', 'Sahkan masa pusingan akhir bersama calon']
      }
    },
    sales: {
      en: {
        title: 'Sales Call Recap',
        s1Title: 'Opportunity Signal',
        s1Text: 'Legal team approved offline recording workflow; team wants multi-mic rooms for workshops.',
        s2Title: 'Next Actions',
        s2List: ['Send security one-pager after call', 'Follow up on seat count next Monday']
      },
      ms: {
        title: 'Ringkasan Panggilan Jualan',
        s1Title: 'Isyarat Peluang',
        s1Text: 'Pasukan undang-undang meluluskan rakaman luar talian; mahu bilik berbilang mik untuk bengkel.',
        s2Title: 'Tindakan Seterusnya',
        s2List: ['Hantar ringkasan keselamatan selepas panggilan', 'Susulan jumlah pengguna Isnin depan']
      }
    },
    general: {
      en: {
        title: 'General Summary',
        s1Title: 'Overview',
        s1Text: 'Team aligned on product sync timelines, deck owners, and test sign-off schedule.',
        s2Title: 'Key Points',
        s2List: ['One review round for onboarding screens', 'Final QA test schedule confirmed with design']
      },
      ms: {
        title: 'Ringkasan Umum',
        s1Title: 'Gambaran Keseluruhan',
        s1Text: 'Pasukan sehaluan mengenai garis masa penyelarasan produk, pemilik dek dan jadual ujian.',
        s2Title: 'Isi Penting',
        s2List: ['Satu pusingan semakan untuk skrin pengenalan', 'Jadual ujian QA disahkan bersama reka bentuk']
      }
    }
  };

  var activeTemplateKey = 'standup';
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

      var sec1 = document.createElement('div');
      sec1.className = 'tpl-sec';
      var h1 = document.createElement('h4');
      h1.textContent = entry.s1Title;
      var p1 = document.createElement('p');
      p1.textContent = entry.s1Text;
      sec1.appendChild(h1);
      sec1.appendChild(p1);

      var sec2 = document.createElement('div');
      sec2.className = 'tpl-sec';
      var h2 = document.createElement('h4');
      h2.textContent = entry.s2Title;
      var ul = document.createElement('ul');
      entry.s2List.forEach(function (item) {
        var li = document.createElement('li');
        li.textContent = item;
        ul.appendChild(li);
      });
      sec2.appendChild(h2);
      sec2.appendChild(ul);

      tplSectionsEl.appendChild(sec1);
      tplSectionsEl.appendChild(sec2);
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
     4. INTERACTIVE ASK OTO DEMO (EN + BM)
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
     5. LIVE MULTILINGUAL FLOW REPLAY (Desktop sequential reveal)
     ========================================================= */
  var meetingPanel = document.getElementById('meeting-flow-panel');
  var replayBtn = document.getElementById('replay-meeting-btn');
  var meetingTimers = [];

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
     6. SINGLE CLEAN REAL-APP PREVIEW TABS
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
     7. SCROLL REVEAL & COUNTER ANIMATION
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
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.14 });

    reveals.forEach(function (el) { obs.observe(el); });
  }

  var savedLang = null;
  try { savedLang = localStorage.getItem('lang'); } catch (e) {}
  var defaultLang = (navigator.language || '').toLowerCase().indexOf('ms') === 0 ? 'ms' : 'en';
  setLang(savedLang || defaultLang);
})();
