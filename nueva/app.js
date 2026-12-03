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
    var a = area * (f.cut ? 1 : 1.25);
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
    var html = '<div class="view"><header class="firma"><img src="firma.svg" alt="José Luis Gutiérrez" width="180" height="83"></header>';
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
    var html = '<div class="view"><nav class="bar"><a href="#/">Volver</a></nav>' +
      '<h1 class="ctitle">' + esc(c.nombre) + '</h1><div class="count">' + c.obras.length + ' obras</div><div class="grid">';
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

    var slides = o.fotos.map(function (f, i) {
      return '<div class="slide ' + (f.cut ? 'cut' : 'pic') + '"><img class="fade" ' + (i ? 'loading="lazy" ' : '') +
        'decoding="async" src="' + f.l + '" data-full="' + f.l + '" alt="' + esc(o.titulo) + ' — foto ' + (i + 1) + '"></div>';
    }).join('');
    var ticks = o.fotos.length > 1 ? o.fotos.map(function (_, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') : '';

    var acts = '';
    if (o.modelo && hasWebGL()) acts += '<button class="b p" type="button" data-act="3d">Girar en 3D</button>';
    if (o.modelo && o.usdz && isIOSQuickLook) {
      acts += '<a class="b" rel="ar" href="' + o.usdz + '#allowsContentScaling=0"><img src="firma.svg" alt="">Ver en mi pared</a>';
    } else if (o.modelo && isAndroid) {
      var glb = new URL(o.ar || o.modelo, location.href).href;
      var back = location.href;
      acts += '<a class="b" href="intent://arvr.google.com/scene-viewer/1.0?file=' + encodeURIComponent(glb) +
        '&mode=ar_preferred&title=' + encodeURIComponent(o.titulo) +
        '#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=' +
        encodeURIComponent(back) + ';end;">Ver en mi pared</a>';
    }
    acts += '<button class="b share" type="button" data-act="share">Enviar</button>';

    var lams = '';
    if (o.laminas.length) {
      lams = '<div class="lams"><h3>Lámina original</h3><p>Cartulina del archivo donde se documentó la obra.</p><div class="t">' +
        o.laminas.map(function (l) {
          return '<button type="button" data-full="' + l + '"><img loading="lazy" src="' + l + '" alt="Lámina original"></button>';
        }).join('') + '</div></div>';
    }

    var pn = '<nav class="pn">' +
      (prev ? '<a class="prev" href="#/o/' + prev + '">' + mini(DATA.obras[prev]) + '<span>Anterior</span></a>' : '') +
      (next ? '<a class="next" href="#/o/' + next + '">' + mini(DATA.obras[next]) + '<span>Siguiente</span></a>' : '') +
      '</nav>';

    var html = '<div class="view"><nav class="bar"><button type="button" data-act="back">Volver</button><a href="#/c/' + c.id + '">' + esc(c.nombre) + '</a></nav>' +
      '<div class="stage">' + slides + '</div><div class="ticks">' + ticks + '</div>' +
      '<div class="label"><div class="no">OBRA ' + pad3(o.n) + '</div><h1>' + esc(o.titulo) + '</h1>' +
      (o.medidas ? '<div class="dim">' + esc(o.medidas) + '</div>' : '') + '</div>' +
      '<div class="acts">' + acts + '</div>' + lams + pn + '</div>';
    var node = el(html);

    // indicador de foto actual
    var stage = node.querySelector('.stage');
    var tk = node.querySelectorAll('.ticks i');
    if (tk.length) {
      stage.addEventListener('scroll', function () {
        var i = Math.round(stage.scrollLeft / stage.clientWidth);
        tk.forEach(function (t, j) { t.classList.toggle('on', j === i); });
      }, { passive: true });
    }
    node.addEventListener('click', function (e) {
      var t = e.target.closest('[data-full], [data-act]');
      if (!t) return;
      if (t.dataset.full) return openLightbox(t.dataset.full);
      var act = t.dataset.act;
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
    var stage = node.querySelector('.stage'), ticks = node.querySelector('.ticks');
    var v = node.querySelector('.viewer');
    if (v) {
      v.remove(); stage.hidden = false; ticks.hidden = false; btn.textContent = 'Girar en 3D';
      return;
    }
    v = el('<div class="viewer"><div class="loading">Cargando la pieza…</div></div>');
    stage.hidden = true; ticks.hidden = true;
    stage.parentNode.insertBefore(v, stage);
    btn.textContent = 'Ver fotos';
    loadMV().then(function () {
      var mv = document.createElement('model-viewer');
      mv.setAttribute('src', o.modelo);
      mv.setAttribute('alt', o.titulo + ' en 3D');
      mv.setAttribute('camera-controls', '');
      mv.setAttribute('touch-action', 'pan-y');
      mv.setAttribute('interaction-prompt', 'none');
      mv.setAttribute('shadow-intensity', '0.9');
      mv.setAttribute('shadow-softness', '0.8');
      mv.setAttribute('exposure', '1.05');
      mv.setAttribute('environment-image', 'neutral');
      mv.setAttribute('camera-orbit', '0deg 82deg auto');
      mv.setAttribute('min-camera-orbit', 'auto 20deg auto');
      mv.setAttribute('max-camera-orbit', 'auto 160deg auto');
      mv.innerHTML = '<div slot="progress-bar" style="display:none"></div>';
      mv.addEventListener('load', function () {
        if (SHOT) console.log('MODELO CARGADO ' + o.modelo);
        var l = v.querySelector('.loading'); if (l) l.remove();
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
  var lb = document.getElementById('lb');
  var lbImg = lb.querySelector('img');
  function openLightbox(src) {
    lbImg.src = src; lb.classList.remove('zoom'); lb.hidden = false;
    document.body.style.overflow = 'hidden';
    history.pushState({ lb: 1 }, '');
  }
  function closeLightbox() {
    if (lb.hidden) return;
    lb.hidden = true; document.body.style.overflow = ''; lbImg.removeAttribute('src');
  }
  lb.querySelector('.lb-x').addEventListener('click', function () { history.back(); });
  var lastTap = 0;
  lbImg.addEventListener('click', function (e) {
    var now = Date.now();
    if (now - lastTap < 320) {
      var sc = lb.querySelector('.lb-scroll');
      var r = lbImg.getBoundingClientRect();
      var fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      lb.classList.toggle('zoom');
      if (lb.classList.contains('zoom')) {
        requestAnimationFrame(function () {
          sc.scrollLeft = fx * lbImg.offsetWidth - sc.clientWidth / 2;
          sc.scrollTop = fy * lbImg.offsetHeight - sc.clientHeight / 2;
        });
      }
    }
    lastTap = now;
  });
  window.addEventListener('popstate', function () { if (!lb.hidden) closeLightbox(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !lb.hidden) history.back(); });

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
