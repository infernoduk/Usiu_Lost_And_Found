// main.js – vanilla JS enhancements

document.addEventListener('DOMContentLoaded', function () {

  // ── Mobile nav toggle ──────────────────────────────────────────────────────
  var toggle = document.getElementById('navToggle');
  var links  = document.getElementById('navLinks');
  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var isOpen = links.classList.toggle('open');
      toggle.textContent = isOpen ? 'Close' : 'Menu';
    });
    // Close on outside click
    document.addEventListener('click', function (e) {
      if (!toggle.contains(e.target) && !links.contains(e.target)) {
        links.classList.remove('open');
        toggle.textContent = 'Menu';
      }
    });
  }

  // ── Auto-dismiss alerts after 7 seconds ───────────────────────────────────
  document.querySelectorAll('.alert').forEach(function (el) {
    if (el.style.display !== 'none') {
      setTimeout(function () {
        el.style.transition = 'opacity .5s';
        el.style.opacity = '0';
        setTimeout(function () { el.style.display = 'none'; }, 500);
      }, 7000);
    }
  });

  // ── Set date input default to today (report form) ─────────────────────────
  var dateInput = document.getElementById('date');
  if (dateInput && !dateInput.value) {
    var today = new Date().toISOString().slice(0, 10);
    dateInput.value = today;
  }

  // ── Smooth card cursor ────────────────────────────────────────────────────
  document.querySelectorAll('.item-card').forEach(function (card) {
    card.style.cursor = 'pointer';
  });

  // ── Animate stats on scroll ───────────────────────────────────────────────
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
