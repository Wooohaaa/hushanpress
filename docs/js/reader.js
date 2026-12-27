(function () {
  'use strict';

  var BOOKS = {
    jianti: {
      title: '简体横排本',
      file: 'files/jianti.pdf',
      download: '采石春秋-简体横排.pdf',
      pages: 15
    },
    fanti: {
      title: '繁体竖排本',
      file: 'files/fanti.pdf',
      download: '采石春秋-繁体竖排.pdf',
      pages: 19
    },
    old: {
      title: '繁体竖排旧稿',
      file: 'files/old.pdf',
      download: '采石春秋-旧稿.pdf',
      pages: 19
    }
  };

  var PDFJS_VERSION = '3.11.174';
  var CDN_BASES = [
    'https://cdn.bootcdn.net/ajax/libs/pdf.js/' + PDFJS_VERSION + '/',
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/build/',
    'https://unpkg.com/pdfjs-dist@' + PDFJS_VERSION + '/build/',
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VERSION + '/'
  ];

  function $(id) {
    return document.getElementById(id);
  }

  var els = {
    viewport: $('viewport'),
    canvas: $('pageCanvas'),
    status: $('readerStatus'),
    statusText: $('statusText'),
    spinner: $('readerSpinner'),
    pageInput: $('pageInput'),
    pageTotal: $('pageTotal'),
    btnPrev: $('btnPrev'),
    btnNext: $('btnNext'),
    btnZoomOut: $('btnZoomOut'),
    btnZoomIn: $('btnZoomIn'),
    btnFit: $('btnFit'),
    btnToc: $('btnToc'),
    btnFull: $('btnFull'),
    btnDownload: $('btnDownload'),
    zoomLabel: $('zoomLabel'),
    sidebar: $('sidebar'),
    sidebarTitle: $('sidebarTitle'),
    sidebarBackdrop: $('sidebarBackdrop'),
    tocContent: $('tocContent'),
    progressBar: $('progressBar')
  };

  var pdfLibPromise = null;
  var pdfjsBase = null;
  var pdfDoc = null;
  var currentBook = null;
  var currentPage = 1;
  var scale = 1;
  var fitMode = 'width';
  var renderTask = null;
  var renderToken = 0;
  var loadToken = 0;

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function isNarrow() {
    return window.matchMedia('(max-width: 760px)').matches;
  }

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve();
    if (pdfLibPromise) return pdfLibPromise;

    pdfLibPromise = new Promise(function (resolve, reject) {
      var pending = CDN_BASES.length;
      var settled = false;

      CDN_BASES.forEach(function (base) {
        var script = document.createElement('script');
        script.async = true;

        function attempt(ok) {
          if (settled) return;
          if (ok && window.pdfjsLib) {
            settled = true;
            pdfjsBase = base;
            resolve();
          } else {
            pending -= 1;
            if (pending === 0) reject(new Error('PDF.js 加载失败'));
          }
        }

        var timer = setTimeout(function () {
          script.remove();
          attempt(false);
        }, 8000);

        script.onload = function () {
          clearTimeout(timer);
          attempt(true);
        };
        script.onerror = function () {
          clearTimeout(timer);
          script.remove();
          attempt(false);
        };
        script.src = base + 'pdf.min.js';
        document.head.appendChild(script);
      });
    });

    pdfLibPromise.catch(function () {
      pdfLibPromise = null;
    });
    return pdfLibPromise;
  }

  function showStatus(text) {
    els.status.hidden = false;
    els.status.classList.remove('error');
    els.spinner.hidden = false;
    els.statusText.textContent = text;
  }

  function showErrorStatus(html) {
    els.status.hidden = false;
    els.status.classList.add('error');
    els.spinner.hidden = true;
    els.statusText.innerHTML = html;
  }

  function hideStatus() {
    els.status.hidden = true;
  }

  function showFallback(info) {
    hideStatus();
    els.canvas.style.display = 'none';
    var fallback = els.viewport.querySelector('.reader-fallback');
    if (!fallback) {
      fallback = document.createElement('div');
      fallback.className = 'reader-fallback';
      els.viewport.appendChild(fallback);
    }
    fallback.textContent = '';

    var note = document.createElement('p');
    note.innerHTML = '在线阅读器加载失败，已改用浏览器自带查看器。若仍不能显示，请 <a href="' +
      info.file + '" download="' + info.download + '">下载 PDF</a> 阅览。';
    var frame = document.createElement('iframe');
    frame.src = info.file;
    frame.title = '采石春秋 · ' + info.title;
    fallback.appendChild(note);
    fallback.appendChild(frame);

    els.pageTotal.textContent = info.pages;
    els.btnPrev.disabled = true;
    els.btnNext.disabled = true;
    els.btnToc.disabled = true;
    els.progressBar.style.width = '0';
  }

  function hideFallback() {
    var fallback = els.viewport.querySelector('.reader-fallback');
    if (fallback) fallback.remove();
    els.canvas.style.display = '';
    els.btnToc.disabled = false;
  }

  function updateUrl() {
    if (!currentBook) return;
    var url = new URL(window.location.href);
    url.searchParams.set('book', currentBook);
    if (currentPage > 1) {
      url.searchParams.set('page', String(currentPage));
    } else {
      url.searchParams.delete('page');
    }
    window.history.replaceState(null, '', url);
  }

  async function openBook(bookId, startPage) {
    var id = BOOKS[bookId] ? bookId : 'jianti';
    var info = BOOKS[id];
    var token = ++loadToken;

    if (renderTask) {
      try { renderTask.cancel(); } catch (e) { /* ignore */ }
      renderTask = null;
    }
    if (pdfDoc) {
      try { pdfDoc.destroy(); } catch (e) { /* ignore */ }
      pdfDoc = null;
    }

    currentBook = id;
    currentPage = 1;
    fitMode = 'width';
    scale = 1;
    els.canvas.style.display = 'none';
    els.canvas.width = 0;
    els.canvas.height = 0;
    hideFallback();
    closeSidebar();
    els.tocContent.textContent = '';
    els.pageTotal.textContent = '–';
    els.pageInput.value = String(startPage || 1);
    els.pageInput.max = String(info.pages);
    els.btnPrev.disabled = true;
    els.btnNext.disabled = true;
    els.progressBar.style.width = '0';
    els.zoomLabel.textContent = '100%';
    els.btnFit.setAttribute('aria-pressed', 'true');

    document.title = info.title + ' · 在线阅读 · 采石春秋';
    els.btnDownload.href = info.file;
    els.btnDownload.setAttribute('download', info.download);

    Array.prototype.forEach.call(document.querySelectorAll('.book-switch button'), function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.book === id));
    });

    showStatus('正在展卷……');

    try {
      await loadPdfJs();
      if (token !== loadToken) return;

      window.pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsBase + 'pdf.worker.min.js';
      var doc = await window.pdfjsLib.getDocument(info.file).promise;
      if (token !== loadToken) {
        try { doc.destroy(); } catch (e) { /* ignore */ }
        return;
      }

      pdfDoc = doc;
      currentPage = clamp(parseInt(startPage, 10) || 1, 1, doc.numPages);
      els.pageTotal.textContent = String(doc.numPages);
      els.pageInput.max = String(doc.numPages);

      await renderPage(currentPage, true);
      if (token !== loadToken) return;
      buildToc(doc, token);
    } catch (err) {
      if (token !== loadToken) return;
      console.error('打开书稿失败：', err);
      showFallback(info);
    }
  }

  async function renderPage(num, initial) {
    if (!pdfDoc) return;
    var token = ++renderToken;

    currentPage = num;
    els.pageInput.value = String(num);
    els.btnPrev.disabled = num <= 1;
    els.btnNext.disabled = num >= pdfDoc.numPages;
    updateTocHighlight();
    updateUrl();

    if (renderTask) {
      try { renderTask.cancel(); } catch (e) { /* ignore */ }
      renderTask = null;
    }

    var page;
    try {
      page = await pdfDoc.getPage(num);
    } catch (err) {
      if (token !== renderToken) return;
      console.error(err);
      showErrorStatus('此页无法显示，请试试下一页，或下载 PDF 阅览。');
      return;
    }
    if (token !== renderToken) return;

    try {
      var baseViewport = page.getViewport({ scale: 1 });
      if (fitMode === 'width') {
        var availWidth = Math.max(els.viewport.clientWidth - 32, 200);
        scale = availWidth / baseViewport.width;
      }

      var viewport = page.getViewport({ scale: scale });
      var canvas = document.createElement('canvas');
      canvas.id = 'pageCanvas';
      canvas.setAttribute('aria-label', '书页');
      canvas.style.display = 'block';
      var ctx = canvas.getContext('2d', { alpha: false });

      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var pixels = viewport.width * viewport.height;
      if (pixels * dpr * dpr > 20000000) {
        dpr = Math.sqrt(20000000 / pixels);
      }

      canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
      canvas.style.width = Math.floor(viewport.width) + 'px';
      canvas.style.height = Math.floor(viewport.height) + 'px';

      renderTask = page.render({
        canvasContext: ctx,
        viewport: viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null
      });

      await renderTask.promise;
      if (token !== renderToken) return;
      renderTask = null;

      els.canvas.replaceWith(canvas);
      els.canvas = canvas;

      els.zoomLabel.textContent = Math.round(scale * 100) + '%';
      els.btnFit.setAttribute('aria-pressed', String(fitMode === 'width'));
      els.progressBar.style.width = (num / pdfDoc.numPages * 100) + '%';
      els.viewport.scrollTop = 0;
      hideStatus();
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') return;
      if (token !== renderToken) return;
      console.error(err);
      showErrorStatus('此页无法显示，请试试下一页，或下载 PDF 阅览。');
    }
  }

  function goToPage(n) {
    if (!pdfDoc) return;
    var target = clamp(Math.round(n), 1, pdfDoc.numPages);
    if (target === currentPage) return;
    renderPage(target, false);
  }

  function setZoom(nextScale) {
    if (!pdfDoc) return;
    fitMode = 'custom';
    scale = clamp(nextScale, 0.3, 4);
    els.btnFit.setAttribute('aria-pressed', 'false');
    renderPage(currentPage, false);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      var req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
      if (req) {
        var result = req.call(document.documentElement);
        if (result && result.catch) result.catch(function () { /* ignore */ });
      }
    } else {
      var exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document);
    }
  }

  function openSidebar() {
    els.sidebar.hidden = false;
    els.btnToc.setAttribute('aria-pressed', 'true');
    els.sidebarBackdrop.classList.toggle('show', isNarrow());
    if (pdfDoc && fitMode === 'width') {
      window.requestAnimationFrame(function () {
        if (pdfDoc) renderPage(currentPage, true);
      });
    }
  }

  function closeSidebar() {
    var wasOpen = !els.sidebar.hidden;
    els.sidebar.hidden = true;
    els.btnToc.setAttribute('aria-pressed', 'false');
    els.sidebarBackdrop.classList.remove('show');
    if (wasOpen && pdfDoc && fitMode === 'width') {
      window.requestAnimationFrame(function () {
        if (pdfDoc) renderPage(currentPage, true);
      });
    }
  }

  function toggleSidebar() {
    if (els.sidebar.hidden) openSidebar();
    else closeSidebar();
  }

  async function resolveDest(doc, dest) {
    try {
      if (typeof dest === 'string') dest = await doc.getDestination(dest);
      if (!Array.isArray(dest) || !dest.length) return null;
      var ref = dest[0];
      if (typeof ref === 'number') return ref + 1;
      var index = await doc.getPageIndex(ref);
      return index + 1;
    } catch (e) {
      return null;
    }
  }

  function buildToc(doc, token) {
    return doc.getOutline().catch(function () { return null; }).then(function (outline) {
      if (token !== loadToken) return;
      els.tocContent.textContent = '';

      if (outline && outline.length) {
        els.sidebarTitle.textContent = '目录';

        function buildList(items, depth) {
          var ul = document.createElement('ul');
          if (depth === 0) ul.className = 'toc-outline';
          items.forEach(function (item) {
            var li = document.createElement('li');
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = item.title || '（无题）';
            btn.addEventListener('click', function () {
              resolveDest(doc, item.dest).then(function (pageNum) {
                if (pageNum) goToPage(pageNum);
                if (isNarrow()) closeSidebar();
              });
            });
            li.appendChild(btn);
            if (item.items && item.items.length) {
              li.appendChild(buildList(item.items, depth + 1));
            }
            ul.appendChild(li);
          });
          return ul;
        }

        els.tocContent.appendChild(buildList(outline, 0));
        return;
      }

      els.sidebarTitle.textContent = '页码';
      var grid = document.createElement('div');
      grid.className = 'toc-pages';
      for (var i = 1; i <= doc.numPages; i++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = String(i);
        b.dataset.page = String(i);
        b.addEventListener('click', function (event) {
          goToPage(parseInt(event.currentTarget.dataset.page, 10));
          if (isNarrow()) closeSidebar();
        });
        grid.appendChild(b);
      }
      els.tocContent.appendChild(grid);
      updateTocHighlight();
    });
  }

  function updateTocHighlight() {
    var buttons = els.tocContent.querySelectorAll('.toc-pages button');
    Array.prototype.forEach.call(buttons, function (btn) {
      if (parseInt(btn.dataset.page, 10) === currentPage) {
        btn.setAttribute('aria-current', 'true');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  function bindEvents() {
    Array.prototype.forEach.call(document.querySelectorAll('.book-switch button'), function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.book === currentBook) return;
        openBook(btn.dataset.book, 1);
      });
    });

    els.btnPrev.addEventListener('click', function () { goToPage(currentPage - 1); });
    els.btnNext.addEventListener('click', function () { goToPage(currentPage + 1); });

    els.pageInput.addEventListener('change', function () {
      var value = parseInt(els.pageInput.value, 10);
      if (!value) {
        els.pageInput.value = String(currentPage);
        return;
      }
      goToPage(value);
    });

    els.pageInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        els.pageInput.blur();
      }
    });

    els.btnZoomIn.addEventListener('click', function () { setZoom(scale * 1.2); });
    els.btnZoomOut.addEventListener('click', function () { setZoom(scale / 1.2); });
    els.btnFit.addEventListener('click', function () {
      if (!pdfDoc) return;
      fitMode = 'width';
      els.btnFit.setAttribute('aria-pressed', 'true');
      renderPage(currentPage, false);
    });
    els.btnToc.addEventListener('click', toggleSidebar);
    els.btnFull.addEventListener('click', toggleFullscreen);
    els.sidebarBackdrop.addEventListener('click', closeSidebar);

    document.addEventListener('fullscreenchange', function () {
      els.btnFull.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
    });

    document.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;

      switch (e.key) {
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          goToPage(currentPage - 1);
          break;
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault();
          goToPage(currentPage + 1);
          break;
        case 'Home':
          e.preventDefault();
          goToPage(1);
          break;
        case 'End':
          e.preventDefault();
          if (pdfDoc) goToPage(pdfDoc.numPages);
          break;
        case '+':
        case '=':
          setZoom(scale * 1.2);
          break;
        case '-':
        case '_':
          setZoom(scale / 1.2);
          break;
        case 'f':
        case 'F':
          toggleFullscreen();
          break;
        case 'Escape':
          if (!els.sidebar.hidden) closeSidebar();
          break;
      }
    });

    els.viewport.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (e.deltaY < 0) setZoom(scale * 1.1);
      else setZoom(scale / 1.1);
    }, { passive: false });

    var touchStartX = 0;
    var touchStartY = 0;
    els.viewport.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) {
        touchStartX = 0;
        return;
      }
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    els.viewport.addEventListener('touchend', function (e) {
      if (!touchStartX || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      var dy = e.changedTouches[0].clientY - touchStartY;
      touchStartX = 0;
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) goToPage(currentPage + 1);
      else goToPage(currentPage - 1);
    }, { passive: true });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (pdfDoc && fitMode === 'width') renderPage(currentPage, false);
      }, 180);
    });
  }

  function init() {
    bindEvents();
    var params = new URLSearchParams(window.location.search);
    var book = params.get('book');
    var page = parseInt(params.get('page'), 10) || 1;
    openBook(book && BOOKS[book] ? book : 'jianti', page);
  }

  init();
})();
