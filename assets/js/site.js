/* AV_ — shared behaviour */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- sidebar in / out ---------- */
  var shell = document.getElementById('shell');
  var closeBtn = document.getElementById('closeBtn');
  var openBtn = document.getElementById('openBtn');
  var scrim = document.getElementById('scrim');
  var phone = function () { return window.innerWidth < 760; };

  function setOpen(open) {
    shell.classList.toggle('collapsed', !open);
    closeBtn.setAttribute('aria-expanded', String(open));
    openBtn.setAttribute('aria-expanded', String(open));
    if (scrim) scrim.setAttribute('aria-hidden', String(!open));
    // on phones the drawer sits over the page, so freeze the page behind it
    document.body.style.overflow = (open && phone()) ? 'hidden' : '';
    if (!phone()) { try { localStorage.setItem('av_menu', open ? '1' : '0'); } catch (e) {} }
  }
  closeBtn.addEventListener('click', function () { setOpen(false); openBtn.focus(); });
  openBtn.addEventListener('click', function () { setOpen(true); closeBtn.focus(); });

  if (scrim) scrim.addEventListener('click', function () { setOpen(false); openBtn.focus(); });

  var saved = null;
  try { saved = localStorage.getItem('av_menu'); } catch (e) {}
  if (phone() || saved === '0') setOpen(false);

  // switching between the phone and desktop layouts mid-session
  var wasPhone = phone();
  window.addEventListener('resize', function () {
    var isPhone = phone();
    if (isPhone === wasPhone) return;
    wasPhone = isPhone;
    if (isPhone) setOpen(false);
    else setOpen(saved !== '0');
  });

  /* ---------- clock ---------- */
  var start = Date.now() - (7 * 3600 + 42 * 60 + 11) * 1000;
  function pad(n) { return String(n).padStart(2, '0'); }
  function tick() {
    var d = new Date(), c = document.getElementById('clock'), u = document.getElementById('uptime');
    if (c) c.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    if (u) {
      var s = Math.floor((Date.now() - start) / 1000);
      u.textContent = pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
    }
  }
  tick();
  setInterval(tick, 1000);

  /* ---------- modal ---------- */
  var modal = document.getElementById('modal');
  var lastFocus = null;

  function openModal(title, html) {
    if (!modal) return;
    lastFocus = document.activeElement;
    modal.querySelector('.mt').textContent = title;
    modal.querySelector('.modal-body').innerHTML = html;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    modal.querySelector('.modal-close').focus();
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modal.querySelector('.modal-body').innerHTML = '';
    document.body.style.overflow = (phone() && !shell.classList.contains('collapsed')) ? 'hidden' : '';
    if (lastFocus) lastFocus.focus();
  }
  if (modal) {
    modal.querySelector('.modal-close').addEventListener('click', closeModal);
    modal.addEventListener('mousedown', function (e) { if (e.target === modal) closeModal(); });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (modal && !modal.hidden) { closeModal(); return; }
    if (!shell.classList.contains('collapsed')) { setOpen(false); openBtn.focus(); }
  });

  document.querySelectorAll('[data-modal]').forEach(function (el) {
    function fire() {
      var detail = el.querySelector('.detail');
      openModal(el.dataset.title || '', detail ? detail.innerHTML : '');
    }
    el.addEventListener('click', fire);
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fire(); }
    });
  });

   /* ---------- search + grouped filters (projects) ---------- */

  var searchInput = document.getElementById('search');
  var rows = [].slice.call(document.querySelectorAll('.rows .row'));

  var filterToggle = document.getElementById('filterToggle');
  var filterPanel = document.getElementById('filterPanel');
  var filterCount = document.getElementById('filterCount');
  var clearFilters = document.getElementById('clearFilters');
  var activeFilters = document.getElementById('activeFilters');

  var countEl = document.getElementById('count');
  var emptyEl = document.getElementById('empty');

  var filterBtns = [].slice.call(
    document.querySelectorAll('#filterPanel [data-tag]')
  );

  var selected = [];

  function updatePanel(open) {
    if (!filterPanel || !filterToggle) return;

    filterPanel.hidden = !open;
    filterToggle.setAttribute('aria-expanded', String(open));
    filterToggle.classList.toggle('is-open', open);
  }

  function renderActiveFilters() {
    if (filterCount) {
      filterCount.textContent = selected.length;
    }

    if (!activeFilters) return;

    activeFilters.innerHTML = '';

    selected.forEach(function (tag) {
      var btn = filterBtns.find(function (b) {
        return b.dataset.tag === tag;
      });

      if (!btn) return;

      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'active-filter';
      chip.textContent = btn.textContent.trim() + ' ×';

      chip.addEventListener('click', function () {
        toggleFilter(tag);
      });

      activeFilters.appendChild(chip);
    });
  }

  function normalizeTag(tag) {
  return tag.toLowerCase().replace(/[\s_/-]+/g, '');
}

