(function () {
  var root = document.documentElement;
  var langButtons = document.querySelectorAll('.lang button');

  function setLang(lang) {
    var value = lang === 'ms' ? 'ms' : 'en';
    root.lang = value;
    langButtons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.set === value));
    });
    try {
      localStorage.setItem('lang', value);
    } catch (e) {}
  }

  langButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setLang(btn.dataset.set);
    });
  });

  var savedLang = null;
  try {
    savedLang = localStorage.getItem('lang');
  } catch (e) {}
  var defaultLang = (navigator.language || '').toLowerCase().indexOf('ms') === 0 ? 'ms' : 'en';
  setLang(savedLang || defaultLang);

  /* Existing waitlist form submission (unchanged endpoint, headers and body) */
  var copy = {
    en: {
      ok: 'You are on the list. Welcome to the Ottos.',
      bad: 'Please check your email address.',
      fail: 'Something went wrong. Please try again.'
    },
    ms: {
      ok: 'Anda sudah tersenarai. Selamat datang ke komuniti Ottos.',
      bad: 'Sila semak alamat emel anda.',
      fail: 'Ada masalah. Sila cuba lagi.'
    }
  };

  var forms = document.querySelectorAll('form[data-waitlist]');
  forms.forEach(function (form) {
    var msg = form.nextElementSibling && form.nextElementSibling.hasAttribute('data-waitlist-msg')
      ? form.nextElementSibling
      : document.getElementById('msg');

    if (!msg) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var lang = root.lang === 'ms' ? 'ms' : 'en';
      var t = copy[lang];
      var email = form.email.value.trim();
      var submitBtn = form.querySelector('button[type="submit"]');

      msg.className = 'form-msg';
      if (form.website && form.website.value) {
        msg.textContent = t.ok;
        return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        msg.className = 'form-msg err';
        msg.textContent = t.bad;
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      fetch('https://gkkcmzjtapaqfngpglzc.supabase.co/rest/v1/rpc/join_waitlist', {
        method: 'POST',
        headers: {
          'apikey': 'sb_publishable_1KNpzgQyWkOyRKulYNGV7w_q9RhvFuZ',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          p_email: email,
          p_lang: root.lang === 'ms' ? 'ms' : 'en'
        })
      })
        .then(function (r) {
          if (r.ok) {
            msg.textContent = t.ok;
            form.reset();
          } else if (r.status === 400) {
            msg.className = 'form-msg err';
            msg.textContent = t.bad;
          } else {
            throw 0;
          }
        })
        .catch(function () {
          msg.className = 'form-msg err';
          msg.textContent = t.fail;
        })
        .finally(function () {
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  });

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var revealNodes = document.querySelectorAll('[data-reveal]');

  /* Scene reveal observer + one-time 0 -> 63 counter in Scene 02 */
  function countUpOnce(el) {
    var target = parseInt(el.getAttribute('data-count-to'), 10);
    if (!target || el.dataset.counted === '1') return;
    el.dataset.counted = '1';
    var start = null;
    var duration = 850;
    el.textContent = '0';

    function step(ts) {
      if (start === null) start = ts;
      var t = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = String(Math.round(eased * target));
      if (t < 1) {
        window.requestAnimationFrame(step);
      } else {
        el.textContent = String(target);
      }
    }

    window.requestAnimationFrame(step);
  }

  if (reduceMotion || typeof IntersectionObserver === 'undefined') {
    revealNodes.forEach(function (node) {
      node.classList.add('is-visible');
    });
  } else {
    root.classList.add('js-ready');
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var target = entry.target;
          target.classList.add('is-visible');
          var counter = target.querySelector('[data-count-to]');
          if (counter) countUpOnce(counter);
          observer.unobserve(target);
        });
      },
      { threshold: 0.22 }
    );

    revealNodes.forEach(function (node) {
      observer.observe(node);
    });
  }

  /* Scroll progress fallback (--p from 0 to 1) when CSS scroll-driven animations are unavailable */
  var supportsScrollDriven =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timeline: view()') &&
    CSS.supports('view-timeline-name: --test');

  if (reduceMotion || supportsScrollDriven) {
    return;
  }

  var heroSection = document.getElementById('hero');
  var scene03Section = document.getElementById('scene-03');
  var scene03Track = document.getElementById('scene-03-track');

  if (!heroSection && !scene03Track) {
    return;
  }

  root.classList.add('js-scroll-fallback');

  var metrics = {
    heroDistance: 1,
    scene03Top: 0,
    scene03Distance: 1
  };

  function measure() {
    var vh = window.innerHeight || 1;
    var scrollY = window.scrollY || window.pageYOffset || 0;
    metrics.heroDistance = Math.max(1, vh * 0.6);

    if (scene03Track) {
      var rect = scene03Track.getBoundingClientRect();
      metrics.scene03Top = rect.top + scrollY;
      metrics.scene03Distance = Math.max(1, rect.height - vh);
    }
  }

  function clamp01(n) {
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  var rafPending = false;

  function applyScroll() {
    rafPending = false;
    var y = window.scrollY || window.pageYOffset || 0;

    if (heroSection) {
      var hp = clamp01(y / metrics.heroDistance);
      heroSection.style.setProperty('--p', hp.toFixed(4));
    }

    if (scene03Section && scene03Track) {
      var sp = clamp01((y - metrics.scene03Top) / metrics.scene03Distance);
      scene03Section.style.setProperty('--p', sp.toFixed(4));
    }
  }

  function onScroll() {
    if (!rafPending) {
      rafPending = true;
      window.requestAnimationFrame(applyScroll);
    }
  }

  measure();
  applyScroll();

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () {
    measure();
    onScroll();
  }, { passive: true });
})();
