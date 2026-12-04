(function () {
  'use strict';

  var MV_SRC = 'vendor/model-viewer.min.js';
  var MESHOPT_SRC = new URL('vendor/meshopt_decoder.js', location.href).href;
  var ROMAN =['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  var app = document.getElementById('app');
  var DATA = null;
  var memo = {};          // posiciones de scroll por ruta
  var lastRoute = null;

  // ---------- utilidades ----------
  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function pad3(n) { return ('00' + n).slice(-3); }
  function col(id) {
    for (var i = 0; i < DATA.colecciones.length; i++) if (DATA.colecciones[i].id === id) return DATA.colecciones[i];
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2200);
  }
  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }
  var isIOSQuickLook = (function () {
    var a = document.createElement('a');
    return !!(a.relList && a.relList.supports && a.relList.supports('ar'));
  })();
  var isAndroid = /android/i.test(navigator.userAgent);
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 6l-6 6 6 6"/></svg>';
  var SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M6 12v7h12v-7"/></svg>';
  var GIRO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
  var FOTO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 16l5-5 4 4 3-3 5 5"/><circle cx="15.5" cy="9" r="1.4"/></svg>';
  var LUPA_MENOS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5h5"/></svg>';
  var LUPA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5"/></svg>';

  // Alto real de la pantalla (en iPhone 100vh incluye las barras de Safari)
  var lastW = 0, lastH = 0;
  function setAppH() {
    var w = window.innerWidth, h = window.innerHeight;
    if (w !== lastW || Math.abs(h - lastH) > 140 || !lastH) {
      document.documentElement.style.setProperty('--app-h', h + 'px');
      lastW = w; lastH = h;
    }
  }
  setAppH();
  window.addEventListener('resize', setAppH);

  // Tamaño de una pieza: misma superficie visual para todas, sea alta, ancha o redonda
  function dims(f, area, maxH, maxW) {
    var r = f.w / f.h;
    var w = Math.sqrt(area * r), h = Math.sqrt(area / r);
    if (h > maxH) { w *= maxH / h; h = maxH; }
    if (w > maxW) { h *= maxW / w; w = maxW; }
    return { w: Math.round(w), h: Math.round(h) };
  }
  function piece(o, area, maxH, maxW, extraClass) {
    var f = o.fotos[0];
    var a = area * (f.cut ? 1.3 : 1.25);  // los recortes llevan margen para la sombra
    var d = dims(f, a, maxH, maxW);
    return '<a class="it ' + (f.cut ? 'cut' : 'pic') + ' ' + (extraClass || '') + '" href="#/o/' + o.n + '">' +
      '<img class="fade" loading="lazy" decoding="async" src="' + f.s + '" width="' + d.w + '" height="' + d.h +
      '" style="width:' + d.w + 'px;height:' + d.h + 'px" alt="' + esc(o.titulo) + '"></a>';
  }
  function mini(o) {
    var f = o.fotos[0], d = dims(f, 2600, 56, 56);
    return '<span class="it ' + (f.cut ? 'cut' : 'pic') + '"><img class="fade" loading="lazy" src="' + f.s +
      '" style="width:' + d.w + 'px;height:' + d.h + 'px" alt=""></span>';
  }
  var SHOT = /[?&]captura/.test(location.search);  // capturas de prueba: sin animaciones ni carga diferida
  if (SHOT) document.documentElement.classList.add('shot');
  function wireFades(root) {
    if (SHOT) root.querySelectorAll('img[loading]').forEach(function (i) { i.loading = 'eager'; });
    root.querySelectorAll('img.fade').forEach(function (img) {
      if (img.complete && img.naturalWidth) img.classList.add('ok');
      else {
        img.addEventListener('load', function () { img.classList.add('ok'); });
        img.addEventListener('error', function () { img.classList.add('ok'); });
      }
    });
  }

  // ---------- vistas ----------
  function viewHome() {
    var html = '<div class="view"><header class="firma"><img src="firma.svg?v=4" alt="José Luis Gutiérrez" width="180" height="85"></header>';
    DATA.colecciones.forEach(function (c, i) {
      if (!c.obras.length) return;
      // en el carrusel van primero las obras con fotos nuevas en color
      var fresh = function (n) { return /\/n\d/.test(DATA.obras[n].fotos[0].s) ? 0 : 1; };
      c = { id: c.id, nombre: c.nombre, obras: c.obras.slice().sort(function (a, b) { return fresh(a) - fresh(b) || a - b; }) };
      html += '<section><div class="sec"><span class="num">' + ROMAN[i] + '</span><h2>' + esc(c.nombre) + '</h2>' +
        '<a class="all" href="#/c/' + c.id + '">ver ' + (c.id === 'mascaras' || c.id === 'figuras' ? 'todas' : 'todos') + '</a></div>' +
        '<div class="row" data-row="' + c.id + '">';
      var list = c.obras.slice(0, 14);
      list.forEach(function (n) { html += piece(DATA.obras[n], 8200, 150, 250); });
      if (c.obras.length > list.length) html += '<a class="more" href="#/c/' + c.id + '">y ' + (c.obras.length - list.length) + ' más</a>';
      html += '</div></section>';
      if (i < DATA.colecciones.length - 1) html += '<div class="shelf"></div>';
    });
    html += '</div>';
    return el(html);
  }

  function viewCollection(id) {
    var c = col(id);
    if (!c) return null;
    var html = '<div class="view"><nav class="bar"><a class="back" href="#/" aria-label="Volver al inicio">' + ARROW + '</a></nav>' +
      '<h1 class="ctitle">' + esc(c.nombre) + '</h1>' + (c.nota ? '<p class="nota">' + esc(c.nota) + '</p>' : '') +
      '<div class="count">' + c.obras.length + ' obras</div><div class="grid">';
    c.obras.forEach(function (n) { html += piece(DATA.obras[n], 7600, 132, 125); });
    html += '</div></div>';
    return el(html);
  }

  function viewObra(n) {
    var o = DATA.obras[n];
    if (!o) return null;
    var c = col(o.col);
    var idx = c.obras.indexOf(o.n);
    var prev = c.obras[idx - 1], next = c.obras[idx + 1];

    // primero la versión pequeña (suele estar ya en caché) y luego la mediana
    var slides = o.fotos.map(function (f, i) {
      return '<div class="slide ' + (f.cut ? 'cut' : 'pic') + '"><img ' + (i ? 'loading="lazy" ' : '') +
        'src="' + f.s + '" data-i="' + i + '" alt="' + esc(o.titulo) + ' — foto ' + (i + 1) + '"></div>';
    }).join('');
    var ticks = o.fotos.length > 1 ? o.fotos.map(function (_, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') : '';

    // 3D: un botón sobre la foto; "Ver en mi pared" solo aparece dentro del 3D
    var tools = '';
    if (o.modelo && hasWebGL()) tools += '<button class="ico3d" type="button" data-act="3d" aria-label="Ver la pieza en 3D">' + GIRO + '</button>';
    if (o.modelo && o.usdz && isIOSQuickLook) {
      tools += '<a class="pill ar" hidden rel="ar" href="' + o.usdz + '?v=3#allowsContentScaling=0"><img src="firma.svg" alt="">Ver en mi pared</a>';
    } else if (o.modelo && isAndroid) {
      var glb = new URL(o.ar || o.modelo, location.href).href;
      tools += '<a class="pill ar" hidden href="intent://arvr.google.com/scene-viewer/1.0?file=' + encodeURIComponent(glb) +
        '&mode=ar_preferred&title=' + encodeURIComponent(o.titulo) +
        '#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=' +
        encodeURIComponent(location.href) + ';end;">Ver en mi pared</a>';
    }

    var lams = '';
    if (o.laminas.length) {
      lams = '<div class="lams"><h3>Lámina original</h3><p>Cartulina del archivo donde se documentó la obra.</p><div class="t">' +
        o.laminas.map(function (l) {
          return '<button type="button" data-lam="' + l + '"><img loading="lazy" src="' + l + '" alt="Lámina original"></button>';
        }).join('') + '</div></div>';
    }

    var pn = '<nav class="pn">' +
      (prev ? '<a class="prev" href="#/o/' + prev + '">' + mini(DATA.obras[prev]) + '<span>Anterior</span></a>' : '<span></span>') +
      (next ? '<a class="next" href="#/o/' + next + '"><span>Siguiente</span>' + mini(DATA.obras[next]) + '</a>' : '<span></span>') +
      '</nav>';

    var html = '<div class="view"><div class="top">' +
      '<nav class="bar"><button class="back" type="button" data-act="back" aria-label="Volver">' + ARROW + '</button>' +
      '<a href="#/c/' + c.id + '">' + esc(c.nombre) + '</a></nav>' +
      '<div class="photos"><div class="stage">' + slides + '</div></div>' +
      '<div class="tools"><div class="tl">' + tools + '</div><div class="ticks">' + ticks + '</div>' +
      '<button class="ampliar" type="button" data-act="zoom" aria-label="Ampliar foto">' + LUPA + '</button></div>' +
      '<div class="label"><div class="no">OBRA ' + pad3(o.n) + '</div><h1>' + esc(o.titulo) + '</h1>' +
      (o.medidas ? '<div class="dim">' + esc(o.medidas) + '</div>' : '') + '</div>' +
      pn + '</div>' + lams + '</div>';
    var node = el(html);

    var stage = node.querySelector('.stage');
    var imgs = stage.querySelectorAll('img');
    var tk = node.querySelectorAll('.ticks i');
    var cur = 0;
    function upgrade(i) {
      var img = imgs[i], f = o.fotos[i];
      if (!img || img.dataset.up) return;
      img.dataset.up = 1;
      var hi = new Image();
      hi.onload = function () { img.src = f.m; };
      hi.src = f.m;
    }
    function current() { return Math.max(0, Math.min(imgs.length - 1, Math.round(stage.scrollLeft / (stage.clientWidth || 1)))); }
    upgrade(0);
    if (imgs[0].complete) upgrade(1); else imgs[0].addEventListener('load', function () { upgrade(1); });
    stage.addEventListener('scroll', function () {
      var i = current();
      if (i === cur) return;
      cur = i;
      tk.forEach(function (t, j) { t.classList.toggle('on', j === i); });
      upgrade(i); upgrade(i + 1);
    }, { passive: true });
    // ---- zoom dentro de la propia ficha (sin abrir otra pantalla) ----
    // dos dedos: ampliar; un dedo con zoom: mover; doble toque o lupa: ampliar / volver
    var Zi = { s: 1, x: 0, y: 0 }, zImg = null, zg = null, tapT = 0, tapX = 0, tapY = 0;
    var lupaBtn = node.querySelector('.ampliar');
    function zApply(anim) {
      if (!zImg) return;
      zImg.style.transition = anim ? 'transform .28s cubic-bezier(.2,.7,.3,1)' : 'none';
      zImg.style.transform = Zi.s === 1 && !Zi.x && !Zi.y ? '' : 'translate3d(' + Zi.x + 'px,' + Zi.y + 'px,0) scale(' + Zi.s + ')';
      var z = Zi.s > 1.02;
      stage.classList.toggle('zoomed', z);
      if (Zi.s > 1.4 && !zImg.dataset.big) {   // al ampliar, la foto a máxima resolución
        var im = zImg, f = o.fotos[+im.dataset.i], hi = new Image();
        im.dataset.big = 1; im.dataset.up = 1;
        hi.onload = function () { im.src = f.l; };
        hi.src = f.l;
      }
      lupaBtn.innerHTML = z ? LUPA_MENOS : LUPA;
      lupaBtn.setAttribute('aria-label', z ? 'Volver al tamaño normal' : 'Ampliar foto');
    }
    function zClamp() {
      var sl = zImg.parentNode;
      var mx = Math.max(0, (zImg.offsetWidth * Zi.s - sl.clientWidth) / 2);
      var my = Math.max(0, (zImg.offsetHeight * Zi.s - sl.clientHeight) / 2);
      Zi.x = Math.max(-mx, Math.min(mx, Zi.x)); Zi.y = Math.max(-my, Math.min(my, Zi.y));
    }
    function zBase() {   // centro de la foto sin mover
      var r = zImg.getBoundingClientRect();
      return { x: r.left + r.width / 2 - Zi.x, y: r.top + r.height / 2 - Zi.y };
    }
    function zTo(sc, cx, cy, anim) {   // ampliar dejando quieto el punto de pantalla (cx, cy)
      sc = Math.max(1, Math.min(5, sc));
      var b = zBase(), px = cx - b.x, py = cy - b.y, k = sc / Zi.s;
      Zi.x = px - (px - Zi.x) * k; Zi.y = py - (py - Zi.y) * k; Zi.s = sc;
      zClamp(); zApply(anim);
    }
    function zReset(anim) { Zi.s = 1; Zi.x = 0; Zi.y = 0; zApply(anim); }
    function zTarget() {
      var img = imgs[current()];
      if (img !== zImg) { if (zImg) { zReset(false); } zImg = img; Zi = { s: 1, x: 0, y: 0 }; }
      upgrade(current());
      return img;
    }
    function two(t) {
      return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2,
               d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1 };
    }
    stage.addEventListener('touchstart', function (e) {
      if (e.touches.length >= 2) {
        e.preventDefault();
        zTarget();
        var m = two(e.touches), b = zBase();
        zg = { pinch: true, d0: m.d, s0: Zi.s, px: (m.x - b.x - Zi.x) / Zi.s, py: (m.y - b.y - Zi.y) / Zi.s, bx: b.x, by: b.y };
      } else if (Zi.s > 1.02) {
        var t = e.touches[0];
        zg = { pinch: false, x0: t.clientX, y0: t.clientY, tx: Zi.x, ty: Zi.y, moved: false };
      } else zg = { pinch: false, x0: e.touches[0].clientX, y0: e.touches[0].clientY, free: true };
    }, { passive: false });
    stage.addEventListener('touchmove', function (e) {
      if (!zg) return;
      if (zg.pinch && e.touches.length >= 2) {
        e.preventDefault();
        var m = two(e.touches);
        Zi.s = Math.max(.9, Math.min(5.5, zg.s0 * m.d / zg.d0));
        Zi.x = m.x - zg.bx - zg.px * Zi.s; Zi.y = m.y - zg.by - zg.py * Zi.s;
        zApply(false);
      } else if (!zg.pinch && !zg.free) {
        e.preventDefault();
        var t = e.touches[0];
        zg.moved = zg.moved || Math.hypot(t.clientX - zg.x0, t.clientY - zg.y0) > 8;
        Zi.x = zg.tx + t.clientX - zg.x0; Zi.y = zg.ty + t.clientY - zg.y0;
        zClamp(); zApply(false);
      } else if (zg.free && Math.hypot(e.touches[0].clientX - zg.x0, e.touches[0].clientY - zg.y0) > 8) zg.moved = true;
    }, { passive: false });
    function zEnd(e) {
      if (!zg) return;
      if (zg.pinch) {
        if (e.touches.length === 1 && Zi.s > 1.02) {   // queda un dedo: seguir moviendo
          var t = e.touches[0];
          zg = { pinch: false, x0: t.clientX, y0: t.clientY, tx: Zi.x, ty: Zi.y, moved: true };
          return;
        }
        zg = null;
        if (Zi.s < 1.08) zReset(true); else { zClamp(); zApply(true); }
        return;
      }
      var was = zg; zg = null;
      if (was.moved || e.touches.length) return;
      // doble toque
      var ct = e.changedTouches[0], now = Date.now();
      if (now - tapT < 330 && Math.hypot(ct.clientX - tapX, ct.clientY - tapY) < 40) {
        e.preventDefault();
        zTarget();
        if (Zi.s > 1.02) zReset(true); else zTo(2.5, ct.clientX, ct.clientY, true);
        tapT = 0;
      } else { tapT = now; tapX = ct.clientX; tapY = ct.clientY; }
    }
    stage.addEventListener('touchend', zEnd);
    stage.addEventListener('touchcancel', zEnd);
    ['gesturestart', 'gesturechange'].forEach(function (t) {
      stage.addEventListener(t, function (e) { e.preventDefault(); });
    });
    // con ratón: doble clic y rueda; arrastrar para mover
    stage.addEventListener('dblclick', function (e) {
      zTarget();
      if (Zi.s > 1.02) zReset(true); else zTo(2.5, e.clientX, e.clientY, true);
    });
    stage.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && Zi.s <= 1.02 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault(); zTarget();
      zTo(Zi.s * Math.exp(-e.deltaY * .0025), e.clientX, e.clientY, false);
      if (Zi.s < 1.02) zReset(false);
    }, { passive: false });
    var md = null;
    stage.addEventListener('mousedown', function (e) { if (Zi.s > 1.02) { md = { x: e.clientX, y: e.clientY, tx: Zi.x, ty: Zi.y }; e.preventDefault(); } });
    window.addEventListener('mousemove', function (e) {
      if (!md || !zImg) return;
      Zi.x = md.tx + e.clientX - md.x; Zi.y = md.ty + e.clientY - md.y; zClamp(); zApply(false);
    });
    window.addEventListener('mouseup', function () { md = null; });
    node.addEventListener('click', function (e) {
      var t = e.target.closest('[data-i], [data-lam], [data-act]');
      if (!t) return;
      if (t.dataset.lam) {
        var ls = o.laminas.map(function (l) { return { m: l, l: l }; });
        return openLightbox(ls, o.laminas.indexOf(t.dataset.lam));
      }
      var act = t.dataset.act;
      if (act === 'zoom') {
        zTarget();
        var r = stage.getBoundingClientRect();
        if (Zi.s > 1.02) zReset(true); else zTo(2.5, r.left + r.width / 2, r.top + r.height / 2, true);
        return;
      }
      if (act === 'back') {
        if (lastRoute && lastRoute !== location.hash) history.back();
        else location.hash = '#/c/' + c.id;
      } else if (act === 'share') {
        var url = location.href;
        if (navigator.share) navigator.share({ title: o.titulo + ' · José Luis Gutiérrez', url: url }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Enlace copiado'); });
        else prompt('Copia este enlace', url);
      } else if (act === '3d') {
        toggle3D(node, o, t);
      }
    });
    if (SHOT && /[?&]3d/.test(location.search) && o.modelo) {
      setTimeout(function () { var b = node.querySelector('[data-act="3d"]'); if (b) b.click(); }, 50);
    }
    return node;
  }

  // ---------- visor 3D (se carga solo si se pide) ----------
  var mvPromise = null;
  function loadMV() {
    if (!mvPromise) {
      mvPromise = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.type = 'module'; s.src = MV_SRC; s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      }).then(function () { return customElements.whenDefined('model-viewer'); }).then(function () {
        // los modelos van comprimidos con meshopt
        customElements.get('model-viewer').meshoptDecoderLocation = MESHOPT_SRC;
      });
    }
    return mvPromise;
  }
  function toggle3D(node, o, btn) {
    var photos = node.querySelector('.photos');
    var v = node.querySelector('.viewer');
    var ar = node.querySelector('.pill.ar'), extra = node.querySelectorAll('.tools .ticks, .tools .ampliar');
    var on = !v;
    photos.hidden = on;
    if (ar) ar.hidden = !on;
    extra.forEach(function (x) { x.style.visibility = on ? 'hidden' : ''; });
    btn.innerHTML = on ? FOTO : GIRO;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-label', on ? 'Volver a las fotos' : 'Ver la pieza en 3D');
    if (!on) { v.remove(); return; }
    v = el('<div class="viewer"><div class="loading">Cargando la pieza…</div></div>');
    photos.parentNode.insertBefore(v, photos);
    loadMV().then(function () {
      var mv = document.createElement('model-viewer');
      mv.setAttribute('src', o.modelo);
      mv.setAttribute('alt', o.titulo + ' en 3D');
      mv.setAttribute('camera-controls', '');
      mv.setAttribute('touch-action', 'none');
      mv.setAttribute('interaction-prompt', 'none');
      mv.setAttribute('shadow-intensity', '0.9');
      mv.setAttribute('shadow-softness', '0.8');
      mv.setAttribute('exposure', '1.05');
      mv.setAttribute('environment-image', 'neutral');
      // las máscaras están huecas por detrás: no se deja girar hasta verlas por dentro
      var hueca = o.col === 'mascaras';
      // se gira libremente hasta 50°; si se fuerza hacia los lados cede hasta 65°
      // y al soltar vuelve a 50° como un muelle (más allá la pieza se ve hueca)
      var TH = hueca ? 65 : 1000, TS = hueca ? 50 : 1000;
      // arriba/abajo: las máscaras se ven desde abajo hasta 125° (muelle hasta 140°); las figuras casi entera
      var PH = hueca ? [25, 140] : [5, 175], PS = hueca ? [35, 125] : PH;
      mv.setAttribute('camera-orbit', '0deg 82deg 118%');
      mv.setAttribute('min-camera-orbit', (hueca ? -TH + 'deg' : 'auto') + ' ' + PH[0] + 'deg auto');
      mv.setAttribute('max-camera-orbit', (hueca ? TH + 'deg' : 'auto') + ' ' + PH[1] + 'deg auto');
      mv.setAttribute('interpolation-decay', '90');
      // al soltar, si se ha pasado del límite suave vuelve como un muelle
      var down = 0, springT = 0;
      function spring() {
        if (down) return;
        var c = mv.getCameraOrbit();
        var th = c.theta * 180 / Math.PI, ph = c.phi * 180 / Math.PI;
        var th2 = Math.max(-TS, Math.min(TS, th)), ph2 = Math.max(PS[0], Math.min(PS[1], ph));
        if (Math.abs(th2 - th) > .5 || Math.abs(ph2 - ph) > .5) {
          mv.cameraOrbit = th2.toFixed(1) + 'deg ' + ph2.toFixed(1) + 'deg ' + c.radius + 'm';
        }
      }
      mv.addEventListener('pointerdown', function () { down++; clearTimeout(springT); });
      ['pointerup', 'pointercancel'].forEach(function (t) {
        mv.addEventListener(t, function () { down = Math.max(0, down - 1); clearTimeout(springT); springT = setTimeout(spring, 120); });
      });
      mv.addEventListener('camera-change', function (e) {
        if (e.detail && e.detail.source === 'user-interaction' && !down) { clearTimeout(springT); springT = setTimeout(spring, 150); }
      });
      mv.innerHTML = '<div slot="progress-bar" style="display:none"></div>';
      mv.addEventListener('load', function () {
        if (SHOT) console.log('MODELO CARGADO ' + o.modelo);
        var l = v.querySelector('.loading'); if (l) l.remove();
        // caras por las dos partes: en los bordes no se ve a través de la pieza
        try { mv.model.materials.forEach(function (m) { m.setDoubleSided(true); }); } catch (err) {}
        var h = el('<div class="hint">Arrastra para girarla · pellizca para acercar</div>');
        v.appendChild(h);
        setTimeout(function () { h.style.opacity = 0; }, 3500);
      });
      mv.addEventListener('error', function (ev) {
        if (SHOT) console.log('MODELO ERROR ' + JSON.stringify(ev.detail && ev.detail.type));
        var l = v.querySelector('.loading'); if (l) l.textContent = 'No se ha podido cargar el modelo';
      });
      v.appendChild(mv);
    }).catch(function () {
      var l = v.querySelector('.loading'); if (l) l.textContent = 'No se ha podido cargar el visor 3D';
    });
  }

  // ---------- visor de fotos a pantalla completa ----------
  // Zoom con dos dedos, doble toque, rueda o botones +/-; arrastrar para mover.
  // Sin zoom: deslizar a los lados cambia de foto y hacia abajo cierra.
  var lb = document.getElementById('lb');
  var lbStage = lb.querySelector('.lb-stage');
  var lbImg = lbStage.querySelector('img');
  var lbN = lb.querySelector('.lb-n');
  var lbList = [], lbIdx = 0, lbTok = 0;
  var Z = { s: 1, x: 0, y: 0 }, MAXS = 5;

  function apply(anim) {
    lbImg.classList.toggle('anim', !!anim);
    lbImg.style.transform = 'translate3d(' + Z.x + 'px,' + Z.y + 'px,0) scale(' + Z.s + ')';
    lb.classList.toggle('zoomed', Z.s > 1.02);
  }
  function clampZ() {
    var mx = Math.max(0, (lbImg.offsetWidth * Z.s - lbStage.clientWidth) / 2);
    var my = Math.max(0, (lbImg.offsetHeight * Z.s - lbStage.clientHeight) / 2);
    Z.x = Math.max(-mx, Math.min(mx, Z.x));
    Z.y = Math.max(-my, Math.min(my, Z.y));
  }
  // zoom manteniendo fijo el punto (px, py), medido desde el centro de la pantalla
  function zoomTo(s, px, py, anim) {
    s = Math.max(1, Math.min(MAXS, s));
    var k = s / Z.s;
    Z.x = px - (px - Z.x) * k; Z.y = py - (py - Z.y) * k; Z.s = s;
    clampZ(); apply(anim);
  }
  function resetZ(anim) { Z.s = 1; Z.x = 0; Z.y = 0; apply(anim); }
  function rel(p) {
    var r = lbStage.getBoundingClientRect();
    return { x: p.x - r.left - r.width / 2, y: p.y - r.top - r.height / 2 };
  }
  function show(i) {
    lbIdx = (i + lbList.length) % lbList.length;
    var f = lbList[lbIdx], tok = ++lbTok;
    resetZ(false);
    lbImg.src = f.m;
    if (f.l !== f.m) {
      var hi = new Image();
      hi.onload = function () { if (tok === lbTok) lbImg.src = f.l; };
      hi.src = f.l;
    }
    var many = lbList.length > 1;
    lb.querySelector('.lb-prev').hidden = !many;
    lb.querySelector('.lb-next').hidden = !many;
    lbN.textContent = many ? (lbIdx + 1) + ' / ' + lbList.length : '';
  }
  function openLightbox(list, i) {
    lbList = list; lb.hidden = false; lb.style.setProperty('--lbo', 1);
    document.body.style.overflow = 'hidden';
    show(i || 0);
    history.pushState({ lb: 1 }, '');
  }
  function closeLightbox() {
    if (lb.hidden) return;
    lb.hidden = true; document.body.style.overflow = ''; lbImg.removeAttribute('src'); lbTok++;
  }

  // pellizco que empieza fuera del visor (sobre la foto de la ficha)
  function mid(t) { return rel({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }); }
  function pinchStart(t) {
    var m = mid(t);
    return { d0: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1, s0: Z.s,
             px: (m.x - Z.x) / Z.s, py: (m.y - Z.y) / Z.s };
  }
  function pinchMove(p, t) {
    var m = mid(t), d = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    Z.s = Math.max(.85, Math.min(MAXS * 1.15, p.s0 * d / p.d0));
    Z.x = m.x - p.px * Z.s; Z.y = m.y - p.py * Z.s;
    apply(false);
  }
  function pinchEnd() { if (Z.s < 1.05) resetZ(true); else zoomTo(Z.s, 0, 0, true); }

  var pts = new Map(), g = null, lastTap = { t: 0, x: 0, y: 0 };
  function startGesture() {
    var a = Array.from(pts.values());
    if (a.length >= 2) {
      var m = rel({ x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 });
      g = { pinch: true, d0: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, s0: Z.s,
            px: (m.x - Z.x) / Z.s, py: (m.y - Z.y) / Z.s, moved: true };
    } else if (a.length === 1) {
      g = { pinch: false, x0: a[0].x, y0: a[0].y, tx: Z.x, ty: Z.y, moved: false, t: Date.now() };
    } else g = null;
  }
  lbStage.addEventListener('pointerdown', function (e) {
    try { lbStage.setPointerCapture(e.pointerId); } catch (err) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    startGesture();
  });
  lbStage.addEventListener('pointermove', function (e) {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    var a = Array.from(pts.values());
    if (g.pinch && a.length >= 2) {
      var d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      var m = rel({ x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 });
      Z.s = Math.max(.85, Math.min(MAXS * 1.15, g.s0 * d / g.d0));
      Z.x = m.x - g.px * Z.s; Z.y = m.y - g.py * Z.s;
      apply(false);
      return;
    }
    var dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.moved && Math.hypot(dx, dy) > 8) g.moved = true;
    if (!g.moved) return;
    if (Z.s > 1.02) {
      Z.x = g.tx + dx; Z.y = g.ty + dy; clampZ(); apply(false);
    } else {
      // sin zoom: la foto sigue al dedo (a los lados para cambiar, abajo para cerrar)
      if (g.dir == null) g.dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
      lb.classList.add('dragging');
      if (g.dir === 'h' && lbList.length > 1) { Z.x = dx; Z.y = 0; }
      else if (g.dir === 'v') { Z.x = 0; Z.y = Math.max(0, dy); lb.style.setProperty('--lbo', Math.max(.35, 1 - Z.y / 400)); }
      apply(false);
    }
  });
  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    var was = g;
    if (pts.size) { startGesture(); return; }   // queda un dedo: pasa a mover
    g = null;
    lb.classList.remove('dragging');
    if (!was) return;
    if (was.pinch) {
      if (Z.s < 1.05) resetZ(true); else zoomTo(Z.s, 0, 0, true);
      return;
    }
    if (!was.moved) {   // toque: doble toque acerca o vuelve
      var now = Date.now();
      if (now - lastTap.t < 330 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
        if (Z.s > 1.02) resetZ(true);
        else { var p = rel({ x: e.clientX, y: e.clientY }); zoomTo(2.5, p.x, p.y, true); }
        lastTap.t = 0;
      } else lastTap = { t: now, x: e.clientX, y: e.clientY };
      return;
    }
    if (Z.s > 1.02) return;
    var dx = e.clientX - was.x0, dy = e.clientY - was.y0;
    if (was.dir === 'h' && lbList.length > 1 && Math.abs(dx) > 60) {
      var w = lbStage.clientWidth;
      Z.x = dx > 0 ? w : -w; apply(true);
      setTimeout(function () { show(lbIdx + (dx > 0 ? -1 : 1)); }, 200);
    } else if (was.dir === 'v' && dy > 110) {
      history.back();
    } else {
      lb.style.setProperty('--lbo', 1); resetZ(true);
    }
  }
  lbStage.addEventListener('pointerup', endPointer);
  lbStage.addEventListener('pointercancel', endPointer);
  lbStage.addEventListener('wheel', function (e) {
    e.preventDefault();
    var p = rel({ x: e.clientX, y: e.clientY });
    zoomTo(Z.s * Math.exp(-e.deltaY * .0025), p.x, p.y, false);
  }, { passive: false });
  // Safari: que el pellizco no amplíe la página entera
  ['gesturestart', 'gesturechange'].forEach(function (t) {
    lb.addEventListener(t, function (e) { e.preventDefault(); });
  });
  lb.querySelectorAll('[data-z]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.dataset.z === '1' ? 1.8 : 1 / 1.8;
      if (Z.s * k <= 1.02) resetZ(true); else zoomTo(Z.s * k, 0, 0, true);
    });
  });
  lb.querySelector('.lb-prev').addEventListener('click', function () { show(lbIdx - 1); });
  lb.querySelector('.lb-next').addEventListener('click', function () { show(lbIdx + 1); });
  lb.querySelector('.lb-x').addEventListener('click', function () { history.back(); });
  window.addEventListener('popstate', function () { if (!lb.hidden) closeLightbox(); });
  document.addEventListener('keydown', function (e) {
    if (lb.hidden) return;
    if (e.key === 'Escape') history.back();
    else if (e.key === 'ArrowLeft' && lbList.length > 1) show(lbIdx - 1);
    else if (e.key === 'ArrowRight' && lbList.length > 1) show(lbIdx + 1);
  });

  // ---------- rutas ----------
  function saveScroll() {
    if (lastRoute == null) return;
    var rows = {};
    app.querySelectorAll('[data-row]').forEach(function (r) { rows[r.dataset.row] = r.scrollLeft; });
    memo[lastRoute] = { y: window.scrollY, rows: rows };
  }
  function render() {
    if (!lb.hidden) closeLightbox();
    var h = location.hash || '#/';
    saveScroll();
    var m, node = null, title = 'José Luis Gutiérrez';
    if ((m = h.match(/^#\/o\/(\d+)/))) {
      node = viewObra(parseInt(m[1], 10));
      if (node) title = DATA.obras[parseInt(m[1], 10)].titulo + ' · José Luis Gutiérrez';
    } else if ((m = h.match(/^#\/c\/([a-z]+)/))) {
      node = viewCollection(m[1]);
      if (node) title = col(m[1]).nombre + ' · José Luis Gutiérrez';
    }
    if (!node) node = viewHome();
    app.replaceChildren(node);
    wireFades(node);
    document.title = title;
    var s = memo[h];
    if (s) {
      node.querySelectorAll('[data-row]').forEach(function (r) { r.scrollLeft = s.rows[r.dataset.row] || 0; });
      window.scrollTo(0, s.y);
    } else window.scrollTo(0, 0);
    lastRoute = h;
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', render);

  fetch('data/obras.json').then(function (r) { return r.json(); }).then(function (d) {
    DATA = d;
    render();
  }).catch(function () {
    app.innerHTML = '<p style="padding:40px 20px">No se ha podido cargar el archivo. Prueba a recargar la página.</p>';
  });
})();
