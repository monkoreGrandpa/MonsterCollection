// モンコレ図鑑 i18n.js（日本語 / English 切り替え。index.html から script.js より先に読み込み）
// 方針：データ(JSON)とロジックは日本語のまま触らず、画面に出る文字だけを data/i18n.json の辞書で差し替える。
//   exact    … 日本語の文そのまま → 英語（キャラ名・能力文・見出しなど）
//   patterns … 数字などが入る文の型。[正規表現, 英語テンプレート($1,$2…は英訳してから埋め込み)]
//   terms    … 辞書にない長い文の中に出てくる名前などを部分置換するための語（長い順に適用）
// 英訳が足りない文は日本語のまま表示される。コンソールで I18N.untranslated() を実行すると未訳の一覧が出る。
(function () {
  'use strict';

  var STORE_KEY = 'monster-bestiary-lang';
  var JP = /[ぁ-んァ-ヶ一-龠々ー]/;
  var JP_STRICT = /[ぁ-んァ-ヶ一-龠々]/;
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, TEMPLATE: 1 };

  var dict = null;          // 読み込み済みの辞書
  var patterns = [];        // [RegExp, template]
  var terms = [];           // [ja, en] 長い順
  var cache = new Map();
  var lang = 'ja';
  var textStore = new WeakMap();   // Text → {o: 元の日本語, s: 差し替え後}
  var attrStore = new WeakMap();   // Element → {attr: {o, s}}
  var observer = null;
  var pending = new Set();
  var scheduled = false;
  var readyCallbacks = [];

  function readQueryLang() {
    try { var q = new URLSearchParams(location.search).get('lang'); return q === 'en' || q === 'ja' ? q : null; } catch (_) { return null; }
  }
  function readStoredLang() {
    try { var s = localStorage.getItem(STORE_KEY); return s === 'en' || s === 'ja' ? s : null; } catch (_) { return null; }
  }

  // ---------- 翻訳本体 ----------
  function translateCore(text) {
    if (!text || !JP.test(text)) return text;
    if (dict.exact && Object.prototype.hasOwnProperty.call(dict.exact, text)) return dict.exact[text];
    // 「 · 」「 ｜ 」「 ・ 」で区切られた並びは、要素ごとに訳してつなぎ直す
    if (/ (?:·|｜|・) /.test(text)) {
      var segs = text.split(/( · | ｜ | ・ )/);
      return segs.map(function (p, idx) { return idx % 2 === 1 ? ({ ' · ': ' · ', ' ｜ ': ' | ', ' ・ ': ', ' })[p] : trimTranslate(p); }).join('');
    }
    for (var i = 0; i < patterns.length; i++) {
      var m = patterns[i][0].exec(text);
      if (m) {
        var tpl = patterns[i][1];
        return tpl.replace(/\$(\d)/g, function (_, n) { return translateCore(m[Number(n)] === undefined ? '' : m[Number(n)]); });
      }
    }
    // 複数文：「。」で区切って文ごとに訳す（能力紹介文・注記など）
    if (text.indexOf('。') >= 0) {
      var sents = text.split('。').map(function (x) { return x.trim(); }).filter(Boolean);
      var tl = sents.map(translateCore);
      if (tl.some(function (x, k) { return x !== sents[k]; })) return tl.join(' ');
    }
    // 複数行：行ごとに訳す
    if (text.indexOf('\n') >= 0) return text.split('\n').map(trimTranslate).join('\n');
    // 最後の手段：名前などの語だけ部分置換
    var res = text;
    for (var j = 0; j < terms.length; j++) { if (res.indexOf(terms[j][0]) >= 0) res = res.split(terms[j][0]).join(terms[j][1]); }
    return res;
  }

  function trimTranslate(p) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(p);
    return m[1] + translateCore(m[2]) + m[3];
  }

  function tr(text) {
    if (lang !== 'en' || !dict || text == null) return text;
    return toEn(text);
  }
  // 現在の表示言語に関わらず英語にした文字列を返す（検索用）。辞書未読込なら原文のまま。
  function toEn(text) {
    if (!dict || text == null) return text;
    var s = String(text);
    if (!JP.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    var out = m[1] + translateCore(m[2]) + m[3];
    if (cache.size > 5000) cache.clear();
    cache.set(s, out);
    return out;
  }

  // ---------- DOM の差し替え ----------
  function skipped(el) {
    return !el || (el.closest && el.closest('[translate="no"]')) || SKIP_TAGS[el.nodeName];
  }

  function applyText(node) {
    var cur = node.data, rec = textStore.get(node);
    if (rec && cur === rec.s) {
      if (lang !== 'en') { node.data = rec.o; textStore.delete(node); }
      return;
    }
    if (lang !== 'en') { if (rec) textStore.delete(node); return; }
    if (!JP.test(cur) || skipped(node.parentElement)) { if (rec) textStore.delete(node); return; }
    var out = toEn(cur);
    if (out !== cur) { textStore.set(node, { o: cur, s: out }); node.data = out; } else if (rec) textStore.delete(node);
  }

  function applyAttrs(el) {
    if (!el || el.nodeType !== 1 || skipped(el)) return;
    var rec = attrStore.get(el);
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute(a)) continue;
      var cur = el.getAttribute(a), r = rec && rec[a];
      if (r && cur === r.s) { if (lang !== 'en') { el.setAttribute(a, r.o); delete rec[a]; } continue; }
      if (lang !== 'en' || !JP.test(cur)) continue;
      var out = toEn(cur);
      if (out !== cur) { rec = rec || {}; rec[a] = { o: cur, s: out }; attrStore.set(el, rec); el.setAttribute(a, out); }
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { applyText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (skipped(root)) return; applyAttrs(root); }
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) applyText(n); else applyAttrs(n);
    }
  }

  var META_SEL = 'meta[name="description"], meta[property="og:title"], meta[property="og:description"], meta[name="twitter:title"], meta[name="twitter:description"]';
  var metaOrig = new Map();
  var titleOrig = null;
  function applyHead() {
    if (titleOrig === null) titleOrig = document.title;
    document.title = lang === 'en' ? toEn(titleOrig) : titleOrig;
    document.querySelectorAll(META_SEL).forEach(function (m) {
      if (!metaOrig.has(m)) metaOrig.set(m, m.getAttribute('content') || '');
      m.setAttribute('content', lang === 'en' ? toEn(metaOrig.get(m)) : metaOrig.get(m));
    });
  }

  function flush() {
    scheduled = false;
    if (lang !== 'en' || !dict) { pending.clear(); return; }
    var list = Array.from(pending); pending.clear();
    list.forEach(function (n) { if (n.isConnected) walk(n); });
  }
  function queue(node) {
    pending.add(node);
    if (!scheduled) { scheduled = true; (window.requestAnimationFrame || setTimeout)(flush); }
  }
  function startObserver() {
    if (observer || !window.MutationObserver) return;
    observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'characterData') queue(r.target);
        else if (r.type === 'attributes') queue(r.target);
        else r.addedNodes.forEach(queue);
      }
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRS });
  }

  function refreshAll() {
    cache.clear();
    walk(document.body);
    applyHead();
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach(function (b) {
      var on = b.getAttribute('data-lang') === lang;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('active', on);
    });
  }

  function setLang(next, opts) {
    if (next !== 'en' && next !== 'ja') return;
    lang = next;
    if (!(opts && opts.silent)) {
      try { localStorage.setItem(STORE_KEY, lang); } catch (_) {}
      try {
        var u = new URL(location.href);
        if (lang === 'en') u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      } catch (_) {}
    }
    if (lang === 'en') startObserver();
    refreshAll();
    window.dispatchEvent(new CustomEvent('languagechange-app', { detail: { lang: lang } }));
  }

  // ---------- 辞書の読み込み ----------
  function build(d) {
    dict = d || {};
    patterns = (dict.patterns || []).map(function (p) { return [new RegExp(p[0]), p[1]]; });
    terms = Object.keys(dict.terms || {}).map(function (k) { return [k, dict.terms[k]]; })
      .sort(function (a, b) { return b[0].length - a[0].length; });
    cache.clear();
    api.ready = true;
    readyCallbacks.splice(0).forEach(function (f) { try { f(); } catch (_) {} });
    if (lang === 'en') { startObserver(); refreshAll(); }
  }

  function loadDict() {
    fetch('data/i18n.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(build).catch(function (e) { console.warn('[i18n] 辞書を読み込めませんでした（日本語のまま表示します）', e); });
  }

  // 未訳の日本語（辞書に足す候補）を一覧にする
  function untranslated() {
    var found = {};
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
    while ((n = tw.nextNode())) {
      var t = n.data.trim();
      if (t && JP_STRICT.test(t) && !skipped(n.parentElement)) found[t] = 1;
    }
    document.body.querySelectorAll('*').forEach(function (el) {
      if (skipped(el)) return;
      ATTRS.forEach(function (a) { var v = el.getAttribute(a); if (v && JP_STRICT.test(v)) found[v.trim()] = 1; });
    });
    return Object.keys(found);
  }

  // alert / confirm / prompt も英語にする
  ['alert', 'confirm', 'prompt'].forEach(function (name) {
    var orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function (msg) { var a = Array.prototype.slice.call(arguments); a[0] = tr(msg); return orig.apply(window, a); };
  });

  var api = {
    ready: false,
    get lang() { return lang; },
    tr: tr,
    en: toEn,
    setLang: setLang,
    untranslated: untranslated,
    onReady: function (f) { if (api.ready) f(); else readyCallbacks.push(f); }
  };
  window.I18N = api;

  // ---------- 起動 ----------
  lang = readQueryLang() || readStoredLang() || 'ja';
  document.documentElement.lang = lang;

  function init() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-lang]');
      if (b) setLang(b.getAttribute('data-lang'));
    });
    document.querySelectorAll('[data-lang]').forEach(function (b) {
      var on = b.getAttribute('data-lang') === lang; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('active', on);
    });
    if (lang === 'en') startObserver();
    loadDict();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
