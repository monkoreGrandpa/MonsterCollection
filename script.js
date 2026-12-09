// モンスター図鑑 script.js（index.html から読み込み）
// データは data/characters.json、画像は images/、デザインは style.css にあります。
    'use strict';

    window.addEventListener('unhandledrejection', function (event) {
      const body = document.getElementById('catalog-body');
      if (body) body.innerHTML = '<div class="empty muted">データを読み込めませんでした。ページを再読み込みしてください。</div>';
      console.error(event.reason);
    });
    // ===== カテゴリ切り替え（キャラ図鑑 / ボス戦） =====
    // data-tab="chars" / "boss" を付けた欄を、選んだカテゴリの分だけ表示する。JSが動かない場合は全部表示される。
    (function () {
      const tabs = Array.from(document.querySelectorAll('[data-tab-target]'));
      const panels = Array.from(document.querySelectorAll('[data-tab]'));
      if (!tabs.length) return;
      const TAB_HINTS = {"chars": "キャラ図鑑：HP・攻撃力・出現率を調べられます。名前で検索して、レベルや凸を入れると計算後のステータスが出ます。", "ability": "特殊能力キャラ：固有能力を持つキャラ（伝説・幻・ボス）を、能力の内容つきで一覧できます。", "boss": "ボス戦：ボスイベントの開催時間と、レイドボスの難易度ごとの推奨DPS・ボスHPを見られます。", "upgrades": "アップグレード：1〜9のカードを押すと、レベルごとの効果と必要金額の表が開きます。いまのレベルから目標までの金額も計算できます。", "shop": "ショップ：ブイバックスで買える商品の価格です。「買う予定」にチェックすると合計が出ます。"};
    const HASH_TABS = { '#shop': 'shop', '#shop-heading': 'shop', '#boss': 'boss', '#raid-boss': 'boss', '#raid-boss-heading': 'boss', '#ability': 'ability', '#ability-chars': 'ability', '#ability-heading': 'ability', '#upgrades': 'upgrades', '#upgrades-heading': 'upgrades', '#chars': 'chars', '#catalog-heading': 'chars' };
      function select(name) {
        tabs.forEach(function (tab) {
          const on = tab.dataset.tabTarget === name;
          tab.setAttribute('aria-selected', on ? 'true' : 'false');
          tab.classList.toggle('active', on);
          tab.tabIndex = on ? 0 : -1;
          if (on) { try { tab.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (_) {} }
        });
        panels.forEach(function (panel) { panel.classList.toggle('tab-hidden', panel.dataset.tab !== name); });
        document.documentElement.dataset.activeTab = name;
        const hintEl = document.getElementById('tab-hint'); if (hintEl) hintEl.textContent = TAB_HINTS[name] || '';
        try { localStorage.setItem('monster-bestiary-tab', name); } catch (_) {}
      }
      function setHash(name) {
        // 詳細画面のリンク（#m=...）には触らない
        if (location.hash.indexOf('#m=') === 0) return;
        try { history.replaceState(history.state, '', name === 'chars' ? location.pathname + location.search : '#' + name); } catch (_) {}
      }
      function fromHash() {
        return HASH_TABS[location.hash] || null;
      }
      function applyHash(scroll) {
        const name = fromHash(); if (!name) return;
        select(name);
        const target = document.getElementById(location.hash.slice(1));
        if (scroll && target) setTimeout(function () { target.scrollIntoView({ block: 'start' }); }, 0);
      }
      tabs.forEach(function (tab, index) {
        tab.addEventListener('click', function () { select(tab.dataset.tabTarget); setHash(tab.dataset.tabTarget); });
        tab.addEventListener('keydown', function (event) {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
          const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
          next.focus(); next.click(); event.preventDefault();
        });
      });
      window.addEventListener('hashchange', function () { applyHash(true); });
      select('chars');
      applyHash(true);
      // 開き直したときは、前回見ていたタブから始める（URLに #xxx が付いているときはそちらを優先）
      if (!location.hash) {
        let saved = null; try { saved = localStorage.getItem('monster-bestiary-tab'); } catch (_) {}
        if (saved && saved !== 'chars' && tabs.some(function (t) { return t.dataset.tabTarget === saved; })) select(saved);
      }
    })();


    // ===== アップグレード表（data/upgrades.json） =====
    // スキルツリーのアップグレード（効果の変化・必要金額）を表にして描画する。
    (function () {
      const root = document.getElementById('upgrade-list');
      if (!root) return;
      const UNITS = [['Sp', 1e24], ['Sx', 1e21], ['Qi', 1e18], ['Qa', 1e15], ['T', 1e12], ['B', 1e9], ['M', 1e6], ['K', 1e3]];
      const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
      function parseCost(s) {
        const m = /^([\d.]+)\s*([A-Za-z]*)$/.exec(String(s).trim());
        if (!m) return NaN;
        const unit = UNITS.find(function (u) { return u[0] === m[2]; });
        return parseFloat(m[1]) * (unit ? unit[1] : 1);
      }
      function formatCost(n) {
        if (!isFinite(n) || n <= 0) return '—';
        for (let i = 0; i < UNITS.length; i++) {
          if (n >= UNITS[i][1]) return String(+(n / UNITS[i][1]).toPrecision(4)) + UNITS[i][0];
        }
        return String(Math.round(n));
      }
      function render(data) {
        const ups = data.upgrades.map(function (u) {
          let sum = 0;
          const rows = u.levels.map(function (lv) { sum += parseCost(lv.cost); return { lv: lv, cum: sum }; });
          return { u: u, rows: rows, total: sum };
        });
        let html = '<div class="up-scroll"><table class="up-table up-summary"><thead><tr><th>#</th><th>アップグレード</th><th>最大レベル</th><th>最大時の効果</th><th>合計金額（概算）</th></tr></thead><tbody>';
        ups.forEach(function (x, i) {
          html += '<tr><td>' + (i + 1) + '</td><th scope="row"><a href="#up-' + esc(x.u.id) + '" data-up-link="' + i + '"><img src="' + esc(x.u.icon) + '" alt="" width="28" height="28" loading="lazy"> ' + esc(x.u.name) + '</a></th>'
            + '<td>Lv.' + x.u.max_level + '</td><td>' + esc(x.u.stat_name) + ' ' + esc(x.u.max_effect) + '</td><td>' + esc(formatCost(x.total)) + '</td></tr>';
        });
        html += '</tbody></table></div>';
        html += '<div class="up-grid">';
        ups.forEach(function (x, i) {
          html += '<button type="button" class="up-open" data-up="' + i + '"><img src="' + esc(x.u.icon) + '" alt="" width="48" height="46" loading="lazy">'
            + '<span class="up-title"><strong>' + (i + 1) + '. ' + esc(x.u.name) + '</strong><small>' + esc(x.u.stat_name) + ' ' + esc(x.u.start) + ' → ' + esc(x.u.max_effect) + '</small></span>'
            + '<span class="up-go">表を見る ▸</span></button>';
        });
        html += '</div>';
        html += '<p class="up-units">金額の単位：' + esc(data.cost_unit_note) + '</p>';
        const dlg = document.getElementById('upgrade-dialog');
        let cur = 0;
        function openDetail(i) {
          if (!dlg) return;
          cur = (i + ups.length) % ups.length;
          const x = ups[cur];
          document.getElementById('upgrade-dialog-badge').textContent = (cur + 1) + '番';
          document.getElementById('upgrade-dialog-title').textContent = x.u.name;
          document.getElementById('upgrade-dialog-desc').textContent = x.u.description;
          let t = '<p class="up-badge">' + esc(x.u.stat_name) + ' ' + esc(x.u.start) + ' → ' + esc(x.u.max_effect) + '</p>'
            + '<div class="up-scroll up-dialog-scroll"><table class="up-table"><thead><tr><th>レベル</th><th>効果の変化</th><th>必要金額</th><th>累計（概算）</th></tr></thead><tbody>';
          x.rows.forEach(function (r) {
            t += '<tr><td>Lv.' + r.lv.level + '</td><td>' + esc(r.lv.from) + ' → ' + esc(r.lv.to) + '</td><td>' + esc(r.lv.cost) + '</td><td>' + esc(formatCost(r.cum)) + '</td></tr>';
          });
          t += '</tbody><tfoot><tr><td colspan="3">合計（概算）</td><td>' + esc(formatCost(x.total)) + '</td></tr></tfoot></table></div>';
          // 「いまのLv → 目標Lv」の必要金額を計算する（いまのLvは覚えておく）
          const maxLv = x.rows.length;
          let saved = {}; try { saved = JSON.parse(localStorage.getItem('monster-bestiary-upcalc') || '{}'); } catch (_) {}
          const from0 = Math.min(Math.max(parseInt(saved[x.u.id], 10) || 0, 0), maxLv - 1);
          const opts = function (start, end, sel) { let o = ''; for (let l = start; l <= end; l++) o += '<option value="' + l + '"' + (l === sel ? ' selected' : '') + '>Lv.' + l + '</option>'; return o; };
          t = '<div class="up-calc"><div class="up-calc-row"><label>いまのレベル <select id="up-from">' + opts(0, maxLv - 1, from0) + '</select></label><span aria-hidden="true">→</span><label>目標レベル <select id="up-to">' + opts(1, maxLv, maxLv) + '</select></label></div><p class="up-calc-result" id="up-calc-result"></p></div>' + t;
          document.getElementById('upgrade-dialog-table').innerHTML = t;
          const selFrom = document.getElementById('up-from'), selTo = document.getElementById('up-to'), out = document.getElementById('up-calc-result');
          const cumAt = function (l) { return l <= 0 ? 0 : x.rows[l - 1].cum; };
          const calc = function () {
            const f = Number(selFrom.value), to = Number(selTo.value);
            if (to <= f) { out.innerHTML = '<span>目標レベルは、いまのレベルより上にしてください</span>'; return; }
            out.innerHTML = '<span>Lv.' + f + ' → Lv.' + to + ' の合計金額（概算）</span><strong>' + esc(formatCost(cumAt(to) - cumAt(f))) + '</strong>';
          };
          selFrom.addEventListener('change', function () {
            try { const o = JSON.parse(localStorage.getItem('monster-bestiary-upcalc') || '{}'); o[x.u.id] = Number(selFrom.value); localStorage.setItem('monster-bestiary-upcalc', JSON.stringify(o)); } catch (_) {}
            if (Number(selTo.value) <= Number(selFrom.value)) selTo.value = String(Math.min(maxLv, Number(selFrom.value) + 1));
            calc();
          });
          selTo.addEventListener('change', calc);
          calc();
          document.getElementById('upgrade-pos').textContent = (cur + 1) + ' / ' + ups.length;
          if (!dlg.open) dlg.showModal();
          const body = dlg.querySelector('.dialog-body'); if (body) body.scrollTop = 0;
        }
        root.addEventListener('click', function (e) {
          const btn = e.target.closest('[data-up]'); if (btn) { openDetail(Number(btn.dataset.up)); return; }
          const link = e.target.closest('.up-summary a[data-up-link]'); if (link) { e.preventDefault(); openDetail(Number(link.dataset.upLink)); }
        });
        if (dlg && !dlg.dataset.bound) {
          dlg.dataset.bound = '1';
          document.getElementById('upgrade-dialog-close').addEventListener('click', function () { dlg.close(); });
          dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
          document.getElementById('upgrade-prev').addEventListener('click', function () { dlg._go(-1); });
          document.getElementById('upgrade-next').addEventListener('click', function () { dlg._go(1); });
        }
        if (dlg) dlg._go = function (d) { openDetail(cur + d); };
        if (dlg && !dlg.dataset.keys) {
          dlg.dataset.keys = '1';
          dlg.addEventListener('keydown', function (e) {
            if (!dlg.open || e.target.closest('input,textarea,select')) return;
            if (e.key === 'ArrowLeft') { e.preventDefault(); dlg._go(-1); }
            if (e.key === 'ArrowRight') { e.preventDefault(); dlg._go(1); }
          });
        }
        root.innerHTML = html;
      }
      fetch('data/upgrades.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(render).catch(function () { root.innerHTML = '<p class="up-loading">アップグレードのデータを読み込めませんでした。ページを再読み込みしてください。</p>'; });
    })();

    // ===== ショップ（data/shop.json） =====
    // ブイバックス（フォートナイトの通貨）で買う商品を、分類ごとのカードで表示する。
    (function () {
      const root = document.getElementById('shop-list');
      if (!root) return;
      const subtabs = document.getElementById('shop-subtabs');
      const summary = document.getElementById('shop-summary');
      const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
      const vb = function (n) { return Number(n).toLocaleString('en-US') + 'v（ブイバックス）'; };
      const round1 = function (n) { return String(Math.round(n * 10) / 10); };
      let data = null, current = 'all', sortMode = 'default', updateAll = function () {};
      let picked = []; try { picked = JSON.parse(localStorage.getItem('monster-bestiary-shop-picks') || '[]'); if (!Array.isArray(picked)) picked = []; } catch (_) { picked = []; }
      function savePicks() { try { localStorage.setItem('monster-bestiary-shop-picks', JSON.stringify(picked)); } catch (_) {} }
      function card(item, kinds) {
        const per = item.per ? '<p class="shop-per">1' + esc(item.per.unit) + 'あたり' + (item.per.unit === '分' ? '約' : '') + esc(vb(round1(item.price / item.per.count))) + '</p>' : '';
        const on = picked.indexOf(item.id) >= 0;
        return '<article class="shop-card kind-' + esc(item.kind) + (on ? ' picked' : '') + '" style="--accent:' + esc(item.accent) + '">' +
          '<div class="shop-icon" aria-hidden="true">' + esc(item.icon) + '</div>' +
          '<span class="shop-kind">' + esc(kinds[item.kind] || '') + '</span>' +
          '<h4>' + esc(item.name) + '</h4><p class="shop-desc">' + esc(item.desc) + '</p>' + per +
          '<p class="shop-price"><strong>' + esc(vb(item.price)) + '</strong></p>' +
          '<button type="button" class="shop-pick" data-pick="' + esc(item.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? '☑ 買う予定' : '☐ 買う予定') + '</button></article>';
      }
      function render() {
        const groups = data.groups.filter(function (g) { return current === 'all' || g.id === current; });
        let html = '';
        groups.forEach(function (g) {
          const items = g.items.slice();
          if (sortMode === 'asc') items.sort(function (a, b) { return a.price - b.price; });
          if (sortMode === 'desc') items.sort(function (a, b) { return b.price - a.price; });
          html += '<section class="shop-group"><h3>' + esc(g.name) + '</h3><div class="shop-grid">' + items.map(function (i) { return card(i, data.kinds); }).join('') + '</div></section>';
        });
        root.innerHTML = html;
        Array.from(subtabs.querySelectorAll('button[data-shop-group]')).forEach(function (b) {
          const on = b.dataset.shopGroup === current;
          b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('active', on);
        });
      }
      function init(d) {
        data = d;
        const all = [].concat.apply([], d.groups.map(function (g) { return g.items; }));
        const perm = all.filter(function (i) { return i.kind === 'permanent'; });
        const permSum = perm.reduce(function (a, i) { return a + i.price; }, 0);
        function updateSummary() {
          const chosen = all.filter(function (i) { return picked.indexOf(i.id) >= 0; });
          const sum = chosen.reduce(function (a, i) { return a + i.price; }, 0);
          summary.innerHTML = '<div><small>掲載商品</small><strong>' + all.length + '件</strong></div>' +
            '<div><small>永久パス（' + perm.length + '種）の合計</small><strong>' + esc(vb(permSum)) + '</strong></div>' +
            '<div class="shop-picks"><small>買う予定の商品（' + chosen.length + '個）の合計</small><strong>' + esc(vb(sum)) + '</strong>' +
            (chosen.length ? '<button type="button" class="shop-pick-clear" id="shop-pick-clear">チェックを全部外す</button>' : '') + '</div>';
        }
        updateAll = function () { updateSummary(); render(); };
        updateSummary();
        subtabs.innerHTML = [{ id: 'all', name: 'すべて' }].concat(d.groups).map(function (g) {
          return '<button type="button" data-shop-group="' + esc(g.id) + '" aria-pressed="false">' + esc(g.name) + '</button>';
        }).join('');
        subtabs.addEventListener('click', function (e) {
          const b = e.target.closest('button[data-shop-group]'); if (!b) return;
          current = b.dataset.shopGroup; render();
        });
        root.addEventListener('click', function (e) {
          const b = e.target.closest('button[data-pick]'); if (!b) return;
          const id = b.dataset.pick, k = picked.indexOf(id);
          if (k >= 0) picked.splice(k, 1); else picked.push(id);
          savePicks(); updateAll();
        });
        summary.addEventListener('click', function (e) {
          if (!e.target.closest('#shop-pick-clear')) return;
          picked = []; savePicks(); updateAll();
        });
        const sortSel = document.getElementById('shop-sort');
        if (sortSel) sortSel.addEventListener('change', function () { sortMode = sortSel.value; render(); });
        render();
      }
      fetch('data/shop.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(init).catch(function () { root.innerHTML = '<p class="up-loading">ショップのデータを読み込めませんでした。ページを再読み込みしてください。</p>'; });
    })();

    // ===== 更新内容（data/changelog.json） =====
    (function () {
      var body = document.getElementById('changelog-body');
      if (!body) return;
      function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
      var SEEN_KEY = 'monkore-changelog-seen';
      function getSeen() { try { return localStorage.getItem(SEEN_KEY); } catch (_) { return null; } }
      function setSeen(v) { try { localStorage.setItem(SEEN_KEY, v); } catch (_) {} }
      fetch('data/changelog.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) {
        var list = (d.entries || []);
        var head = document.getElementById('changelog-heading');
        var latest = list[0] && list[0].version ? list[0].version : '';
        // まだ見ていない更新の数（初めての人は最新の1件だけNEW）
        var seen = getSeen(), newCount = 0;
        if (list.length) {
          if (seen === null) newCount = 1;
          else { var si = list.findIndex(function (e) { return e.version === seen; }); newCount = si === -1 ? 1 : si; }
        }
        var unseen = newCount > 0;
        if (head) {
          if (latest) head.insertAdjacentHTML('beforeend', ' <small class="cl-latest">最新 <span translate="no">' + esc(latest) + '</span></small>');
          head.insertAdjacentHTML('beforeend', '<span class="cl-new cl-head-new"' + (unseen ? '' : ' hidden') + '>NEW</span><button type="button" class="cl-toggle" id="cl-toggle" aria-expanded="false" aria-controls="changelog-body">▼ 開く</button>');
        }
        body.innerHTML = list.map(function (e, i) {
          var items = (e.items || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
          return '<details class="cl-entry"' + (i === 0 ? ' open' : '') + '><summary>' + (e.version ? '<span class="cl-ver" translate="no">' + esc(e.version) + '</span>' : '') + '<span class="cl-date">' + esc(e.date) + '</span>' +
            (i < newCount ? '<span class="cl-new cl-entry-new">NEW</span>' : '') + '<span class="cl-title">' + esc(e.title) + '</span></summary><ul>' + items + '</ul></details>';
        }).join('');
        body.hidden = true;
        var btn = document.getElementById('cl-toggle'), headNew = head && head.querySelector('.cl-head-new');
        function setOpen(open) {
          body.hidden = !open;
          btn.setAttribute('aria-expanded', String(open));
          btn.textContent = open ? '▲ 閉じる' : '▼ 開く';
          if (open) { if (latest) setSeen(latest); if (headNew) headNew.hidden = true; }
          else { body.querySelectorAll('.cl-entry-new').forEach(function (n) { n.remove(); }); }   // 見終わったらNEWを消す
        }
        if (btn) btn.addEventListener('click', function () { setOpen(btn.getAttribute('aria-expanded') !== 'true'); });
      }).catch(function () { body.innerHTML = '<p class="cl-loading">更新内容を読み込めませんでした。</p>'; });
    })();

    // ===== 次のボス戦までの時計（開催時間：毎日 日本時間 0・4・18・21 時） =====
    (function () {
      var HOURS = [0, 4, 18, 21];            // 開催時間（日本時間）。変えるときはここと index.html の表示を直す
      var digits = document.getElementById('bc-digits'), nextEl = document.getElementById('bc-next'), slots = document.getElementById('bc-slots');
      if (!digits || !nextEl) return;
      var JST = 9 * 3600000, DAY = 86400000;
      function pad(n) { return (n < 10 ? '0' : '') + n; }
      function nextStart(now) {
        var dayStart = Math.floor((now + JST) / DAY) * DAY - JST;      // 今日 0:00（日本時間）のUTCミリ秒
        for (var d = 0; d < 3; d++) for (var i = 0; i < HOURS.length; i++) {
          var t = dayStart + d * DAY + HOURS[i] * 3600000;
          if (t > now) return { t: t, h: HOURS[i] };
        }
      }
      var shown = -1;
      function tick() {
        var now = Date.now(), n = nextStart(now), s = Math.max(0, Math.ceil((n.t - now) / 1000));
        digits.textContent = pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60);
        digits.parentNode.classList.toggle('bc-soon', s < 600);
        if (shown !== n.t) {
          shown = n.t;
          nextEl.textContent = '次の開始：' + n.h + ':00（日本時間）';
          if (slots) Array.prototype.forEach.call(slots.children, function (li) { li.classList.toggle('bc-on', Number(li.getAttribute('data-h')) === n.h); });
        }
      }
      tick(); setInterval(tick, 1000);
    })();

    // ===== データ読み込み（data/characters.json） =====
    // モンスターのデータは script.js には書かず、data/characters.json で管理しています。
    function showDataLoadError(error) {
      const isLocalFile = location.protocol === 'file:';
      const message = isLocalFile
        ? 'このページはHTMLファイルを直接開いた状態では、図鑑データ（data/characters.json）を読み込めません。GitHub Pagesなどで公開するか、このフォルダで簡易サーバー（例：python3 -m http.server）を起動して開いてください。'
        : '図鑑データ（data/characters.json）を読み込めませんでした。ページを再読み込みしてください。';
      const body = document.getElementById('catalog-body');
      if (body) body.innerHTML = '<div class="empty muted">' + message + '</div>';
      console.error(error);
    }
    let DATA;
    try {
      const response = await fetch('data/characters.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('data/characters.json の読み込みに失敗しました（HTTP ' + response.status + '）');
      DATA = await response.json();
    } catch (error) {
      showDataLoadError(error);
      throw error;
    }
    // キャラ画像は images/ フォルダのWebPファイルを参照（キー → ファイルパス）
    const IMAGE_PATHS = DATA.image_paths || {};
    function getImageAsset(key) { return IMAGE_PATHS[key] || ''; }
    // 能力の詳細（data/characters.json の trait_details。幻は変異（闇・覚醒）も基本キャラの内容を使う）
    function traitDetailsFor(row) {
      const map = (DATA && DATA.trait_details) || {};
      return map[(row.raw && row.raw.base_name) || row.name] || [];
    }
    // ミコン＋ポンジャを同時に召喚したときの「真の力」のLv1・0凸のステータス
    const DUO_TRUE_HP = 200900000;
    const DUO_TRUE_ATTACK = 10049000;
    const elements = {
      body: document.getElementById('catalog-body'),
      search: document.getElementById('search'),
      category: document.getElementById('category'),
      variant: document.getElementById('variant'),
      evidence: document.getElementById('evidence'),
      resultCount: document.getElementById('result-count'),
      empty: document.getElementById('empty-state'),
      dialog: document.getElementById('detail-dialog'),
      dialogTitle: document.getElementById('dialog-title'),
      dialogCategory: document.getElementById('dialog-category'),
      dialogArt: document.getElementById('dialog-art'),
      detailGrid: document.getElementById('detail-grid'),
      sourceNote: document.getElementById('source-note'),
      levelPanelHost: document.getElementById('level-panel-host'),
      sort: document.getElementById('sort-order'),
      activeFilter: document.getElementById('active-filter-label'),
      favoriteCount: document.getElementById('favorite-count')
    };

    document.getElementById('normal-count').textContent = DATA.totals.normal_monsters;
    document.getElementById('legend-count').textContent = DATA.totals.legends;
    document.getElementById('phantom-count').textContent = DATA.totals.phantom_records;
    document.getElementById('boss-count').textContent = DATA.totals.bosses || DATA.bosses.length;
    document.getElementById('hero-monster-1').src = getImageAsset('normal-76');
    document.getElementById('hero-monster-2').src = getImageAsset('boss-1');
    document.getElementById('hero-monster-3').src = getImageAsset('legend-11');

    // ===== ボス戦時の倍率（ユーザー検証値） =====
    // Lv100：攻撃力×2・HP×1.4 ／ Lv150：攻撃力×3・HP×1.8。Lv100〜150は直線。
    // Lv1〜70と100〜150で相関が違い、70〜100のどこかで式が変わる。正確なのはLv100以上で、100未満は直線の概算。
    const BOSS_VARIANT_MULT = { 'ノーマル': 1, 'シャイニー': 1.25, '漆黒': 1.5, 'レインボー': 2 };
    function bossLevelMultiplier(level, field){
      if (level >= 100) return field === 'hp' ? 0.6 + 0.008 * level : level / 50;
      const t = (level - 1) / 99;
      return field === 'hp' ? 1 + 0.4 * t : 1 + t;
    }
    // 凸（ボス戦）：1凸ごとにHP+5%・回避率+2%。攻撃力は増えない。
    // ボス戦時の基準値。通常キャラはそのまま、伝説・幻・ボスは「レインボー No.xx 相当」のキャラの値（目安）を使う。
    function bossBaseFor(row){
      if (!row) return null;
      if (row.raw && row.raw.boss_hp != null) return { hp: row.raw.boss_hp, power: row.raw.boss_power, estimated: false };
      if (row.rainbowEquivalent != null) { const b = bossBase(row.rainbowEquivalent); const m = BOSS_VARIANT_MULT['レインボー']; return { hp: b.hp * m, power: b.power * m, estimated: true, no: row.rainbowEquivalent }; }
      return null;
    }
    // 攻撃力に倍率がかかる能力を持つキャラの、能力発動時の倍率（なければ null）
    function abilityMultFor(row){ const m = window.ABILITY_POWER_MULTIPLIERS && row ? window.ABILITY_POWER_MULTIPLIERS[row.name] : null; return (m === undefined || m === null) ? null : m; }
    function bossDupeMultiplier(dupes, field){ return field === 'hp' ? 1 + 0.05 * dupes : 1; }
    function bossEvasionBonus(dupes){ return 2 * dupes; }
    window.bossLevelMultiplier = bossLevelMultiplier;
    // ボス戦時の通常キャラ（No.1〜80）の基礎ステータス。t = (n-1)/79
    function bossBase(n){
      const t = (Number(n) - 1) / 79, t6 = Math.pow(t, 6);
      return { power: 250 + 500 * t + 1250 * t6, hp: 10000 + 4000 * t + 10000 * t6 };
    }
    window.bossBase = bossBase;
    const normalRows = DATA.normal_monsters.map(function (item) {
      return {
        key: 'normal-' + item.no,
        category: 'ノーマル',
        imageKey: 'normal-' + item.no,
        name: item.name,
        indexLabel: 'No.' + String(item.no).padStart(3, '0'),
        rarityVariant: item.rarity + ' / ' + item.captured_variant,
        variant: item.captured_variant,
        chance: item.odds_display || '未記録',
        hp: formatCompact(item.base_hp),
        power: formatCompact(item.base_power),
        effect: '',
        status: item.status,
        raw: item
      };
    });
    const normalBaseRows = normalRows.slice();
    const normalVariants = [
      { category: 'ノーマル', multiplier: 1, variant: 'ノーマル' },
      { category: 'シャイニー', multiplier: 2, variant: 'シャイニー' },
      { category: '漆黒', multiplier: 4, variant: '漆黒' },
      { category: 'レインボー', multiplier: 8, variant: 'レインボー' }
    ];
    function multiplyStat(value, multiplier) {
      // 未記録(null/空欄)を Number(null) = 0 として扱わない
      if (value === null || value === undefined || value === '') return null;
      const number = Number(value);
      return Number.isFinite(number) ? number * multiplier : null;
    }

    const expandedNormalRows = normalVariants.flatMap(function (rule) {
      return normalBaseRows.map(function (row) {
        const scaledHp = multiplyStat(row.raw.base_hp, rule.multiplier);
        const scaledPower = multiplyStat(row.raw.base_power, rule.multiplier);
        const bb = bossBase(row.raw.no);
        const raw = Object.assign({}, row.raw, { category: rule.category, captured_variant: rule.variant, base_hp: scaledHp, base_power: scaledPower, boss_hp: bb.hp * (BOSS_VARIANT_MULT[rule.variant] ?? 1), boss_power: bb.power * (BOSS_VARIANT_MULT[rule.variant] ?? 1) });
        return Object.assign({}, row, {
          key: row.key + '-' + rule.category,
          imageKey: row.imageKey,
          category: rule.category,
          variant: rule.variant,
          rarityVariant: row.raw.rarity + ' / ' + rule.variant + (rule.multiplier === 1 ? '' : ' ×' + rule.multiplier),
          hp: formatCompact(scaledHp),
          power: formatCompact(scaledPower),
          raw: raw
        });
      });
    });
    const legendRows = DATA.legends.map(function (item) {
      return {
        key: 'legend-' + item.id,
        category: '伝説',
        imageKey: 'legend-' + item.id,
        name: item.name,
        indexLabel: '伝説 ' + item.id,
        rarityVariant: item.rarity + ' / ×1',
        variant: '',
        chance: item.odds_display || item.availability || '未記録',
        hp: item.hp_display,
        power: item.power_display,
        effect: item.effect,
        status: item.status,
        raw: item
      };
    });
    const phantomRows = DATA.phantoms.map(function (item) {
      const chance = item.selection_rate_percent === '' ? '種別率未提供' : item.selection_rate_percent + '%（' + item.selection_rate_scope + '）';
      return {
        key: 'phantom-' + item.id,
        imageKey: 'phantom-' + item.id,
        category: item.variant === '闇' ? '幻・闇' : (item.variant === '覚醒' ? '幻・覚醒' : '幻・通常'),
        name: item.name,
        indexLabel: '幻 ' + item.id,
        rarityVariant: item.variant + ' ×' + item.multiplier,
        variant: item.variant,
        chance: chance,
        hp: item.hp_display,
        power: item.power_display,
        effect: item.effect,
        status: item.status,
        raw: item
      };
    });
    const bossRows = DATA.bosses.map(function (item) {
      return {
        key: 'boss-' + item.id,
        category: 'ボス',
        imageKey: 'boss-' + item.id,
        name: item.name,
        indexLabel: 'ボス ' + item.id,
        rarityVariant: 'ボス',
        variant: '',
        chance: item.acquisition_method || 'ボス戦で確率入手',
        hp: item.hp_display || '未提供',
        power: item.power_display || '未提供',
        effect: item.effect || '未提供',
        status: item.status,
        raw: item
      };
    });
    const rows = expandedNormalRows.concat(legendRows, phantomRows, bossRows);

    // 伝説・幻の強さを、通常キャラのレインボー図鑑No.に換算した参考目安。
    // 同じレベル・凸条件の比較ではなく、登録されている基礎攻撃力の近さで算出する。
    const rainbowPowerReference = normalBaseRows
      .filter(row => Number.isFinite(Number(row.raw.base_power)))
      .map(row => ({ no: row.raw.no, power: Number(row.raw.base_power) * 8 }))
      .sort((a, b) => a.no - b.no);
    function getRainbowEquivalent(power) {
      const value = Number(power);
      if (!Number.isFinite(value) || !rainbowPowerReference.length) return null;
      let closest = rainbowPowerReference[0];
      let smallest = Math.abs(closest.power - value);
      for (const candidate of rainbowPowerReference.slice(1)) {
        const diff = Math.abs(candidate.power - value);
        if (diff < smallest) { closest = candidate; smallest = diff; }
      }
      return closest.no;
    }
    rows.forEach(row => {
      if (row.category === '伝説' || row.category === 'ボス' || String(row.category).indexOf('幻・') === 0) {
        const equivalent = getRainbowEquivalent(row.raw && row.raw.power);
        row.rainbowEquivalent = equivalent;
      }
    });

    // 能力欄を一覧に出す対象：伝説は全員、幻は指定3種のみ。通常キャラには表示しない。
    const phantomAbilityNames = new Set(['ドッパー', 'ラブリル', 'クビナイト']);
    function shouldShowAbility(row) {
      if (row.category === '伝説' || row.category === 'ボス') return true;
      if (String(row.category).indexOf('幻・') === 0) {
        const baseName = row.raw && (row.raw.base_name || row.raw.name) || row.name;
        return phantomAbilityNames.has(baseName);
      }
      return false;
    }

    // キャラごとのレベル設定（ブラウザ内に保存）
    const monsterLevels = (() => { try { return JSON.parse(localStorage.getItem('monster-bestiary-levels') || '{}'); } catch (_) { return {}; } })();
    const monsterDupes = (() => { try { return JSON.parse(localStorage.getItem('monster-bestiary-dupes') || '{}'); } catch (_) { return {}; } })();
    function getLevel(row){ const n=Number(monsterLevels[row.key] ?? 1); return Number.isFinite(n) ? Math.max(1,Math.min(150,Math.floor(n))) : 1; }
    function getDupes(row){ const n=Number(monsterDupes[row.key] ?? 0); return Number.isFinite(n) ? Math.max(0,Math.min(10,Math.floor(n))) : 0; }
    function duplicateMultiplier(dupes){ return 1 + 0.05 * dupes; }
    // 凸を設定できるキャラ：伝説・幻・ボス（タイプ・ゼロ）
    function hasDupe(r){ return !!r && (r.category === '伝説' || r.category === 'ボス' || String(r.category).indexOf('幻・') === 0); }
    function levelMultiplier(level){ return 1 + 0.05 * (level - 1); }
    function levelBase(row, field){
      const candidates = field === 'hp' ? [row.raw?.base_hp,row.raw?.hp,row.raw?.captured_hp] : [row.raw?.base_power,row.raw?.power,row.raw?.captured_power];
      for (const v of candidates){ if(v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) return Number(v); }
      return null;
    }
    function levelStat(row, field, level=getLevel(row)){ const base=levelBase(row,field); return base===null ? null : base*levelMultiplier(level); }
    // 画面に表示される実際の値（レベル倍率 × 凸倍率[伝説・幻・ボスのみ]）。並び替えもこの値を基準にする
    function effectiveStat(row, field){
      const n = levelStat(row, field); if (n === null) return null;
      const isLegendOrPhantom = hasDupe(row);
      return isLegendOrPhantom ? n * duplicateMultiplier(getDupes(row)) : n;
    }
    function levelStatText(row,field,level=getLevel(row)){ const n=levelStat(row,field,level); return n===null ? '未記録' : formatCompact(n); }
    // 攻撃力が増える能力を持つキャラの、能力発動時の攻撃力倍率（カード・詳細・レベル早見表で共通）
    window.ABILITY_POWER_MULTIPLIERS = { 'JK': 2, 'キングニドラ': 1.5, 'ヤマタノコロチ': 2, 'タイプ・ゼロ': 2 };
    function abilityActivatedPowerText(row, level=getLevel(row), dupes=getDupes(row)){
      const multiplier = window.ABILITY_POWER_MULTIPLIERS[row.name] ?? null;
      const base = levelBase(row, 'power');
      if (multiplier === null || base === null) return '';
      const isLegendOrPhantom = hasDupe(row);
      const value = base * levelMultiplier(level) * (isLegendOrPhantom ? duplicateMultiplier(dupes) : 1) * multiplier;
      return '（能力発動時' + formatCompact(value) + '）';
    }
    function persistLevels(){ try { localStorage.setItem('monster-bestiary-levels',JSON.stringify(monsterLevels)); } catch (_) {} }

    function formatCompact(value) {
      if (value === '' || value === null || value === undefined || Number.isNaN(Number(value))) return '未記録';
      const number = Number(value);
      // ゲームの表示に合わせ、K/M/B換算後の小数第1位で切り捨て
      const cut = (v) => Math.floor(v * 10 + 1e-6) / 10;
      if (Math.abs(number) >= 1000000000) return trim(cut(number / 1000000000)) + 'B';
      if (Math.abs(number) >= 1000000) return trim(cut(number / 1000000)) + 'M';
      if (Math.abs(number) >= 1000) return trim(cut(number / 1000)) + 'K';
      return trim(cut(number));
    }

    function trim(value) {
      return Number(value.toFixed(3)).toLocaleString('en-US', { maximumFractionDigits: 3 });
    }

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, function (character) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
      });
    }

    function categoryClass(category) {
      if (['通常図鑑', 'ノーマル'].includes(category)) return 'normal';
      if (category === 'シャイニー') return 'shiny';
      if (category === '漆黒') return 'dark';
      if (category === 'レインボー') return 'rainbow';
      if (category === '伝説') return 'legend';
      if (category === 'ボス') return 'boss';
      return 'phantom';
    }

    function statusView(status) {
      if (status === 'confirmed') return { label: '確認済', css: 'confirmed' };
      if (status === 'calculated') return { label: '計算値', css: 'calculated' };
      if (String(status).includes('mixed')) return { label: '確認＋計算', css: 'mixed' };
      if (String(status).includes('confirmed')) return { label: '確認済', css: 'confirmed' };
      if (String(status).includes('derived')) return { label: '倍率から算出', css: 'calculated' };
      return { label: status || '未記録', css: 'mixed' };
    }

    function multTag(row) { return ({'ノーマル':'×1','シャイニー':'×2','漆黒':'×4','レインボー':'×8','幻・通常':'×1','幻・闇':'×1.2','幻・覚醒':'×1.44'})[row.category] || ''; }
    function normalizeText(text) {
      return String(text).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
    }
    const searchCache = new WeakMap();
    function searchable(row) {
      let v = searchCache.get(row);
      if (v === undefined) { const en = window.I18N && window.I18N.ready ? ' ' + window.I18N.en(row.name) + ' ' + window.I18N.en(row.category) + ' ' + window.I18N.en(row.rarityVariant) + ' ' + window.I18N.en(String(row.effect || '')) : '';
        v = normalizeText(JSON.stringify(row.raw) + ' ' + row.name + ' ' + row.category + ' ' + row.rarityVariant + en); if (en || !window.I18N) searchCache.set(row, v); }
      return v;
    }

    let favorites = new Set();
    try { favorites = new Set(JSON.parse(localStorage.getItem('monster-bestiary-favorites') || '[]')); } catch (_) {}
    let favoritesOnly = false;
    let quickCategory = 'all';
    function persistFavorites() { try { localStorage.setItem('monster-bestiary-favorites', JSON.stringify(Array.from(favorites))); } catch (_) {} }

    const compareSelection = new Set();
    let currentPage = 1;
    let pageSize = 24;
    function updateCompareTray() {
      const tray = document.getElementById('compare-tray');
      const chosen = rows.filter(row => compareSelection.has(row.key));
      tray.classList.toggle('visible', chosen.length > 0);
      document.getElementById('compare-names').textContent = chosen.length + ' / 3体：' + (chosen.map(row => row.name).join(' ・ ') || '未選択');
      document.getElementById('compare-open').disabled = chosen.length < 2;
      document.getElementById('compare-open').style.opacity = chosen.length < 2 ? '.45' : '1';
    }

    function filterRows() {
      const query = normalizeText(elements.search.value.trim()); const tokens = query.split(/\s+/).filter(Boolean);
      const category = elements.category.value;
      const variant = elements.variant.value;
      const evidence = elements.evidence.value;
      let filtered = rows.filter(function (row) {
        if (query) {
          const nm = query.match(/^(no\.?|№|#)?\s*0*(\d{1,3})\s*番?$/);
          if (nm && (nm[1] || query.indexOf('番') >= 0)) { if (!(row.category !== '伝説' && String(row.category).indexOf('幻・') !== 0 && Number(row.raw.no) === Number(nm[2]))) return false; }
          else if (nm) { if (!(Number(row.raw.no) === Number(nm[2]) || searchable(row).includes(query))) return false; }
          else if (!tokens.every(function (t) { return searchable(row).includes(t); })) return false;
        }
        if (category !== 'all' && row.category !== category) return false;
        if (variant !== 'all' && row.variant !== variant) return false;
        if (quickCategory !== 'all' && row.category !== quickCategory) return false;
        if (favoritesOnly && !favorites.has(row.key)) return false;
        if (evidence === 'confirmed' && !(row.status === 'confirmed' || String(row.status).includes('confirmed'))) return false;
        if (evidence === 'calculated' && !(row.status === 'calculated' || String(row.status).includes('calculated') || String(row.status).includes('derived') || String(row.status).includes('mixed'))) return false;
        return true;
      });
      const sort = elements.sort.value;
      const stat = value => value === '' || value == null || Number.isNaN(Number(value)) ? -Infinity : Number(value);
      if (sort === 'name') filtered.sort((a,b) => a.name.localeCompare(b.name,'ja'));
      if (sort === 'hp-desc') filtered.sort((a,b) => stat(effectiveStat(b,'hp')) - stat(effectiveStat(a,'hp')));
      if (sort === 'power-desc') filtered.sort((a,b) => stat(effectiveStat(b,'power')) - stat(effectiveStat(a,'power')));
      if (sort === 'hp-asc') filtered.sort((a,b) => stat(effectiveStat(a,'hp')) - stat(effectiveStat(b,'hp')));
      if (sort === 'power-asc') filtered.sort((a,b) => stat(effectiveStat(a,'power')) - stat(effectiveStat(b,'power')));
      if (sort === 'level-desc') filtered.sort((a,b) => getLevel(b) - getLevel(a));
      if (sort === 'level-asc') filtered.sort((a,b) => getLevel(a) - getLevel(b));
      if (sort === 'number') filtered.sort((a,b) => (a.raw.no ?? a.raw.id ?? 99999) - (b.raw.no ?? b.raw.id ?? 99999));
      return filtered;
    }

    function renderRecentViewed() {
      const panel = document.getElementById('recently-viewed');
      const host = document.getElementById('recent-items');
      if (!panel || !host) return;
      let keys = [];
      try { keys = JSON.parse(localStorage.getItem('monster-bestiary-recent') || '[]'); } catch (_) {}
      const recentRows = keys.map(key => rows.find(row => row.key === key)).filter(Boolean);
      panel.hidden = recentRows.length === 0;
      host.innerHTML = recentRows.map(row => '<button type="button" class="recent-chip" data-recent-key="' + escapeHtml(row.key) + '">' + escapeHtml(row.name) + '</button>').join('');
    }
    document.getElementById('recent-items').addEventListener('click', function(event) {
      const button = event.target.closest('[data-recent-key]');
      if (!button) return;
      const row = rows.find(item => item.key === button.dataset.recentKey);
      if (row) openDetail(row);
    });
    document.getElementById('clear-recent').addEventListener('click', function() {
      try { localStorage.removeItem('monster-bestiary-recent'); } catch (_) {}
      renderRecentViewed();
    });

function render() {
      const filtered = filterRows();
      elements.resultCount.textContent = filtered.length + ' / ' + rows.length + '件';
      elements.empty.hidden = filtered.length !== 0;
      elements.empty.innerHTML = '条件に一致するデータがありません。<br><button type="button" class="tool-button" id="empty-reset">条件をリセットする</button>';
      elements.empty.classList.remove('coming-soon');
      elements.favoriteCount.textContent = 'お気に入り ' + favorites.size + '件';
      const active = [];
      if (elements.search.value.trim()) active.push('検索: ' + elements.search.value.trim());
      if (elements.category.value !== 'all') active.push(elements.category.value);
      if (elements.variant.value !== 'all') active.push(elements.variant.value);
      if (quickCategory !== 'all') active.push(quickCategory);
      if (elements.evidence.value !== 'all') active.push(elements.evidence.options[elements.evidence.selectedIndex].text);
      if (favoritesOnly) active.push('お気に入りのみ');
      elements.activeFilter.textContent = active.length ? active.join(' · ') + ' で絞り込み中' : '全モンスターを表示中';
      document.querySelectorAll('.quick-chip').forEach(btn => btn.classList.toggle('active', btn.dataset.quick === quickCategory));
      document.getElementById('favorites-toggle').setAttribute('aria-pressed', String(favoritesOnly));
      const pageCount = pageSize === Infinity ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
      currentPage = Math.min(currentPage, pageCount);
      const pageRows = pageSize === Infinity ? filtered : filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
      const pager = document.getElementById('pagination');
      pager.hidden = filtered.length === 0;
      document.getElementById('page-status').textContent = currentPage + ' / ' + pageCount + ' ページ';
      document.getElementById('page-prev').disabled = currentPage <= 1;
      document.getElementById('page-next').disabled = currentPage >= pageCount;
      elements.body.innerHTML = pageRows.map(function (row) {
        const status = statusView(row.status);
        const image = getImageAsset(row.imageKey || row.key);
        const imageHtml = image ? '<img src="' + image + '" alt="' + escapeHtml(row.name) + '" loading="lazy" decoding="async">' : '<div class="image-placeholder">画像未提供</div>';
        const favorite = favorites.has(row.key);
        const cardLevel = getLevel(row);
        const cardIsLegendOrPhantom = hasDupe(row);
        const cardDupes = cardIsLegendOrPhantom ? getDupes(row) : 0;
        const cardStatText = function(field){
          const base = levelBase(row, field);
          if (base === null) return '未記録';
          const value = base * levelMultiplier(cardLevel) * (cardIsLegendOrPhantom ? duplicateMultiplier(cardDupes) : 1);
          return formatCompact(value);
        };
        const bbCard = bossBaseFor(row);
        const bossLine = bbCard ? (function(){
          const hpV = bbCard.hp * bossLevelMultiplier(cardLevel, 'hp') * (cardIsLegendOrPhantom ? bossDupeMultiplier(cardDupes, 'hp') : 1);
          const atV = bbCard.power * bossLevelMultiplier(cardLevel, 'power');
          return '<div class="card-boss-stats"><b class="boss-title">⚔ ボス戦時' + (bbCard.estimated ? ' <em>目安</em>' : '') + '</b>' +
            '<div class="boss-stat-row"><span class="boss-stat"><small>HP</small><strong>' + escapeHtml(formatCompact(hpV)) + '</strong></span><span class="boss-stat"><small>攻撃力</small><strong>' + escapeHtml(formatCompact(atV)) + '</strong>' + (abilityMultFor(row) !== null ? '<span class="boss-ability">能力発動時 ' + escapeHtml(formatCompact(atV * abilityMultFor(row))) + '</span>' : '') + '</span></div>' +
            (cardIsLegendOrPhantom && cardDupes > 0 ? '<small class="boss-approx">回避率 +' + bossEvasionBonus(cardDupes) + '%</small>' : '') +
            (cardLevel > 1 && cardLevel < 100 ? '<small class="boss-approx">Lv100未満は概算</small>' : '') + '</div>';
        })() : '';
        const cardMultiplierText = 'Lv.' + cardLevel + ' · ×' + trim(levelMultiplier(cardLevel)) +
          (cardIsLegendOrPhantom ? ' · ' + cardDupes + '凸 ×' + trim(duplicateMultiplier(cardDupes)) : '');
        return '<article class="monster-card ' + categoryClass(row.category) + '" data-key="' + escapeHtml(row.key) + '">' +
          '<button type="button" class="card-favorite ' + (favorite ? 'is-favorite' : '') + '" data-favorite="' + escapeHtml(row.key) + '" aria-label="' + (favorite ? 'お気に入り解除' : 'お気に入り登録') + '" aria-pressed="' + favorite + '">' + (favorite ? '★' : '☆') + '</button>' +
          '<button type="button" class="card-compare ' + (compareSelection.has(row.key) ? 'selected' : '') + '" data-compare="' + escapeHtml(row.key) + '">' + (compareSelection.has(row.key) ? '✓ 選択中' : '＋ 比較') + '</button>' +
          '<button type="button" class="card-open" data-key="' + escapeHtml(row.key) + '">' +
          '<div class="monster-art">' + imageHtml + '</div><div class="card-body">' +
          '<div class="card-topline"><span class="badge ' + categoryClass(row.category) + '">' + escapeHtml(row.category) + (multTag(row) ? ' <small class="mult-tag">' + multTag(row) + '</small>' : '') + '</span><span class="card-index">' + escapeHtml(row.indexLabel) + '</span></div>' +
          (row.rainbowEquivalent != null ? '<div class="rainbow-equivalent-note">レインボー No.' + String(row.rainbowEquivalent).padStart(3, '0') + ' 相当（攻撃力基準・目安）</div>' : '') +
          '<h3>' + escapeHtml(row.name) + '</h3><p class="card-variant">' + escapeHtml(row.rarityVariant) + '</p>' +
          '<div class="card-level">' + escapeHtml(cardMultiplierText) + '</div><div class="card-stats"><span class="card-stat"><small>HP</small><strong>' + escapeHtml(cardStatText('hp')) + '</strong></span><span class="card-stat"><small>攻撃力</small><strong>' + escapeHtml(cardStatText('power')) + '</strong>' + (abilityActivatedPowerText(row, cardLevel, cardDupes) ? '<small class="card-ability-power">能力発動時 ' + escapeHtml(abilityActivatedPowerText(row, cardLevel, cardDupes).replace(/[（）]/g,'').replace(/^能力発動時/,'')) + '</small>' : '') + '</span></div>' +
          bossLine +
          (shouldShowAbility(row) ? '<section class="card-ability"><small>固有能力・効果</small><p>' + escapeHtml(row.effect || '能力情報未提供') + '</p></section>' : '') +
          '<p class="card-chance"><small>確率</small>' + escapeHtml(row.chance) + '</p><div class="card-status"><span class="badge status ' + status.css + '">' + escapeHtml(status.label) + '</span><span class="card-index">詳細を見る →</span></div>' +
          '</div></button></article>';
      }).join('');
      updateCompareTray();
    }

    function exportCsv() {
      const filtered = filterRows();
      const headers = ['名前','カテゴリ','レアリティ・変異','レベル','レベル倍率','HP（レベル適用）','攻撃力（レベル適用）','確率・出現率','根拠状態','効果'];
      const lines = [headers].concat(filtered.map(row => [row.name,row.category,row.rarityVariant,getLevel(row),'×'+trim(levelMultiplier(getLevel(row))),levelStatText(row,'hp'),levelStatText(row,'power'),row.chance,statusView(row.status).label,row.effect || '']));
      const csv = '\uFEFF' + lines.map(line => line.map(value => '"' + (window.I18N ? window.I18N.tr(String(value ?? '')) : String(value ?? '')).replace(/"/g,'""') + '"').join(',')).join('\r\n');
      const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = window.I18N ? window.I18N.tr('モンコレ図鑑_表示データ.csv') : 'モンコレ図鑑_表示データ.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    }

    function labelFor(key) {
      const labels = {
        no: '図鑑番号', id: 'ID', name: '名前', base_name: '基礎キャラ', category: 'カテゴリ', rarity: 'レアリティ',
        odds_display: '排出確率', odds_denominator: '確率分母', availability: '提供期間', acquisition_method: '入手方法',
        captured_variant: '撮影個体の変異', captured_hp: '撮影個体HP', captured_power: '撮影個体攻撃力', base_hp: '基準HP', base_power: '基準攻撃力',
        variant: '幻変異', multiplier: '倍率', selection_rate_scope: '出現率の範囲', selection_rate_percent: '出現率（%）',
        hp: 'HP数値', hp_display: 'HP表示', hp_status: 'HP根拠', power: '攻撃力数値', power_display: '攻撃力表示', power_status: '攻撃力根拠',
        effect: '固有効果', effect_status: '効果根拠', duplicate_stackable: '同キャラ重複', status: 'レコード状態', source_image: '出典画像', notes: '注記'
      };
      return labels[key] || key;
    }

    function valueFor(key, value) {
      if (value === '') return '未確認／未提供';
      if (key === 'duplicate_stackable') return value === 'false' || value === false ? '不可' : String(value);
      return String(value);
    }

    let currentDetailKey = null;
    let suppressPush = false, initialDeepLink = false, pendingBack = false;
    function openDetail(row) {
      currentDetailKey = row.key;
      // Keep the last 8 viewed monsters on this device for quick access.
      try {
        let recent = JSON.parse(localStorage.getItem('monster-bestiary-recent') || '[]');
        recent = [row.key, ...recent.filter(key => key !== row.key)].slice(0, 8);
        localStorage.setItem('monster-bestiary-recent', JSON.stringify(recent));
        renderRecentViewed();
      } catch (_) {}
      elements.dialogTitle.textContent = row.name;
      elements.dialogCategory.textContent = row.category + (multTag(row) ? ' ' + multTag(row) : '');
      elements.dialogCategory.className = 'badge ' + categoryClass(row.category);
      const detailImage = getImageAsset(row.imageKey || row.key);
      elements.dialogArt.innerHTML = detailImage ? '<img src="' + detailImage + '" alt="' + escapeHtml(row.name) + '">' : '<div class="image-placeholder">画像未提供</div>';
      const currentLevel = getLevel(row);
      const isLegendOrPhantom = hasDupe(row);
      const currentDupes = isLegendOrPhantom ? getDupes(row) : 0;
      const statText = function(field, level, dupes){
        const base = levelBase(row, field);
        if (base === null) return '未記録';
        return formatCompact(base * levelMultiplier(level) * (isLegendOrPhantom ? duplicateMultiplier(dupes) : 1));
      };
      const isMiconPonja = row.name === 'ミコン' || row.name === 'ポンジャ';
      const abilityPowerText = function(level, dupes){ return formatCompact(DUO_TRUE_ATTACK * levelMultiplier(level) * (isLegendOrPhantom ? duplicateMultiplier(dupes) : 1)); };
      const duoStoreKey = 'monster-bestiary-duo-independent-settings';
      let duoSettings = {};
      try { duoSettings = JSON.parse(localStorage.getItem(duoStoreKey) || '{}') || {}; } catch (_) { duoSettings = {}; }
      const duoDefaults = { level: currentLevel, dupes: currentDupes };
      const duoMembers = ['micon','ponja'];
      duoMembers.forEach(function(member){
        if (!duoSettings[member] || typeof duoSettings[member] !== 'object') duoSettings[member] = {level:duoDefaults.level,dupes:duoDefaults.dupes};
        duoSettings[member].level = Math.max(1,Math.min(150,Math.floor(Number(duoSettings[member].level)||duoDefaults.level)));
        duoSettings[member].dupes = Math.max(0,Math.min(10,Math.floor(Number(duoSettings[member].dupes)||0)));
      });
      // ミコン・ポンジャのボス戦時：基準値は「真の力」から、他の伝説・幻と同じ方法（レインボー No.xx 相当）で出した目安
      const duoBossStats = function(level, dupes){
        const eq = getRainbowEquivalent(DUO_TRUE_ATTACK), b = bossBase(eq), m = BOSS_VARIANT_MULT['レインボー'];
        const lvHp = bossLevelMultiplier(level, 'hp'), lvAt = bossLevelMultiplier(level, 'power');
        return { hp: b.hp * m * lvHp * bossDupeMultiplier(dupes, 'hp'), power: b.power * m * lvAt, lvHp: lvHp, lvAt: lvAt, no: eq };
      };
      const updateDuoStats = function(){
        const panel = document.getElementById('micon-ponja-duo-panel');
        if (!panel) return;
        duoMembers.forEach(function(member){
          const setting = duoSettings[member];
          const levelInput = document.getElementById('duo-' + member + '-level');
          const dupeInput = document.getElementById('duo-' + member + '-dupes');
          if (levelInput && document.activeElement !== levelInput) levelInput.value = String(setting.level);
          if (dupeInput && document.activeElement !== dupeInput) dupeInput.value = String(setting.dupes);
          const value = formatCompact(DUO_TRUE_ATTACK * levelMultiplier(setting.level) * duplicateMultiplier(setting.dupes));
          const hp = document.getElementById('duo-' + member + '-hp');
          const power = document.getElementById('duo-' + member + '-power');
          const multiplier = document.getElementById('duo-' + member + '-multiplier');
          if (hp) hp.innerHTML = formatCompact(DUO_TRUE_HP * levelMultiplier(setting.level) * duplicateMultiplier(setting.dupes)) + ' <span class="duo-estimated-label">(推定)</span>';
          if (power) power.textContent = value;
          const bhp = document.getElementById('duo-' + member + '-boss-hp'), bpw = document.getElementById('duo-' + member + '-boss-power'), bnote = document.getElementById('duo-' + member + '-boss-note');
          if (bhp && bpw) {
            const bd = duoBossStats(setting.level, setting.dupes);
            bhp.textContent = formatCompact(bd.hp); bpw.textContent = formatCompact(bd.power);
            if (bnote) {
              const fm3 = function(n){ return trim(Math.round(n * 1000) / 1000); };
              const parts = ['Lv倍率 HP ×' + fm3(bd.lvHp) + ' ／ 攻撃力 ×' + fm3(bd.lvAt), '凸 HP ×' + fm3(bossDupeMultiplier(setting.dupes, 'hp')) + '（攻撃力は増えない）'];
              if (setting.dupes > 0) parts.push('回避率 +' + bossEvasionBonus(setting.dupes) + '%');
              if (setting.level > 1 && setting.level < 100) parts.push('Lv100未満は概算');
              bnote.innerHTML = parts.map(function(t){ return '<span>' + escapeHtml(t) + '</span>'; }).join('');
            }
          }
          if (multiplier) multiplier.textContent = 'Lv倍率 ×' + trim(levelMultiplier(setting.level)) + ' ／ 凸倍率 ×' + trim(duplicateMultiplier(setting.dupes));
        });
      };
      const persistDuoSettings = function(){ try { localStorage.setItem(duoStoreKey,JSON.stringify(duoSettings)); } catch (_) {} };
      const bindDuoInput = function(member,kind,min,max){
        const input = document.getElementById('duo-' + member + '-' + (kind === 'level' ? 'level' : 'dupes'));
        if (!input) return;
        input.value = String(duoSettings[member][kind]);
        input.addEventListener('input',function(){
          const raw = input.value === '' ? min : Number(input.value);
          const value = Math.max(min,Math.min(max,Math.floor(Number.isFinite(raw) ? raw : min)));
          duoSettings[member][kind] = value;
          updateDuoStats();
        });
        input.addEventListener('change',function(){
          const raw = input.value === '' ? min : Number(input.value);
          const value = Math.max(min,Math.min(max,Math.floor(Number.isFinite(raw) ? raw : min)));
          duoSettings[member][kind] = value;
          input.value = String(value);
          persistDuoSettings();
          updateDuoStats();
        });
      };
      // ボス戦時のステータス（大きな数値＋倍率＋Lv別の早見表）
      const updateBossPanel = function(level, dupes){
        const host = document.getElementById('boss-panel'); if (!host) return;
        const special = hasDupe(row), bb = bossBaseFor(row);
        const fm = function(n){ return trim(Math.round(n * 1000) / 1000); };
        const lvHp = bossLevelMultiplier(level, 'hp'), lvAt = bossLevelMultiplier(level, 'power');
        const dHp = special ? bossDupeMultiplier(dupes, 'hp') : 1;
        let html = '<h3>⚔ ボス戦時のステータス' + (bb && bb.estimated ? ' <em>目安</em>' : '') + '</h3>';
        if (bb) {
          html += '<div class="boss-tiles"><div><small>ボス戦のHP</small><strong>' + escapeHtml(formatCompact(bb.hp * lvHp * dHp)) + '</strong></div><div><small>ボス戦の攻撃力</small><strong>' + escapeHtml(formatCompact(bb.power * lvAt)) + '</strong>' + (abilityMultFor(row) !== null ? '<span class="boss-ability">能力発動時 ' + escapeHtml(formatCompact(bb.power * lvAt * abilityMultFor(row))) + '</span>' : '') + '</div></div>';
          if (bb.estimated) html += '<p class="boss-approx-note">ボス戦の基準値は、レインボー No.' + String(bb.no).padStart(3, '0') + ' 相当のキャラの値から計算した目安です。</p>';
        }
        let g = '<div><small>ボス戦のLv倍率</small><b>HP ×' + fm(lvHp) + ' ／ 攻撃力 ×' + fm(lvAt) + '</b></div>';
        const vm = BOSS_VARIANT_MULT[row.variant];
        if (bb && !bb.estimated && vm && vm !== 1) g += '<div><small>ボス戦の変異倍率</small><b>×' + fm(vm) + '</b></div>';
        if (special) g += '<div><small>ボス戦の凸</small><b>HP ×' + fm(dHp) + ' ／ 攻撃力は増えない ／ 回避率 +' + bossEvasionBonus(dupes) + '%</b></div>';
        html += '<div class="boss-grid">' + g + '</div>';
        if (level > 1 && level < 100) html += '<p class="boss-approx-note">Lv100未満は概算です（70〜100のどこかで式が変わるため、正確なのはLv100以上）。</p>';
        if (!bb) html += '<p class="boss-approx-note">このキャラのボス戦の基準値は未判明のため、倍率だけ表示しています。</p>';
        const lvs = [1, 50, 100, 125, 150];
        let t = '<table class="boss-table' + (bb ? ' has-base' : '') + '"><thead><tr><th>Lv</th><th>HP倍率</th><th>攻撃力倍率</th>' + (bb ? '<th>HP</th><th>攻撃力</th>' + (abilityMultFor(row) !== null ? '<th>能力発動時</th>' : '') : '') + '</tr></thead><tbody>';
        lvs.forEach(function(l){
          t += '<tr' + (l === level ? ' class="now"' : '') + '><td>Lv.' + l + (l > 1 && l < 100 ? '（概算）' : '') + '</td><td>×' + fm(bossLevelMultiplier(l, 'hp')) + '</td><td>×' + fm(bossLevelMultiplier(l, 'power')) + '</td>' +
            (bb ? '<td>' + escapeHtml(formatCompact(bb.hp * bossLevelMultiplier(l, 'hp') * dHp)) + '</td><td>' + escapeHtml(formatCompact(bb.power * bossLevelMultiplier(l, 'power'))) + '</td>' + (abilityMultFor(row) !== null ? '<td>' + escapeHtml(formatCompact(bb.power * bossLevelMultiplier(l, 'power') * abilityMultFor(row))) + '</td>' : '') : '') + '</tr>';
        });
        t += '</tbody></table>';
        host.innerHTML = html + '<div class="up-scroll">' + t + '</div>';
      };
      const updateDetailStats = function(level, dupes){
        const levelLabel = document.getElementById('level-multiplier-label');
        const dupeLabel = document.getElementById('dupe-multiplier-label');
        if (levelLabel) levelLabel.textContent = 'Lv倍率 ×' + trim(levelMultiplier(level));
        if (dupeLabel) dupeLabel.textContent = '凸倍率 ×' + trim(duplicateMultiplier(dupes));
        const hp = document.getElementById('level-hp-result');
        const power = document.getElementById('level-power-result');
        if (hp) hp.textContent = statText('hp', level, dupes);
        if (power) power.textContent = statText('power', level, dupes) + (isMiconPonja ? '（' + abilityPowerText(level, dupes) + '）' : abilityActivatedPowerText(row, level, dupes));
        updateDuoStats();
        updateBossPanel(level, dupes);
      };
      elements.levelPanelHost.innerHTML = '<section class="level-panel"><div><label for="monster-level-input">個体レベル設定</label><div class="level-controls"><input id="monster-level-input" type="number" min="1" max="150" step="1" value="' + currentLevel + '" inputmode="numeric"><button type="button" class="input-clear" id="clear-monster-level" aria-label="レベル入力をクリア" title="入力をクリア">×</button><span class="level-multiplier" id="level-multiplier-label">Lv倍率 ×' + trim(levelMultiplier(currentLevel)) + '</span></div></div><div class="level-multiplier" id="level-current-label">Lv.' + currentLevel + '</div>' + (isLegendOrPhantom ? '<div><label for="monster-dupe-input">凸数設定（0〜10凸）</label><div class="level-controls"><input id="monster-dupe-input" type="number" min="0" max="10" step="1" value="' + currentDupes + '" inputmode="numeric"><button type="button" class="input-clear" id="clear-monster-dupe" aria-label="凸数入力をクリア" title="入力をクリア">×</button><span class="level-multiplier" id="dupe-multiplier-label">凸倍率 ×' + trim(duplicateMultiplier(currentDupes)) + '</span></div><small class="muted">計算式：1＋0.05×凸数（0凸＝1倍／10凸＝1.5倍）</small></div>' : '') + '<div class="level-result"><div><small>適用後 HP</small><strong id="level-hp-result">' + escapeHtml(statText('hp',currentLevel,currentDupes)) + '</strong></div><div><small>適用後 攻撃力</small><strong id="level-power-result">' + escapeHtml(statText('power',currentLevel,currentDupes) + (isMiconPonja ? '（' + abilityPowerText(currentLevel,currentDupes) + '）' : abilityActivatedPowerText(row,currentLevel,currentDupes))) + '</strong></div></div></section>';
      elements.levelPanelHost.insertAdjacentHTML('beforeend', '<section class="boss-panel" id="boss-panel"></section>');
      updateBossPanel(currentLevel, currentDupes);
      const bindInputClear = function(buttonId, inputId, resetValue){
        const button = document.getElementById(buttonId);
        const input = document.getElementById(inputId);
        if (!button || !input) return;
        button.addEventListener('mousedown', function(event){ event.preventDefault(); });
        button.addEventListener('click', function(){
          input.value = String(resetValue);
          input.dispatchEvent(new Event('input', {bubbles:true}));
          input.dispatchEvent(new Event('change', {bubbles:true}));
          input.focus();
        });
      };
      bindInputClear('clear-monster-level','monster-level-input',1);
      bindInputClear('clear-monster-dupe','monster-dupe-input',0);
      if (isMiconPonja) {
        elements.levelPanelHost.insertAdjacentHTML('beforeend',
          '<section class="duo-feature"><button type="button" id="micon-ponja-duo-toggle" class="duo-toggle" aria-expanded="false" aria-controls="micon-ponja-duo-panel">二人そろった時のステータスを見る</button>' +
          '<div id="micon-ponja-duo-panel" class="duo-panel" hidden><p class="duo-caption">二人を同時に編成した場合の個別ステータス</p><div class="duo-stats-grid"><article class="duo-member" data-duo-member="micon"><b>ミコン</b><label for="duo-micon-level">レベル（1〜150）</label><div class="duo-input-row"><input id="duo-micon-level" class="duo-number" type="number" min="1" max="150" step="1" inputmode="numeric"><button type="button" class="input-clear" id="clear-duo-micon-level" aria-label="miconのレベル入力をクリア" title="入力をクリア">×</button></div><label for="duo-micon-dupes">凸数（0〜10）</label><div class="duo-input-row"><input id="duo-micon-dupes" class="duo-number" type="number" min="0" max="10" step="1" inputmode="numeric"><button type="button" class="input-clear" id="clear-duo-micon-dupes" aria-label="miconの凸数入力をクリア" title="入力をクリア">×</button></div><div class="duo-result"><span>HP</span><strong id="duo-micon-hp">200.9M <span class="duo-estimated-label">(推定)</span></strong><span>攻撃力</span><strong id="duo-micon-power">10M</strong></div><small id="duo-micon-multiplier"></small><div class="duo-boss"><b>⚔ ボス戦時 <em>目安</em></b><div class="duo-boss-row"><span><small>HP</small><strong id="duo-micon-boss-hp"></strong></span><span><small>攻撃力</small><strong id="duo-micon-boss-power"></strong></span></div><div class="duo-boss-note" id="duo-micon-boss-note"></div></div></article><article class="duo-member" data-duo-member="ponja"><b>ポンジャ</b><label for="duo-ponja-level">レベル（1〜150）</label><div class="duo-input-row"><input id="duo-ponja-level" class="duo-number" type="number" min="1" max="150" step="1" inputmode="numeric"><button type="button" class="input-clear" id="clear-duo-ponja-level" aria-label="ponjaのレベル入力をクリア" title="入力をクリア">×</button></div><label for="duo-ponja-dupes">凸数（0〜10）</label><div class="duo-input-row"><input id="duo-ponja-dupes" class="duo-number" type="number" min="0" max="10" step="1" inputmode="numeric"><button type="button" class="input-clear" id="clear-duo-ponja-dupes" aria-label="ponjaの凸数入力をクリア" title="入力をクリア">×</button></div><div class="duo-result"><span>HP</span><strong id="duo-ponja-hp">200.9M <span class="duo-estimated-label">(推定)</span></strong><span>攻撃力</span><strong id="duo-ponja-power">10M</strong></div><small id="duo-ponja-multiplier"></small><div class="duo-boss"><b>⚔ ボス戦時 <em>目安</em></b><div class="duo-boss-row"><span><small>HP</small><strong id="duo-ponja-boss-hp"></strong></span><span><small>攻撃力</small><strong id="duo-ponja-boss-power"></strong></span></div><div class="duo-boss-note" id="duo-ponja-boss-note"></div></div></article></div><small>HPはアヤツリッチと同じ200.9Mを基準にした推定値です。攻撃力の基準値は二人とも10.049M。レベル倍率と凸倍率は各キャラ別に計算します。</small></div></section>');
        const duoToggle = document.getElementById('micon-ponja-duo-toggle');
        const duoPanel = document.getElementById('micon-ponja-duo-panel');
        duoToggle.addEventListener('click', function(){
          const expanded = duoToggle.getAttribute('aria-expanded') === 'true';
          duoToggle.setAttribute('aria-expanded', String(!expanded));
          duoPanel.hidden = expanded;
          duoToggle.textContent = expanded ? '二人そろった時のステータスを見る' : '二人そろった時のステータスを閉じる';
        });
        duoMembers.forEach(function(member){ bindDuoInput(member,'level',1,150); bindDuoInput(member,'dupes',0,10); bindInputClear('clear-duo-'+member+'-level','duo-'+member+'-level',1); bindInputClear('clear-duo-'+member+'-dupes','duo-'+member+'-dupes',0); });
        updateDuoStats();
      }
      const levelInput = document.getElementById('monster-level-input');
      levelInput.addEventListener('input', function(){ const lv=Math.max(1,Math.min(150,Math.floor(Number(levelInput.value)||1))); const dupeInput=document.getElementById('monster-dupe-input'); updateDetailStats(lv,dupeInput ? Math.max(0,Math.min(10,Math.floor(Number(dupeInput.value)||0))) : 0); });
      levelInput.addEventListener('change', function(){ const lv=Math.max(1,Math.min(150,Math.floor(Number(levelInput.value)||1))); levelInput.value=String(lv); monsterLevels[row.key]=lv; persistLevels(); render(); document.getElementById('level-current-label').textContent='Lv.'+lv; });
      const dupeInput = document.getElementById('monster-dupe-input');
      if (dupeInput) {
        dupeInput.addEventListener('input', function(){ const d=Math.max(0,Math.min(10,Math.floor(Number(dupeInput.value)||0))); updateDetailStats(Math.max(1,Math.min(150,Math.floor(Number(levelInput.value)||1))),d); });
        dupeInput.addEventListener('change', function(){ const d=Math.max(0,Math.min(10,Math.floor(Number(dupeInput.value)||0))); dupeInput.value=String(d); monsterDupes[row.key]=d; try { localStorage.setItem('monster-bestiary-dupes',JSON.stringify(monsterDupes)); } catch (_) {} updateDetailStats(getLevel(row),d); render(); });
      }
      const excluded = new Set(['odds_mantissa', 'odds_suffix', 'odds_exponent']);
      elements.detailGrid.innerHTML = Object.entries(row.raw).filter(function (entry) {
        return !excluded.has(entry[0]) && entry[0] !== 'source_image' && entry[0] !== 'notes';
      }).map(function (entry) {
        return '<div class="detail-item"><dt>' + escapeHtml(labelFor(entry[0])) + '</dt><dd>' + escapeHtml(valueFor(entry[0], entry[1])) + '</dd></div>';
      }).join('');
      const traitHost = document.getElementById('trait-detail-host');
      if (traitHost) {
        const traits = traitDetailsFor(row);
        traitHost.innerHTML = traits.length
          ? '<section class="trait-detail"><h3>能力の詳細</h3><ul>' + traits.map(function (line) { return '<li>' + escapeHtml(line) + '</li>'; }).join('') + '</ul></section>'
          : '';
      }
      const source = row.raw.source_image || '出典画像パスなし';
      const notes = row.raw.notes ? '／' + row.raw.notes : '';
      elements.sourceNote.textContent = '出典: ' + source + notes;
      if (!elements.dialog.open) {
        // スマホの「戻る」ボタンで詳細を閉じられるよう、開くときに履歴を1つ積む
        try {
          if (suppressPush || pendingBack) { suppressPush = false; }
          else if (initialDeepLink) { history.replaceState({ dlg: 1, base: 1 }, '', '#m=' + encodeURIComponent(row.key)); initialDeepLink = false; }
          else { history.pushState({ dlg: 1 }, '', '#m=' + encodeURIComponent(row.key)); }
        } catch (_) {}
        elements.dialog.showModal();
      }
      updateDetailNav(row);
    }

    elements.body.addEventListener('click', function (event) {
      const compareButton = event.target.closest('[data-compare]');
      if (compareButton) { const key = compareButton.dataset.compare; if (compareSelection.has(key)) compareSelection.delete(key); else if (compareSelection.size < 3) compareSelection.add(key); else { compareButton.textContent = '最大3体'; setTimeout(render, 700); return; } render(); return; }
      const favoriteButton = event.target.closest('[data-favorite]');
      if (favoriteButton) { const key = favoriteButton.dataset.favorite; if (favorites.has(key)) favorites.delete(key); else favorites.add(key); persistFavorites(); render(); return; }
      const target = event.target.closest('.card-open[data-key]');
      if (target) openDetail(rows.find(function (row) { return row.key === target.dataset.key; }));
    });
    document.getElementById('dialog-close').addEventListener('click', function () { elements.dialog.close(); });
    elements.dialog.addEventListener('click', function (event) { if (event.target === elements.dialog) elements.dialog.close(); });
    [elements.search, elements.category, elements.variant, elements.evidence, elements.sort].forEach(function (element) { element.addEventListener('input', function(){currentPage=1;render();}); });
    document.querySelectorAll('.quick-chip').forEach(button => button.addEventListener('click', function () { quickCategory = button.dataset.quick; elements.category.value = 'all'; currentPage=1; render(); }));
    document.getElementById('favorites-toggle').addEventListener('click', function () { favoritesOnly = !favoritesOnly; render(); });
    document.getElementById('reset-filters').addEventListener('click', function () { elements.search.value='';elements.category.value='all';elements.variant.value='all';elements.evidence.value='all';elements.sort.value='default';quickCategory='all';favoritesOnly=false;currentPage=1;render(); });

    const catalogSection = document.querySelector('.catalog');
    function setView(mode){
      const list=mode==='list';
      catalogSection.classList.toggle('list-mode',list);
      document.getElementById('grid-view').classList.toggle('active',!list);
      document.getElementById('list-view').classList.toggle('active',list);
      document.getElementById('grid-view').setAttribute('aria-pressed',String(!list));
      document.getElementById('list-view').setAttribute('aria-pressed',String(list));
      try { localStorage.setItem('monster-bestiary-view', list ? 'list' : 'grid'); } catch (_) {}
    }
    document.getElementById('grid-view').addEventListener('click',()=>setView('grid'));
    document.getElementById('list-view').addEventListener('click',()=>setView('list'));
    try { setView(localStorage.getItem('monster-bestiary-view') === 'list' ? 'list' : 'grid'); } catch (_) { setView('grid'); }
    document.getElementById('random-monster').addEventListener('click',()=>{const pool=filterRows();if(!pool.length)return;const chosen=pool[Math.floor(Math.random()*pool.length)];openDetail(chosen);});
    document.getElementById('compare-clear').addEventListener('click',()=>{compareSelection.clear();render();});
    document.getElementById('compare-close').addEventListener('click',()=>document.getElementById('compare-dialog').close());
    document.getElementById('compare-open').addEventListener('click',()=>{
      const chosen=rows.filter(row=>compareSelection.has(row.key));if(chosen.length<2)return;
      const comparisonStatText=(r,field)=>{const base=levelBase(r,field);if(base===null)return '未記録';const special=hasDupe(r);return formatCompact(base*levelMultiplier(getLevel(r))*(special?duplicateMultiplier(getDupes(r)):1));};
      const isMP=r=>r.name==='ミコン'||r.name==='ポンジャ';
      const abilityCompareText=r=>isMP(r)?formatCompact(DUO_TRUE_ATTACK*levelMultiplier(getLevel(r))*duplicateMultiplier(getDupes(r))):'—';
      const KEYROWS=['レベル・凸適用HP','レベル・凸適用攻撃力'];
      const allMetrics=[['設定レベル・凸',r=>'Lv.'+getLevel(r)+' ／ '+getDupes(r)+'凸（Lv×'+trim(levelMultiplier(getLevel(r)))+'・凸×'+trim(duplicateMultiplier(getDupes(r)))+'）'],['レベル・凸適用HP',r=>comparisonStatText(r,'hp')],['レベル・凸適用攻撃力',r=>comparisonStatText(r,'power')+(isMP(r)?'（能力発動時 '+abilityCompareText(r)+'）':'')],['能力発動時攻撃力',r=>abilityCompareText(r)],['固有効果',r=>r.effect||'未記録'],['確率・出現率',r=>r.chance],['カテゴリ',r=>r.category],['レアリティ・変異',r=>r.rarityVariant],['根拠状態',r=>statusView(r.status).label]];
      // 全員「—」の行（能力発動時攻撃力など）は出さない
      const metrics=allMetrics.filter(([label,get])=>!(label==='能力発動時攻撃力'&&chosen.every(r=>get(r)==='—')));
      const isMobile=window.matchMedia('(max-width: 700px)').matches;
      if(isMobile){
        const cards=chosen.map(r=>'<section class="compare-mobile-card"><header class="compare-mobile-monster"><img src="'+(getImageAsset(r.imageKey||r.key)||'')+'" alt=""><strong>'+escapeHtml(r.name)+'</strong></header><dl>'+metrics.map(([label,get])=>'<div class="compare-mobile-row'+(KEYROWS.indexOf(label)>=0?' cmp-key':'')+'"><dt>'+label+'</dt><dd>'+escapeHtml(get(r))+'</dd></div>').join('')+'</dl></section>').join('');
        document.getElementById('compare-content').innerHTML='<p class="compare-help">HP・攻撃力は、いちばん高いものに「最高」が付きます。</p><div class="compare-mobile-list">'+cards+'</div>';
      }else{
        const head='<tr><th>比較項目</th>'+chosen.map(r=>'<th><img src="'+(getImageAsset(r.imageKey||r.key)||'')+'" alt=""><br>'+escapeHtml(r.name)+'</th>').join('')+'</tr>';
        const body=metrics.map(([label,get])=>{const k=KEYROWS.indexOf(label)>=0;return '<tr'+(k?' class="cmp-key"':'')+'><th>'+label+'</th>'+chosen.map(r=>'<td'+(k?' class="cmp-num"':'')+'>'+escapeHtml(get(r))+'</td>').join('')+'</tr>';}).join('');
        document.getElementById('compare-content').innerHTML='<p class="compare-help">HP・攻撃力は、いちばん高いものに「最高」が付きます。Lv・凸は、各キャラのカードや詳細で変えられます。</p><div><table class="compare-table">'+head+body+'</table></div>';
      }
      const dialog=document.getElementById('compare-dialog');
      if(typeof dialog.showModal==='function') dialog.showModal(); else dialog.setAttribute('open','');
    });
    document.getElementById('page-prev').addEventListener('click',()=>{currentPage=Math.max(1,currentPage-1);render();document.querySelector('.catalog').scrollIntoView({behavior:'smooth',block:'start'});});
    document.getElementById('page-next').addEventListener('click',()=>{currentPage++;render();document.querySelector('.catalog').scrollIntoView({behavior:'smooth',block:'start'});});
    document.getElementById('page-size').addEventListener('change',event=>{pageSize=event.target.value==='all'?Infinity:Number(event.target.value);currentPage=1;render();});

    const bulkLevelClear = document.getElementById('clear-bulk-level');
    if (bulkLevelClear) {
      const bulkLevelInput = document.getElementById('bulk-level-input');
      bulkLevelClear.addEventListener('mousedown', function(event){ event.preventDefault(); });
      bulkLevelClear.addEventListener('click', function(){ bulkLevelInput.value='1'; bulkLevelInput.focus(); });
    }

    // 一括レベル設定：現在の検索・絞り込みに一致する全件へ適用
    document.getElementById('apply-bulk-level').addEventListener('click', function(){
      const input=document.getElementById('bulk-level-input');
      const raw=Number(input.value);
      if(!Number.isFinite(raw)||!Number.isInteger(raw)||raw<1||raw>150){alert('レベルは1〜150の整数で入力してください。');input.focus();return;}
      const targets=filterRows();
      if(!targets.length){alert('設定対象のモンスターがいません。');return;}
      if(!confirm('現在の検索・絞り込みに一致する '+targets.length+'体を Lv.'+raw+' に変更します。よろしいですか？'))return;
      targets.forEach(row=>{monsterLevels[row.key]=raw;});
      persistLevels();render();
      alert(targets.length+'体を Lv.'+raw+' に設定しました。');
    });
    document.getElementById('reset-bulk-level').addEventListener('click', function(){
      const targets=filterRows();
      if(!targets.length){alert('対象のモンスターがいません。');return;}
      const changed=targets.filter(row=>getLevel(row)!==1);
      if(!changed.length){alert('対象はすべて Lv.1 です。');return;}
      if(!confirm('検索・絞り込みに一致する '+changed.length+'体のレベルを Lv.1 に戻します。よろしいですか？'))return;
      changed.forEach(row=>{delete monsterLevels[row.key];});
      persistLevels();render();
      alert(changed.length+'体を Lv.1 に戻しました。');
    });

    // 一括凸設定：現在の検索・絞り込みに一致する伝説・幻・ボスのみが対象
    const bulkDupeInput = document.getElementById('bulk-dupe-input');
    const bulkDupeClear = document.getElementById('clear-bulk-dupe');
    if (bulkDupeClear && bulkDupeInput) {
      bulkDupeClear.addEventListener('mousedown', function(event){ event.preventDefault(); });
      bulkDupeClear.addEventListener('click', function(){ bulkDupeInput.value='0'; bulkDupeInput.focus(); });
    }
    document.getElementById('apply-bulk-dupe').addEventListener('click', function(){
      const input=document.getElementById('bulk-dupe-input');
      const raw=Number(input.value);
      if(!Number.isFinite(raw)||!Number.isInteger(raw)||raw<0||raw>10){alert('凸数は0〜10の整数で入力してください。');input.focus();return;}
      const targets=filterRows().filter(row=>hasDupe(row));
      if(!targets.length){alert('現在の検索・絞り込みに一致する伝説・幻・ボスの対象がいません。');return;}
      if(!confirm('現在の検索・絞り込みに一致する伝説・幻・ボス '+targets.length+'体を '+raw+'凸 に変更します。よろしいですか？'))return;
      targets.forEach(row=>{monsterDupes[row.key]=raw;});
      try { localStorage.setItem('monster-bestiary-dupes',JSON.stringify(monsterDupes)); } catch (_) {}
      render();
      alert(targets.length+'体を '+raw+'凸 に設定しました。');
    });
    document.getElementById('reset-bulk-dupe').addEventListener('click', function(){
      const targets=filterRows().filter(row=>hasDupe(row));
      if(!targets.length){alert('現在の検索・絞り込みに一致する伝説・幻・ボスの対象がいません。');return;}
      const changed=targets.filter(row=>getDupes(row)!==0);
      if(!changed.length){alert('対象はすべて0凸です。');return;}
      if(!confirm('検索・絞り込みに一致する伝説・幻・ボス '+changed.length+'体の凸を0に戻します。よろしいですか？'))return;
      changed.forEach(row=>{delete monsterDupes[row.key];});
      try { localStorage.setItem('monster-bestiary-dupes',JSON.stringify(monsterDupes)); } catch (_) {}
      render();
      alert(changed.length+'体を0凸に戻しました。');
    });

    function downloadJson(filename,obj){
      const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'});
      const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    document.getElementById('backup-settings').addEventListener('click',function(){
      downloadJson('monkore-settings-backup.json',{format:'monkore-settings',version:1,exportedAt:new Date().toISOString(),levels:monsterLevels,dupes:monsterDupes,favorites:Array.from(favorites)});
    });
    document.getElementById('restore-settings').addEventListener('click',function(){document.getElementById('settings-file').click();});
    document.getElementById('settings-file').addEventListener('change',async function(event){
      const file=event.target.files&&event.target.files[0];if(!file)return;
      try{
        if(file.size>1024*1024)throw new Error('ファイルサイズが大きすぎます（上限1MB）。');
        const data=JSON.parse(await file.text());
        if(!data||data.format!=='monkore-settings'||data.version!==1||!data.levels||typeof data.levels!=='object'||Array.isArray(data.levels)||!Array.isArray(data.favorites))throw new Error('モンコレ設定バックアップではありません。');
        if(!confirm('現在のレベル・お気に入り設定をバックアップ内容で置き換えます。よろしいですか？'))return;
        const validKeys=new Set(rows.map(row=>row.key));
        Object.keys(monsterLevels).forEach(key=>delete monsterLevels[key]);
        Object.entries(data.levels).forEach(([key,value])=>{const n=Number(value);if(validKeys.has(key)&&Number.isInteger(n)&&n>=1&&n<=150)monsterLevels[key]=n;});
        if(data.dupes&&typeof data.dupes==='object'&&!Array.isArray(data.dupes)){
          Object.keys(monsterDupes).forEach(key=>delete monsterDupes[key]);
          Object.entries(data.dupes).forEach(([key,value])=>{const n=Number(value);if(validKeys.has(key)&&Number.isInteger(n)&&n>=0&&n<=10)monsterDupes[key]=n;});
          try { localStorage.setItem('monster-bestiary-dupes',JSON.stringify(monsterDupes)); } catch (_) {}
        }
        favorites=new Set(data.favorites.filter(key=>typeof key==='string'&&validKeys.has(key))); 
        persistLevels();persistFavorites();render();
        alert('バックアップを復元しました。');
      }catch(error){alert('復元できませんでした：'+error.message);}
      finally{event.target.value='';}
    });

    document.getElementById('export-csv').addEventListener('click', exportCsv);
    const topButton=document.getElementById('back-to-top');
    window.addEventListener('scroll',function(){topButton.classList.toggle('visible',window.scrollY>500);},{passive:true});
    topButton.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'});});
    document.addEventListener('keydown',function(event){if(event.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){event.preventDefault();elements.search.focus();}if(event.key==='Escape'&&elements.dialog.open&&!document.getElementById('lightbox').open)elements.dialog.close();});
    const clearSearchButton=document.getElementById('clear-search');
    clearSearchButton.addEventListener('click',function(){elements.search.value='';elements.search.dispatchEvent(new Event('input',{bubbles:true}));elements.search.focus();});
    document.addEventListener('keydown',function(event){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();elements.search.focus();elements.search.select();}});

    function addList(id, values) {
      document.getElementById(id).innerHTML = values.map(function (value) { return '<li>' + escapeHtml(value) + '</li>'; }).join('');
    }
    addList('interpretation-list', DATA.interpretation_rules);
    addList('gap-list', DATA.known_gaps);

    const normalRules = DATA.variant_rules.filter(function (rule) { return rule.group === '通常変異'; });
    const phantomRules = DATA.variant_rules.filter(function (rule) { return rule.group === '幻の変異'; });
    document.getElementById('normal-multipliers').innerHTML = normalRules.map(function (rule) { return '<span>' + escapeHtml(rule.variant) + ' ×' + rule.multiplier + '</span>'; }).join('');
    document.getElementById('phantom-multipliers').innerHTML = phantomRules.map(function (rule) { return '<span>' + escapeHtml(rule.variant) + ' ×' + rule.multiplier + '</span>'; }).join('');
    document.getElementById('phantom-multipliers').insertAdjacentHTML('beforebegin', '<span>伝説 ×1</span>');
    renderRecentViewed();
    render();





    // ---- 最初/最後のページ・画像拡大・文字サイズ・検索ジャンプ ----
    document.getElementById('page-first').addEventListener('click', () => { currentPage = 1; render(); document.querySelector('.catalog').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    document.getElementById('page-last').addEventListener('click', () => { currentPage = Number.MAX_SAFE_INTEGER; render(); document.querySelector('.catalog').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    (function () {
      const syncPager = () => {
        document.getElementById('page-first').disabled = document.getElementById('page-prev').disabled;
        document.getElementById('page-last').disabled = document.getElementById('page-next').disabled;
      };
      new MutationObserver(syncPager).observe(document.getElementById('page-status'), { childList: true, characterData: true, subtree: true });
      syncPager();
    })();
    (function () {
      const box = document.getElementById('lightbox'), img = document.getElementById('lightbox-img');
      document.getElementById('dialog-art').addEventListener('click', function (e) {
        const src = e.target.closest('img'); if (!src) return;
        img.src = src.src; img.alt = src.alt || '';
        if (typeof box.showModal === 'function') box.showModal(); else box.setAttribute('open', '');
      });
      box.addEventListener('click', () => { if (box.close) box.close(); else box.removeAttribute('open'); });
      document.getElementById('dialog-art').style.cursor = 'zoom-in';
    })();
    (function () {
      const KEY = 'monster-bestiary-fontsize'; const row = document.getElementById('size-row'); if (!row) return;
      const apply = pct => { document.documentElement.style.fontSize = pct + '%'; row.querySelectorAll('button').forEach(b => b.classList.toggle('active', Number(b.dataset.size) === pct)); };
      let saved = 100; try { saved = Number(localStorage.getItem(KEY)) || 100; } catch (_) {}
      if (![90, 100, 115, 130].includes(saved)) saved = 100; apply(saved);
      row.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const pct = Number(b.dataset.size); apply(pct); try { localStorage.setItem(KEY, String(pct)); } catch (_) {} showToast('文字サイズ：' + b.textContent); });
    })();
    (function () {
      const btn = document.getElementById('jump-search');
      window.addEventListener('scroll', () => btn.classList.toggle('visible', window.scrollY > 700), { passive: true });
      btn.addEventListener('click', () => {
        const y = window.scrollY + elements.search.getBoundingClientRect().top - window.innerHeight / 3;
        try { window.scrollTo({ top: Math.max(0, y), behavior: 'instant' }); } catch (_) { window.scrollTo(0, Math.max(0, y)); }
        elements.search.focus();
      });
    })();
    // ---- レベル別早見表（詳細ダイアログ） ----
    let levelTableOpen = true; try { levelTableOpen = localStorage.getItem('monster-bestiary-leveltable') !== 'closed'; } catch (_) {}
    function renderLevelTable(row) {
      const host = document.getElementById('level-table-host'); if (!host || !row) return;
      const special = hasDupe(row);
      const liveInt = (id, min, max, fallback) => { const el = document.getElementById(id); if (!el || el.value === '') return fallback; const n = Math.floor(Number(el.value)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback; };
      const dupes = special ? liveInt('monster-dupe-input', 0, 10, getDupes(row)) : 0; const dm = special ? duplicateMultiplier(dupes) : 1; const cur = liveInt('monster-level-input', 1, 150, getLevel(row));
      const hpBase = levelBase(row, 'hp'), pwBase = levelBase(row, 'power');
      const isDuo = row.name === 'ミコン' || row.name === 'ポンジャ';
      const abMul = (window.ABILITY_POWER_MULTIPLIERS || {})[row.name] ?? null;
      const hasAbility = isDuo || (abMul !== null && pwBase !== null);
      const abilityAt = lv => isDuo ? DUO_TRUE_ATTACK * levelMultiplier(lv) * dm : pwBase * levelMultiplier(lv) * dm * abMul;
      const levels = [1, 10, 25, 50, 75, 100, 125, 150]; if (levels.indexOf(cur) < 0) levels.push(cur); levels.sort((a, b) => a - b);
      const cell = (base, lv) => base === null ? '未記録' : formatCompact(base * levelMultiplier(lv) * dm);
      const rowsHtml = levels.map(lv => '<tr data-lv="' + lv + '"' + (lv === cur ? ' class="cur"' : '') + ' tabindex="0"><th scope="row">Lv.' + lv + (lv === cur ? ' <small>現在</small>' : '') + '</th><td>' + escapeHtml(cell(hpBase, lv)) + '</td><td>' + escapeHtml(cell(pwBase, lv)) + '</td>' + (hasAbility ? '<td>' + escapeHtml(formatCompact(abilityAt(lv))) + '</td>' : '') + '</tr>').join('');
      host.innerHTML = '<details class="level-table-fold" id="level-table-fold"' + (levelTableOpen ? ' open' : '') + '><summary>📊 レベル別早見表' + (special ? '（' + dupes + '凸・凸倍率×' + trim(dm) + '）' : '') + '</summary><div class="level-table-wrap"><table class="level-table"><thead><tr><th>Lv</th><th>HP</th><th>攻撃力</th>' + (hasAbility ? '<th>能力発動時</th>' : '') + '</tr></thead><tbody>' + rowsHtml + '</tbody></table><p class="muted level-table-note">行をタップすると、そのレベルに設定します。</p></div></details>';
      const fold = document.getElementById('level-table-fold');
      fold.addEventListener('toggle', function () { levelTableOpen = fold.open; try { localStorage.setItem('monster-bestiary-leveltable', fold.open ? 'open' : 'closed'); } catch (_) {} });
    }
    document.getElementById('level-table-host').addEventListener('click', function (e) {
      const tr = e.target.closest('tr[data-lv]'); if (!tr) return; const input = document.getElementById('monster-level-input'); if (!input) return;
      input.value = tr.dataset.lv; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    document.getElementById('level-table-host').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return; const tr = e.target.closest('tr[data-lv]'); if (!tr) return; e.preventDefault(); tr.click();
    });
    ['input', 'change'].forEach(function (ev) {
      elements.dialog.addEventListener(ev, function (e) {
        if (!e.target || e.target.closest('#level-table-host')) return;
        setTimeout(function () { const r = rows.find(x => x.key === currentDetailKey); if (r && elements.dialog.open) renderLevelTable(r); }, 0);
      });
    });
    // ---- 絞り込み条件のタグ（×で1つずつ解除） ----
    function updateFilterTags() {
      const box = document.getElementById('filter-tags'); if (!box) return;
      const tags = [];
      const q = elements.search.value.trim(); if (q) tags.push(['search', '検索：' + q]);
      const opt = el => el.options[el.selectedIndex] ? el.options[el.selectedIndex].textContent.trim() : '';
      if (elements.category.value !== 'all') tags.push(['category', 'カテゴリ：' + opt(elements.category)]);
      if (elements.variant.value !== 'all') tags.push(['variant', '変異：' + opt(elements.variant)]);
      if (elements.evidence.value !== 'all') tags.push(['evidence', '根拠：' + opt(elements.evidence)]);
      if (quickCategory !== 'all') tags.push(['quick', 'ボタン：' + quickCategory]);
      if (favoritesOnly) tags.push(['fav', '★ お気に入りのみ']);
      box.hidden = tags.length === 0;
      box.innerHTML = tags.map(t => '<button type="button" class="filter-tag" data-tag="' + t[0] + '" aria-label="' + escapeHtml(t[1]) + ' を解除">' + escapeHtml(t[1]) + ' <span aria-hidden="true">×</span></button>').join('');
    }
    document.getElementById('filter-tags').addEventListener('click', function (e) {
      const b = e.target.closest('.filter-tag'); if (!b) return; const t = b.dataset.tag;
      if (t === 'search') { elements.search.value = ''; elements.search.dispatchEvent(new Event('input', { bubbles: true })); }
      else if (t === 'category' || t === 'variant' || t === 'evidence') { elements[t].value = 'all'; elements[t].dispatchEvent(new Event('change', { bubbles: true })); }
      else if (t === 'quick') { const c = document.querySelector('.quick-chip[data-quick="all"]'); if (c) c.click(); }
      else if (t === 'fav') { document.getElementById('favorites-toggle').click(); }
    });
    ['input', 'change', 'click'].forEach(ev => document.addEventListener(ev, () => setTimeout(updateFilterTags, 0)));
    updateFilterTags();
    // ---- 使いやすさ：通知（トースト）・名前候補・ガイドの開閉記憶 ----
    function showToast(msg) {
      let t = document.getElementById('toast');
      if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
      t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 1900);
    }
    const nameOf = key => { const r = rows.find(x => x.key === key); return r ? r.name : ''; };
    elements.body.addEventListener('click', function (event) {
      const f = event.target.closest('[data-favorite]');
      if (f) { const k = f.dataset.favorite; showToast(favorites.has(k) ? '★ お気に入りに追加：' + nameOf(k) : '☆ お気に入りを解除：' + nameOf(k)); return; }
      const c = event.target.closest('[data-compare]');
      if (c) { const k = c.dataset.compare; showToast(compareSelection.has(k) ? '⚖ 比較に追加：' + nameOf(k) + '（' + compareSelection.size + '/3）' : '比較から外しました：' + nameOf(k)); }
    });
    document.getElementById('detail-fav').addEventListener('click', function () { setTimeout(function () { const k = currentDetailKey; if (k) showToast(favorites.has(k) ? '★ お気に入りに追加：' + nameOf(k) : '☆ お気に入りを解除：' + nameOf(k)); }, 0); });
    document.getElementById('detail-compare').addEventListener('click', function () { setTimeout(function () { const k = currentDetailKey; if (!k) return; if (compareSelection.has(k)) showToast('⚖ 比較に追加：' + nameOf(k) + '（' + compareSelection.size + '/3）'); else showToast('比較から外しました：' + nameOf(k)); }, 0); });
    const isSpecial = r => hasDupe(r);
    document.getElementById('apply-bulk-level').addEventListener('click', () => showToast('表示中の' + filterRows().length + '件をLv' + getLevelValue('bulk-level-input') + 'にしました'));
    document.getElementById('apply-bulk-dupe').addEventListener('click', () => showToast('表示中の伝説・幻・ボス ' + filterRows().filter(isSpecial).length + '件を' + getLevelValue('bulk-dupe-input') + '凸にしました'));
    document.getElementById('reset-bulk-level').addEventListener('click', () => showToast('表示中の対象のLvを1に戻しました'));
    document.getElementById('reset-bulk-dupe').addEventListener('click', () => showToast('表示中の対象の凸を0に戻しました'));
    document.getElementById('export-csv').addEventListener('click', () => showToast('CSVを出力しました（' + filterRows().length + '件）'));
    document.getElementById('backup-settings').addEventListener('click', () => showToast('バックアップを保存しました'));
    document.getElementById('reset-filters').addEventListener('click', () => showToast('条件をリセットしました'));
    function getLevelValue(id) { const el = document.getElementById(id); return el ? el.value : ''; }
    document.getElementById('empty-state').addEventListener('click', function (e) { if (e.target.closest('#empty-reset')) document.getElementById('reset-filters').click(); });
    (function () {
      const dl = document.getElementById('name-list'); if (!dl) return;
      const names = Array.from(new Set(rows.map(r => r.name).filter(Boolean)));
      dl.innerHTML = names.map(n => '<option value="' + escapeHtml(n) + '"></option>').join('');
      const g = document.getElementById('guide-fold'); if (!g) return;
      let state = null; try { state = localStorage.getItem('monster-bestiary-guide'); } catch (_) {}
      g.open = state !== 'closed';
      g.addEventListener('toggle', function () { try { localStorage.setItem('monster-bestiary-guide', g.open ? 'open' : 'closed'); } catch (_) {} });
    })();
    // ---- 便利機能：詳細の前後移動・お気に入り・コピー、表示設定の記憶 ----
    // 特殊能力キャラのタブから詳細を開いたときだけ、前後移動の対象をそのタブのキャラにする（閉じると元に戻る）
    let detailListOverride = null;
    function updateDetailNav(row) {
      const list = detailListOverride || filterRows(); const i = list.findIndex(r => r.key === row.key);
      document.getElementById('detail-pos').textContent = i >= 0 ? (i + 1) + ' / ' + list.length : '絞り込み外';
      const multi = list.length > 1;
      document.getElementById('detail-prev').disabled = !multi; document.getElementById('detail-next').disabled = !multi;
      const fav = document.getElementById('detail-fav'); const on = favorites.has(row.key);
      fav.textContent = on ? '★' : '☆'; fav.setAttribute('aria-pressed', String(on));
      document.getElementById('detail-compare').textContent = compareSelection.has(row.key) ? '✓ 比較中' : '＋ 比較';
      renderLevelTable(row);
      addStepButtons('monster-level-input', [['−10', -10], ['−1', -1], ['＋1', 1], ['＋10', 10]], [['Lv1', 1], ['50', 50], ['100', 100], ['150', 150]]);
      addStepButtons('monster-dupe-input', [['−1', -1], ['＋1', 1]], [['0凸', 0], ['5凸', 5], ['10凸', 10]]);
      const rankEl = document.getElementById('detail-rank');
      if (rankEl) {
        const rankOf = field => { const v = levelBase(row, field); if (v === null) return null; return 1 + rows.filter(r => { const x = levelBase(r, field); return x !== null && x > v; }).length; };
        const rh = rankOf('hp'), rp = rankOf('power');
        rankEl.textContent = ((rh && rp) ? 'Lv1・0凸の強さ順位：HP ' + rh + '位／攻撃力 ' + rp + '位（全' + rows.length + '件中）' : '') + (row.rainbowEquivalent != null ? (rh && rp ? ' ｜ ' : '') + '通常キャラのレインボー No.' + String(row.rainbowEquivalent).padStart(3, '0') + ' 相当（攻撃力基準の参考目安）' : '');
      }
      try { history.replaceState(history.state && history.state.dlg ? history.state : { dlg: 1 }, '', '#m=' + encodeURIComponent(row.key)); } catch (_) {}
    }
    function addStepButtons(inputId, steps, presets) {
      const input = document.getElementById(inputId); if (!input) return;
      const holder = input.closest('.level-controls'); if (!holder || holder.nextElementSibling && holder.nextElementSibling.classList.contains('step-row')) return;
      const row = document.createElement('div'); row.className = 'step-row';
      const mk = (label, kind, val) => '<button type="button" data-' + kind + '="' + val + '">' + label + '</button>';
      row.innerHTML = steps.map(s => mk(s[0], 'step', s[1])).join('') + '<span class="step-gap"></span>' + presets.map(p => mk(p[0], 'set', p[1])).join('');
      row.addEventListener('click', function (e) {
        const b = e.target.closest('button'); if (!b) return;
        const min = Number(input.min), max = Number(input.max); const cur = Number(input.value) || min;
        const next = b.dataset.set !== undefined ? Number(b.dataset.set) : cur + Number(b.dataset.step);
        input.value = String(Math.max(min, Math.min(max, next)));
        input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      holder.insertAdjacentElement('afterend', row);
    }
    document.querySelectorAll('.preset-row').forEach(function (row) {
      row.addEventListener('click', function (e) { const b = e.target.closest('button'); if (!b) return; const input = document.getElementById(row.dataset.target); if (input) input.value = b.dataset.set; });
    });
    // 比較：HP・攻撃力が最も高い項目を強調
    document.getElementById('compare-open').addEventListener('click', function () {
      const chosen = rows.filter(r => compareSelection.has(r.key)); if (chosen.length < 2) return;
      const val = (r, f) => { const b = levelBase(r, f); if (b === null) return -1; const sp = hasDupe(r); return b * levelMultiplier(getLevel(r)) * (sp ? duplicateMultiplier(getDupes(r)) : 1); };
      [['レベル・凸適用HP', 'hp'], ['レベル・凸適用攻撃力', 'power']].forEach(function (pair) {
        const vals = chosen.map(r => val(r, pair[1])); const max = Math.max.apply(null, vals); if (max <= 0) return;
        const best = vals.map((v, i) => v === max ? i : -1).filter(i => i >= 0); if (best.length === vals.length) return;
        document.querySelectorAll('#compare-content tr').forEach(function (tr) { const th = tr.querySelector('th'); if (th && th.textContent === pair[0]) best.forEach(i => tr.querySelectorAll('td')[i] && tr.querySelectorAll('td')[i].classList.add('best')); });
        document.querySelectorAll('#compare-content .compare-mobile-card').forEach(function (card, i) { if (best.indexOf(i) < 0) return; card.querySelectorAll('.compare-mobile-row').forEach(function (r) { const dt = r.querySelector('dt'); if (dt && dt.textContent === pair[0]) r.querySelector('dd').classList.add('best'); }); });
      });
    });
    function stepDetail(dir) {
      const list = detailListOverride || filterRows(); if (list.length < 2) return;
      let i = list.findIndex(r => r.key === currentDetailKey);
      i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
      openDetail(list[i]);
      const body = elements.dialog.querySelector('.dialog-body'); if (body) body.scrollTop = 0;
    }
    document.getElementById('detail-prev').addEventListener('click', () => stepDetail(-1));
    document.getElementById('detail-next').addEventListener('click', () => stepDetail(1));
    document.getElementById('detail-fav').addEventListener('click', function () {
      if (!currentDetailKey) return;
      if (favorites.has(currentDetailKey)) favorites.delete(currentDetailKey); else favorites.add(currentDetailKey);
      persistFavorites(); render();
      const row = rows.find(r => r.key === currentDetailKey); if (row) updateDetailNav(row);
    });
    document.getElementById('detail-compare').addEventListener('click', function () {
      const key = currentDetailKey; if (!key) return; const btn = this;
      if (compareSelection.has(key)) compareSelection.delete(key);
      else if (compareSelection.size < 3) compareSelection.add(key);
      else { btn.textContent = '最大3体まで'; setTimeout(() => { const r = rows.find(x => x.key === key); if (r) updateDetailNav(r); }, 1200); return; }
      updateCompareTray(); const r = rows.find(x => x.key === key); if (r) updateDetailNav(r);
    });
    document.getElementById('detail-link').addEventListener('click', function () {
      const btn = this; const url = location.href.split('#')[0] + '#m=' + encodeURIComponent(currentDetailKey || '');
      const done = ok => { btn.textContent = ok ? '✓ コピー済' : '失敗'; setTimeout(() => { btn.textContent = 'リンクコピー'; }, 1300); };
      const fallback = () => { try { const ta = document.createElement('textarea'); ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); done(ok); } catch (_) { done(false); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => done(true), fallback); else fallback();
    });
    elements.dialog.addEventListener('close', function () {
      try {
        const st = history.state;
        if (st && st.dlg && !st.base) { pendingBack = true; history.back(); }
        else if (location.hash.indexOf('#m=') === 0) history.replaceState(null, '', location.pathname + location.search);
      } catch (_) {}
      // 前後移動で見ていたカードが画面外なら、閉じたときにその位置へ戻す
      try {
        const el = currentDetailKey && document.querySelector('.card-open[data-key="' + CSS.escape(currentDetailKey) + '"]');
        if (el) { const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) { const y = window.scrollY + r.top - window.innerHeight / 2 + r.height / 2; try { window.scrollTo({ top: Math.max(0, y), behavior: 'instant' }); } catch (_) { window.scrollTo(0, Math.max(0, y)); } } }
      } catch (_) {}
    });
    (function () {
      const m = location.hash.match(/^#m=(.+)$/); if (!m) return;
      let key = ''; try { key = decodeURIComponent(m[1]); } catch (_) { return; }
      const row = rows.find(r => r.key === key); if (row) { initialDeepLink = true; openDetail(row); }
    })();
    window.addEventListener('popstate', function (e) {
      const box = document.getElementById('lightbox');
      const wasPending = pendingBack; pendingBack = false;
      if (box.open) { box.close(); try { history.pushState({ dlg: 1 }, '', '#m=' + encodeURIComponent(currentDetailKey || '')); } catch (_) {} return; }
      if (elements.dialog.open) {
        if (wasPending) { try { history.pushState({ dlg: 1 }, '', '#m=' + encodeURIComponent(currentDetailKey || '')); } catch (_) {} return; }
        elements.dialog.close(); return;
      }
      if (e.state && e.state.dlg) {
        const m = location.hash.match(/^#m=(.+)$/);
        if (m) { try { const row = rows.find(r => r.key === decodeURIComponent(m[1])); if (row) { suppressPush = true; openDetail(row); } } catch (_) {} }
      }
    });
    document.getElementById('detail-copy').addEventListener('click', function () {
      const btn = this; const isEnNow = !!(window.I18N && window.I18N.lang === 'en');
      // English のときは、画面の翻訳反映を待たずに、コピーする文字も必ず英訳を通す（日本語が混ざらないように）
      const t = id => { const v = (document.getElementById(id) || {}).textContent || ''; return isEnNow && window.I18N.tr ? window.I18N.tr(v) : v; };
      // 言語が English のときは、英語の表記（括弧は半角、攻撃力は ATK）でコピーする
      const isEn = !!(window.I18N && window.I18N.lang === 'en');
      // 凸（限界突破）の数。凸に対応するキャラ（伝説・幻・ボス）だけ、レベルの後ろに付ける
      const row = rows.find(r => r.key === currentDetailKey);
      const dupes = row && hasDupe(row) ? getDupes(row) : null;
      const levelLabel = t('level-current-label') + (dupes === null ? '' : isEn ? ' / ' + dupes + ' LB' : '・' + dupes + '凸');
      const textRaw = isEn
        ? elements.dialogTitle.textContent + ' (' + elements.dialogCategory.textContent + ') ' + levelLabel + ' HP ' + t('level-hp-result') + ' / ATK ' + t('level-power-result') + '__BOSS__'
        : elements.dialogTitle.textContent + '（' + elements.dialogCategory.textContent + '）' + levelLabel + ' HP ' + t('level-hp-result') + ' / 攻撃力 ' + t('level-power-result') + '__BOSS__';
      // ボス戦時のHP・攻撃力も一緒にコピーする
      let bossText = '';
      if (row) {
        const bbC = bossBaseFor(row);
        if (bbC) {
          const lv = getLevel(row), dp = dupes === null ? 0 : dupes;
          const bh = formatCompact(bbC.hp * bossLevelMultiplier(lv, 'hp') * bossDupeMultiplier(dp, 'hp')), ba = formatCompact(bbC.power * bossLevelMultiplier(lv, 'power'));
          const approx = (bbC.estimated || (lv > 1 && lv < 100));
          bossText = isEn ? ' | Boss battle: HP ' + bh + ' / ATK ' + ba + (dp > 0 ? ' / Evasion +' + bossEvasionBonus(dp) + '%' : '') + (approx ? ' (estimate)' : '')
            : ' ／ ボス戦時：HP ' + bh + ' / 攻撃力 ' + ba + (dp > 0 ? ' / 回避率+' + bossEvasionBonus(dp) + '%' : '') + (approx ? '（目安）' : '');
        }
      }
      const text = textRaw.replace('__BOSS__', function(){ return bossText; });
      const done = ok => { btn.textContent = ok ? '✓ コピー済' : '失敗'; setTimeout(() => { btn.textContent = '数値コピー'; }, 1300); };
      const fallback = () => { try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); done(ok); } catch (_) { done(false); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), fallback); else fallback();
    });
    document.addEventListener('keydown', function (event) {
      if (!elements.dialog.open || document.getElementById('lightbox').open || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); stepDetail(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); stepDetail(1); }
    });
    (function () {
      let sx = 0, sy = 0, tracking = false;
      elements.dialog.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; tracking = !e.target.closest('input,select,textarea,.dialog-tools'); }, { passive: true });
      elements.dialog.addEventListener('touchend', e => { if (!tracking) return; const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy; if (Math.abs(dx) > 80 && Math.abs(dy) < 50) stepDetail(dx < 0 ? 1 : -1); tracking = false; }, { passive: true });
    })();
    (function () {
      const KEY = 'monster-bestiary-ui'; let ui = {};
      try { ui = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (_) {}
      const pageSel = document.getElementById('page-size');
      if (ui.sort && Array.from(elements.sort.options).some(o => o.value === ui.sort)) { elements.sort.value = ui.sort; elements.sort.dispatchEvent(new Event('change')); }
      if (ui.pageSize && Array.from(pageSel.options).some(o => o.value === ui.pageSize)) { pageSel.value = ui.pageSize; pageSel.dispatchEvent(new Event('change')); }
      if (ui.view === 'list') document.getElementById('list-view').click();
      const save = () => setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ sort: elements.sort.value, pageSize: pageSel.value, view: document.getElementById('list-view').getAttribute('aria-pressed') === 'true' ? 'list' : 'grid' })); } catch (_) {} }, 0);
      elements.sort.addEventListener('change', save); pageSel.addEventListener('change', save);
      document.getElementById('list-view').addEventListener('click', save); document.getElementById('grid-view').addEventListener('click', save);
    })();

    // ===== 特殊能力キャラ（固有能力を持つキャラの一覧） =====
    // 画像・名前・紹介文を並べ、押すと既存の詳細画面を開く。データは data/characters.json から自動で作る。
    (function () {
      const host = document.getElementById('ability-list');
      if (!host) return;
      // 幻は変異（闇・覚醒）が同じ能力なので、基本の「なし」だけを載せる
      const abilityRows = rows.filter(function (row) {
        if (!shouldShowAbility(row)) return false;
        if (row.category === '幻・闇' || row.category === '幻・覚醒') return false;
        return String((row.raw && row.raw.effect) || row.effect || '').trim() !== '';
      });
      const GROUPS = [
        { match: function (r) { return r.category === '伝説'; }, title: '伝説キャラ' },
        { match: function (r) { return r.category === '幻・通常'; }, title: '幻キャラ' },
        { match: function (r) { return r.category === 'ボス'; }, title: 'ボス' }
      ];
      function introText(row) {
        const raw = row.raw || {};
        const effect = String(raw.effect || row.effect || '').trim().replace(/\n/g, ' ／ ');
        const activated = abilityActivatedPowerText(row, 1, 0).replace(/^（能力発動時/, '、能力発動時の攻撃力は').replace(/）$/, '');
        let kind, acquire;
        if (row.category === '伝説') {
          kind = row.name + 'は伝説キャラ。';
          const method = raw.acquisition_method || '未記録';
          acquire = raw.odds_display
            ? '入手方法は' + method + 'で、出現率は' + raw.odds_display + '。'
            : '入手方法は' + method + 'で、提供期間は' + (raw.availability || '未記録') + '（出現率は未提供）。';
        } else if (row.category === '幻・通常') {
          kind = row.name + 'は幻キャラ（なし・闇・覚醒の3種類）。';
          acquire = '通常図鑑キャラ1000体の合成時にランダムで出現します。出現率：' + row.chance + '。';
        } else {
          kind = row.name + 'はボス。';
          acquire = '入手方法は' + row.chance + '。';
        }
        return kind + '固有能力は「' + effect + '」。' + acquire + 'Lv1・0凸のHPは' + row.hp + '、攻撃力は' + row.power + activated + '。';
      }
      host.innerHTML = GROUPS.map(function (group) {
        const list = abilityRows.filter(group.match); if (!list.length) return '';
        return '<h3 class="ab-group">' + group.title + '（' + list.length + (group.title === '幻キャラ' ? '種' : '体') + '）</h3><div class="ab-grid">' + list.map(function (row) {
          const image = getImageAsset(row.imageKey || row.key);
          return '<button type="button" class="ab-card" data-ab-key="' + escapeHtml(row.key) + '">' +
            '<span class="ab-art">' + (image ? '<img src="' + image + '" alt="' + escapeHtml(row.name) + '" loading="lazy">' : '<span class="image-placeholder">画像未提供</span>') + '</span>' +
            '<span class="ab-body"><span class="ab-head"><strong class="ab-name">' + escapeHtml(row.name) + '</strong><span class="badge ' + categoryClass(row.category) + '">' + escapeHtml(group.title === '幻キャラ' ? '幻' : row.category) + '</span></span>' +
            '<span class="ab-intro">' + escapeHtml(introText(row)) + '</span>' +
            '<span class="ab-detail"><span class="ab-detail-title">能力の詳細</span>' + traitDetailsFor(row).map(function (line) { return '<span class="ab-detail-item">' + escapeHtml(line) + '</span>'; }).join('') + '</span>' +
            '<span class="ab-more">詳細を見る →</span></span></button>';
        }).join('') + '</div>';
      }).join('');
      const summary = document.querySelector('#ability-chars .ab-lead');
      if (summary) summary.insertAdjacentHTML('afterend', '<p class="ab-count">固有能力を持つキャラ：' + abilityRows.length + '件（伝説' + abilityRows.filter(GROUPS[0].match).length + '体・幻' + abilityRows.filter(GROUPS[1].match).length + '種・ボス' + abilityRows.filter(GROUPS[2].match).length + '体）</p>');
      let lastTrigger = null;
      host.addEventListener('click', function (event) {
        const card = event.target.closest('.ab-card[data-ab-key]'); if (!card) return;
        const row = abilityRows.find(function (r) { return r.key === card.dataset.abKey; }); if (!row) return;
        lastTrigger = card; detailListOverride = abilityRows; openDetail(row);
      });
      elements.dialog.addEventListener('close', function () {
        detailListOverride = null;
        if (lastTrigger && document.contains(lastTrigger)) { try { lastTrigger.focus({ preventScroll: true }); } catch (_) {} }
        lastTrigger = null;
      });
    })();
