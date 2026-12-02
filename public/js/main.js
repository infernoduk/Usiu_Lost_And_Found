/**
 * Client-side interactions for CampusFind.
 *
 * Handles the mobile navigation drawer, the home-page hero slideshow,
 * auto-dismissing alert banners, default form dates, and the stat-count
 * animation that runs when stats scroll into view.
 */

document.addEventListener('DOMContentLoaded', function () {

  // ── Mobile navigation drawer ──────────────────────────────────────────────
  var toggle = document.getElementById('navToggle');
  var drawer = document.getElementById('navDrawer');
  var toggleLabel = toggle ? toggle.querySelector('.nav-toggle-label') : null;

  function setNavOpen(isOpen) {
    if (!toggle || !drawer) return;
    drawer.classList.toggle('open', isOpen);
    toggle.classList.toggle('is-open', isOpen);
    toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (toggleLabel) {
      toggleLabel.textContent = isOpen ? 'Close' : 'Menu';
    }
  }

  if (toggle && drawer) {
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      setNavOpen(!drawer.classList.contains('open'));
    });

    // Close when a navigation link inside the drawer is clicked
    drawer.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        setNavOpen(false);
      });
    });

    // Close on outside click
    document.addEventListener('click', function (e) {
      if (drawer.classList.contains('open') && !toggle.contains(e.target) && !drawer.contains(e.target)) {
        setNavOpen(false);
      }
    });

    // Close on Escape key
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drawer.classList.contains('open')) {
        setNavOpen(false);
      }
    });
  }

  // ── Hero banner slideshow (home page) ──────────────────────────────────────
  // Auto-advances every 5 seconds, with manual controls, keyboard arrows,
  // and touch swipe support. Pauses when the user hovers over it.
  var slideshow = document.getElementById('heroSlideshow');
  if (slideshow) {
    var slides = Array.prototype.slice.call(slideshow.querySelectorAll('.hero-slide'));
    var segments = Array.prototype.slice.call(slideshow.querySelectorAll('.hero-segment'));
    var prevBtn = document.getElementById('slidePrev');
    var nextBtn = document.getElementById('slideNext');
    var kickerEl = document.getElementById('heroSlideKicker');
    var titleEl = document.getElementById('heroSlideTitle');
    var descEl = document.getElementById('heroSlideDesc');
    var currentIndex = 0;
    var slideDuration = 5000;
    var autoTimer = null;
    var isPaused = false;
    var touchStartX = 0;

    function updateText(slide) {
      if (!slide) return;
      var kicker = slide.getAttribute('data-kicker');
      var title = slide.getAttribute('data-title');
      var desc = slide.getAttribute('data-desc');

      if (kickerEl && kicker) {
        var span = kickerEl.querySelector('span:last-child');
        if (span) span.textContent = kicker;
      }
      if (titleEl && title) {
        titleEl.innerHTML = title
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\n/g, '<br>');
      }
      if (descEl && desc) {
        descEl.textContent = desc;
      }
    }

    function updateSegments() {
      segments.forEach(function (seg, idx) {
        var fill = seg.querySelector('.hero-segment-fill');
        var isActive = idx === currentIndex;
        var isDone = idx < currentIndex;
        seg.classList.toggle('active', isActive);
        seg.classList.toggle('done', isDone);
        seg.setAttribute('aria-selected', isActive ? 'true' : 'false');

        if (fill) {
          fill.style.transition = 'none';
          if (isDone) {
            fill.style.width = '100%';
          } else if (isActive) {
            fill.style.width = '0%';
            void fill.offsetWidth;
            if (!isPaused && slides.length > 1) {
              fill.style.transition = 'width ' + slideDuration + 'ms linear';
              fill.style.width = '100%';
            }
          } else {
            fill.style.width = '0%';
          }
        }
      });
    }

    function goToSlide(index) {
      if (slides.length === 0) return;
      currentIndex = (index + slides.length) % slides.length;
      slides.forEach(function (slide, idx) {
        slide.classList.toggle('active', idx === currentIndex);
      });
      updateText(slides[currentIndex]);
      updateSegments();
    }

    function startAutoPlay() {
      stopAutoPlay();
      if (slides.length <= 1) return;
      updateSegments();
      autoTimer = setInterval(function () {
        if (!isPaused) {
          goToSlide(currentIndex + 1);
        }
      }, slideDuration);
    }

    function stopAutoPlay() {
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        goToSlide(currentIndex - 1);
        startAutoPlay();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        goToSlide(currentIndex + 1);
        startAutoPlay();
      });
    }
    segments.forEach(function (seg) {
      seg.addEventListener('click', function () {
        var idx = parseInt(seg.getAttribute('data-slide-to'), 10);
        if (!isNaN(idx)) {
          goToSlide(idx);
          startAutoPlay();
        }
      });
    });

    slideshow.addEventListener('mouseenter', function () {
      isPaused = true;
      var activeFill = slideshow.querySelector('.hero-segment.active .hero-segment-fill');
      if (activeFill) activeFill.style.transition = 'none';
    });
    slideshow.addEventListener('mouseleave', function () {
      isPaused = false;
      startAutoPlay();
    });

    slideshow.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') {
        goToSlide(currentIndex - 1);
        startAutoPlay();
      } else if (e.key === 'ArrowRight') {
        goToSlide(currentIndex + 1);
        startAutoPlay();
      }
    });

    slideshow.addEventListener('touchstart', function (e) {
      if (e.changedTouches && e.changedTouches.length > 0) {
        touchStartX = e.changedTouches[0].clientX;
      }
    }, { passive: true });

    slideshow.addEventListener('touchend', function (e) {
      if (e.changedTouches && e.changedTouches.length > 0) {
        var diff = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(diff) > 40) {
          goToSlide(diff < 0 ? currentIndex + 1 : currentIndex - 1);
          startAutoPlay();
        }
      }
    }, { passive: true });

    startAutoPlay();
  }

  // ── Auto-dismiss success/error alerts after 7 seconds ─────────────────────
  document.querySelectorAll('.alert').forEach(function (el) {
    if (el.style.display !== 'none') {
      setTimeout(function () {
        el.style.transition = 'opacity .5s';
        el.style.opacity = '0';
        setTimeout(function () { el.style.display = 'none'; }, 500);
      }, 7000);
    }
  });

  // ── Default the report form's date input to today ─────────────────────────
  var dateInput = document.getElementById('date');
  if (dateInput && !dateInput.value) {
    var today = new Date().toISOString().slice(0, 10);
    dateInput.value = today;
  }

  // ── Show a pointer cursor on item cards (they're clickable links) ────────
  document.querySelectorAll('.item-card').forEach(function (card) {
    card.style.cursor = 'pointer';
  });

  // ── Animate stat counters when they scroll into view ──────────────────────
  // Counts up from 0 to the target value over ~30 steps for a nice effect.
  var statNums = document.querySelectorAll('.stat-num');
  if (statNums.length > 0 && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (entry.isIntersecting) {
          var el = entry.target;
          var target = parseInt(el.textContent, 10);
          if (!isNaN(target) && target > 0) {
            var start = 0;
            var step = Math.ceil(target / 30);
            var timer = setInterval(function() {
              start += step;
              if (start >= target) { start = target; clearInterval(timer); }
              el.textContent = start;
            }, 40);
          }
          observer.unobserve(el);
        }
      });
    }, { threshold: .3 });
    statNums.forEach(function(el) { observer.observe(el); });
  }

});
