// モンコレ図鑑 snow.js：雪が降る演出（画面全体に重ねる canvas。クリックはじゃましない）
// ・右上の「❄ 雪」ボタンで ON/OFF（選んだ状態は端末に保存）
// ・「視差・動きを減らす」設定の端末では、最初は OFF
// ・タブが裏にあるときは止める
(function () {
  'use strict';
  var KEY = 'monster-bestiary-snow';
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
  function readPref() { try { var v = localStorage.getItem(KEY); return v === 'on' || v === 'off' ? v : null; } catch (_) { return null; } }
  function savePref(v) { try { localStorage.setItem(KEY, v); } catch (_) {} }

  var on = (readPref() || (reduce ? 'off' : 'on')) === 'on';
  var canvas, ctx, flakes = [], w = 0, h = 0, dpr = 1, raf = 0, last = 0, btn;

  function count() { return Math.max(36, Math.min(110, Math.round(w / 12))); }
  function make(initial) {
    var r = Math.random() * 3 + 1;                      // 大きさ（手前ほど大きく速い）
    return { x: Math.random() * w, y: initial ? Math.random() * h : -r * 2, r: r,
      v: 22 + r * 14 + Math.random() * 14,                  // 落ちる速さ px/秒
      a: 0.35 + Math.random() * 0.5, ph: Math.random() * 6.28, sw: 8 + Math.random() * 18 };
  }
  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = count();
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }
  function frame(t) {
    raf = 0;
    if (!on || document.hidden) return;
    var dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    ctx.clearRect(0, 0, w, h);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.v * dt; f.ph += dt * 1.1;
      var x = f.x + Math.sin(f.ph) * f.sw;
      if (f.y > h + 6) { flakes[i] = make(false); continue; }
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && on && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } if (ctx) ctx.clearRect(0, 0, w, h); }

  function label() {
    if (!btn) return;
    var en = document.documentElement.lang === 'en';
    btn.textContent = '❄ ' + (en ? 'Snow' : '雪');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = en ? (on ? 'Turn snow off' : 'Turn snow on') : (on ? '雪の演出をオフにする' : '雪の演出をオンにする');
  }
  function setOn(v, save) {
    on = v; if (save) savePref(on ? 'on' : 'off');
    if (canvas) canvas.style.display = on ? '' : 'none';
    label(); if (on) start(); else stop();
  }

  function init() {
    canvas = document.createElement('canvas');
    canvas.className = 'snow-canvas'; canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    var host = document.querySelector('.lang-switch');
    if (host) {
      btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'snow-toggle';
      btn.addEventListener('click', function () { setOn(!on, true); });
      host.insertBefore(btn, host.firstChild);
    }
    resize(); setOn(on, false);
    window.addEventListener('resize', function () { resize(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
    window.addEventListener('languagechange-app', label);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