var tagAliases = {
  'aiml': ['ai', 'ml', 'machinelearning', 'artificialintelligence'],
  'cpp': ['c++', 'cplusplus', 'c'],
  'javascript': ['js'],
  'python': ['py'],
  'xr': ['ar', 'vr', 'virtualreality', 'augmentedreality'],
  'embedded': ['embeddedsystems', 'microcontrollers'],
  'fpga': ['verilog', 'vhdl'],
  'verilog': ['fpga'],
  'vhdl': ['fpga']
};

function matchesTag(projectTags, filterTag) {
  var normalized = normalizeTag(filterTag);
  var aliases = tagAliases[normalized] || [];

  return projectTags.some(function (projectTag) {
    var p = normalizeTag(projectTag);

    return p === normalized ||
      aliases.some(function (alias) {
        return normalizeTag(alias) === p;
      });
  });
}
  
  function apply() {
    var q = (searchInput ? searchInput.value : '')
      .trim()
      .toLowerCase();

    var shown = 0;

    rows.forEach(function (r) {
      var hay = (
        (r.dataset.search || '') + ' ' +
        (r.dataset.tags || '')
      ).toLowerCase();

      var tags = (r.dataset.tags || '')
      .toLowerCase()
      .split(',')
      .map(function (tag) {
        return normalizeTag(tag.trim());
      });

      var okSearch = !q || hay.indexOf(q) !== -1;

      // OR within a group, AND between groups
      var groups = {};

      selected.forEach(function (tag) {
        var btn = filterBtns.find(function (b) {
          return b.dataset.tag === tag;
        });

        if (!btn) return;

        var group = btn.closest('.filter-group');
        var groupName = group
          ? group.querySelector('h3').textContent
          : 'other';

        if (!groups[groupName]) groups[groupName] = [];
        groups[groupName].push(tag);
      });

      var okFilters = Object.keys(groups).every(function (group) {
        return groups[group].some(function (tag) {
          return matchesTag(tags, tag);
        });
      });

      var visible = okSearch && okFilters;

      r.style.display = visible ? '' : 'none';

      if (visible) shown++;
    });

    if (countEl) {
      countEl.textContent = shown + ' / ' + rows.length + ' SHOWN';
    }

    if (emptyEl) {
      emptyEl.classList.toggle('hide', shown > 0);
    }

    renderActiveFilters();
  }

  function toggleFilter(tag) {
    var index = selected.indexOf(tag);

    if (index === -1) {
      selected.push(tag);
    } else {
      selected.splice(index, 1);
    }

    filterBtns.forEach(function (b) {
      b.setAttribute(
        'aria-pressed',
        String(selected.indexOf(b.dataset.tag) !== -1)
      );
    });

    apply();
  }

  if (filterToggle && filterPanel) {
    filterToggle.addEventListener('click', function () {
      updatePanel(filterPanel.hidden);
    });
  }

  filterBtns.forEach(function (btn) {
    btn.setAttribute('aria-pressed', 'false');

    btn.addEventListener('click', function () {
      toggleFilter(btn.dataset.tag);
    });
  });

  if (clearFilters) {
    clearFilters.addEventListener('click', function () {
      selected = [];

      filterBtns.forEach(function (btn) {
        btn.setAttribute('aria-pressed', 'false');
      });

      apply();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', apply);
  }

  document.addEventListener('click', function (e) {
    if (
      filterPanel &&
      filterToggle &&
      !filterPanel.contains(e.target) &&
      !filterToggle.contains(e.target)
    ) {
      updatePanel(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && filterPanel && !filterPanel.hidden) {
      updatePanel(false);
      filterToggle.focus();
    }
  });

  if (rows.length) apply();
})();
