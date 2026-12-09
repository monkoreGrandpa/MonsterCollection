#!/usr/bin/env python3
"""index.html の中の「検索エンジン向けの静的ブロック」を data/*.json から作り直す。

  - レイドボス欄      : <!-- RAID-BOSS:START --> 〜 <!-- RAID-BOSS:END -->
  - 全キャラ一覧(表)  : <!-- STATIC-DEX:START --> 〜 <!-- STATIC-DEX:END -->

data/characters.json や data/raid.json を編集したら、フォルダの外から次を実行する:
    python3 tools/build_html_blocks.py
"""
import re, json, math, html, os, sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def read(p): return open(os.path.join(ROOT,p),encoding='utf-8').read()
e=lambda x: html.escape(str(x),quote=False)

D=json.loads(read('data/characters.json')); R=json.loads(read('data/raid.json'))
normal,legends,phantoms,bosses=D['normal_monsters'],D['legends'],D['phantoms'],D['bosses']
# 攻撃力が増える能力の倍率は script.js の ABILITY_POWER_MULTIPLIERS と共通
m=re.search(r"ABILITY_POWER_MULTIPLIERS\s*=\s*(\{[^}]*\})",read('script.js'))
ABIL=json.loads(m.group(1).replace("'",'"'))

# ---------- 数値の表示（script.js の formatCompact と同じ: K/M/B・小数第1位切り捨て） ----------
def trim(v):
    t=('%.3f'%v).rstrip('0').rstrip('.'); ip,_,fp=t.partition('.'); return '{:,}'.format(int(ip))+('.'+fp if fp else '')
def cut(v): return math.floor(v*10+1e-6)/10
def fc(v):
    if v in ('',None): return '未記録'
    n=float(v)
    if abs(n)>=1e9: return trim(cut(n/1e9))+'B'
    if abs(n)>=1e6: return trim(cut(n/1e6))+'M'
    if abs(n)>=1e3: return trim(cut(n/1e3))+'K'
    return trim(cut(n))
def eff(x):
    x=(x or '').replace('\n',' ／ ').strip(); return e(x) if x else '—'
def power_cell(name,disp,num):
    if name in ABIL and num not in ('',None): return e(disp)+'（能力発動時'+fc(float(num)*ABIL[name])+'）'
    return e(disp)
def table(cap,heads,rows,numcols=(),effcol=None):
    h='<div class="static-dex-scroll"><table><caption>'+e(cap)+'</caption><thead><tr>'+''.join('<th scope="col">'+e(x)+'</th>' for x in heads)+'</tr></thead><tbody>'
    for r in rows:
        h+='<tr>'+''.join(('<td class="num">' if i in numcols else ('<td class="eff">' if i==effcol else '<td>'))+c+'</td>' for i,c in enumerate(r))+'</tr>'
    return h+'</tbody></table></div>'

# ---------- 全キャラ一覧 ----------
brows=[[e(b['name']),e(b['acquisition_method']),e(b['hp_display']),power_cell(b['name'],b['power_display'],b['power']),eff(b['effect'])] for b in bosses]
t_boss=table('ボスのHP・攻撃力・能力',['名前','入手方法','HP','攻撃力','固有能力'],brows,(2,3),4)
lrows=[[e(l['name']),e(l.get('odds_display') or '確率未提供'),e(l.get('availability')) if l.get('availability') else '—',e(l['hp_display']),power_cell(l['name'],l['power_display'],l['power']),eff(l['effect'])] for l in legends]
t_leg=table('伝説キャラのHP・攻撃力・出現率・能力',['名前','ロール出現率','提供期間','HP','攻撃力','固有能力'],lrows,(3,4),5)
prows=[]
for p in phantoms:
    sr=p.get('selection_rate_percent'); rate=('' if sr in ('',None) else trim(float(sr))+'%')
    prows.append([e(p['name']),e(p['variant']),'×'+trim(float(p['multiplier'])),e(rate) if rate else '種別率未提供',e(p['hp_display']),e(p['power_display']),eff(p.get('effect'))])
t_ph=table('幻キャラ15レコードのHP・攻撃力・出現率・能力',['名前','変異','倍率','出現率（幻の中での選ばれやすさ）','HP','攻撃力','固有能力'],prows,(4,5),6)
nrows=[['No.%03d'%n['no'],e(n['name']),e(n['rarity']),e(n.get('odds_display') or '未記録'),fc(n['base_hp']),fc(n['base_power'])] for n in normal]
t_nor=table('通常図鑑80体のHP・攻撃力・排出確率（ノーマル基準値）',['図鑑番号','名前','レアリティ','排出確率','HP（基準値）','攻撃力（基準値）'],nrows,(4,5))
names_leg='・'.join(l['name'] for l in legends)
dex=f'''<!-- STATIC-DEX:START -->
    <section class="static-dex" id="static-dex" aria-labelledby="static-dex-heading">
      <h2 id="static-dex-heading">全キャラのHP・攻撃力・排出確率・能力一覧（テキスト版）</h2>
      <p>モンコレ（MONSTER COLLECTION）に登場する通常図鑑{len(normal)}体・伝説{len(legends)}体・幻{len(phantoms)}レコード・ボス{len(bosses)}体の、HP・攻撃力・排出確率・固有能力をテキストでまとめた一覧です。伝説は{e(names_leg)}、ボスは{e(bosses[0]['name'])}を掲載しています。上の図鑑データ（カード表示）と同じ内容で、キャラ名での検索や文章としての確認にご利用ください。</p>
      <details class="static-dex-fold">
        <summary>📚 テキスト一覧を開く（ボス・伝説・幻・通常図鑑の全キャラ）</summary>
        <p class="static-dex-note">数値はすべてLv1・0凸の値です。レベルは1上がるごとに基準値の5%アップ、凸は1凸ごとに5%アップ（伝説・幻・ボスのみ）。通常キャラは変異でHP・攻撃力が シャイニー×2／漆黒×4／レインボー×8、幻は 闇×1.2／覚醒×1.44 になります。数値が多少ずれている場合があります。</p>
        <h3>ボス</h3>
        {t_boss}
        <h3>伝説キャラ（{len(legends)}体）</h3>
        {t_leg}
        <h3>幻キャラ（5種×なし・闇・覚醒の{len(phantoms)}レコード）</h3>
        {t_ph}
        <h3>通常図鑑キャラ（{len(normal)}体）</h3>
        {t_nor}
      </details>
    </section>
    <!-- STATIC-DEX:END -->'''

# ---------- レイドボス欄 ----------
CK={'ブルー':'blue','グリーン':'green','レッド':'red','ゴールド':'gold','レインボー':'rainbow'}
for L in R['levels']: assert abs(sum(float(p) for _,p in L['rates'])-100)<1e-6,('割合の合計が100%ではありません',L['name'])
cards=''
for L in R['levels']:
    hp=L.get('hp',{})
    def tm(hpstr,dps,players):
        sec=round(int(hpstr.replace(',',''))/(int(str(dps).replace(',',''))*players))
        return f'約{sec}秒' if sec<60 else (f'約{sec//60}分' if sec%60==0 else f'約{sec//60}分{sec%60}秒')
    hprows=''.join(f'<li><span>{n}人</span>'+(f'<strong>{hp[str(n)]}</strong><small class="rb-time">{tm(hp[str(n)],L["dps"],int(n))}</small>' if str(n) in hp else '<em class="rb-na">未提供</em>')+'</li>' for n in R['players'])
    from decimal import Decimal
    NYAN={'ゴールド':Decimal('1.2'),'レインボー':Decimal('1.5')}   # ニャンタクロース発動時の倍率
    # ゴールド・レインボーは倍率どおり。グリーン・レッドは変わらず、ブルーが残りを吸収して合計100%（最高の実画面で確認）
    base={c:Decimal(p) for c,p in L['rates']}
    nv={c:(base[c]*NYAN[c] if c in NYAN else base[c]) for c in base}
    nv['ブルー']=Decimal(100)-sum(v for c,v in nv.items() if c!='ブルー')
    CONFIRMED=(L['n']==4)   # 最高はゲーム画面の実測値
    def nyan(c,p): return format(nv[c].normalize(),'f')
    rows=''.join(f'<li class="rb-row rb-{CK[c]}"><span class="rb-name">{e(c)}</span><span class="rb-pct">{p}%<em class="rb-arrow" aria-hidden="true"> → </em><b class="rb-nyan{" rb-up" if c in NYAN else (" rb-down" if nv[c]!=base[c] else "")}">{nyan(c,p)}%</b>{"" if (c in NYAN or CONFIRMED) else '<small class="rb-est">推定</small>'}</span><i class="rb-bar" style="--w:{p}%"></i></li>' for c,p in L['rates'])
    cards+=f'''
        <article class="rb-card {L['cls']}">
          <div class="rb-head"><span class="rb-badge">{L['n']}</span><h3>{e(L['name'])}</h3></div>
          <dl class="rb-meta"><div><dt>推奨DPS（1人あたり）</dt><dd>{L['dps']}</dd></div><div><dt>勝利</dt><dd>{e(L['win'])}</dd></div></dl>
          <p class="rb-sub">ボスHP（人数別）と倒すまでの目安</p>
          <ul class="rb-hp">{hprows}</ul>
          <p class="rb-sub">色別の割合（通常 → 🎅ニャンタクロース発動時）</p>
          <ul class="rb-rates">{rows}</ul>
        </article>'''
# サイコロ（3つ）の出目の合計と攻撃倍率
dice_html=''
if R.get('dice'):
    dr=R['dice']['rows']
    drows=''.join(f'<tr><th scope="row">{e(k)}</th><td class="rb-mult rb-{c}">×{m}</td></tr>' for k,m,c in dr)
    dice_html=f'''
      <div class="rb-dice" id="raid-dice">
        <h3>🎲 サイコロで攻撃倍率が変わる（{e(R['dice']['title'])}）</h3>
        <p>ボス戦では、サイコロを3つ振って、出た目によって攻撃倍率が変わります。出目の合計が4〜6なら×1.0、7〜9なら×1.4、10〜12なら×1.8、13〜15なら×2.2、16〜17なら×2.6。3つとも同じ目（ゾロ目）が出ると、最も高い×3.0になります。</p>
        <table><caption>{e(R['dice']['title'])}</caption><thead><tr><th scope="col">出目の合計</th><th scope="col">攻撃倍率</th></tr></thead><tbody>{drows}</tbody></table>
      </div>'''
lv=R['levels']; names='・'.join(L['name'] for L in lv)
dps='、'.join(f"{L['name']}{L['dps']}" for L in lv)
hpknown='、'.join(f"{L['name']}は"+'・'.join(f"{n}人{L['hp'][str(n)]}" for n in sorted(int(k) for k in L['hp'])) for L in lv if L.get('hp'))
hptext=f"ボスHPは人数別に載せています。{hpknown}で、ほかの人数・難易度は未提供です。" if hpknown else "ボスHPは人数別の欄を用意していますが、現在はすべて未提供です。"
_C=json.load(open(os.path.join(ROOT,'data','characters.json'),encoding='utf-8'))['normal_monsters']
def _fl(x):
    from decimal import Decimal,ROUND_FLOOR
    q=Decimal(repr(x)).quantize(Decimal('0.1'),rounding=ROUND_FLOOR)
    t=format(q,',f'); return t[:-2] if t.endswith('.0') else t
def _bn(n):
    t=(n-1)/79; return 10000+4000*t+10000*t**6, 250+500*t+1250*t**6
bn_rows=''.join('<tr><td>%d</td><td>%s</td><td>%s</td><td>%s</td></tr>'%(c['no'],e(c['name']),_fl(_bn(c['no'])[0]),_fl(_bn(c['no'])[1])) for c in _C)
raid=f'''<!-- RAID-BOSS:START -->
    <section class="raid-boss" id="raid-boss" data-tab="boss" aria-labelledby="raid-boss-heading">
      <h2 id="raid-boss-heading">レイドボス（{e(R['opponent'])}）の難易度・推奨DPS・ボスHP・色別の割合</h2>
      <p>モンコレ（MONSTER COLLECTION）のレイドボスの相手は{e(R['opponent'])}です。初級・中級・上級・最高の{len(lv)}つの難易度から選べ、1人あたりの推奨DPSは{dps}。どの難易度も勝利するとチケットを1枚もらえます。{hptext}難易度ごとのブルー・グリーン・レッド・ゴールド・レインボーの割合は下のとおりです。</p>
      <p class="rb-nyannote">🎅 ニャンタクロースをボス戦に編成して勝利すると、ゴールドが×1.2、レインボーが×1.5になります。下の色別の割合は「通常 → ニャンタクロース発動時」です。<strong>最高の発動時の値はゲーム画面で確認した実際の値</strong>です（グリーンとレッドは変わらず、ブルーが減って合計100%）。<strong>初級・中級・上級の発動時の値は推定</strong>で、最高と同じ形（ブルーだけが変わる）で計算しました。</p>
      <p class="rb-timenote">⏱ 倒すまでの目安は「ボスHP ÷（推奨DPS × 人数）」の計算値です。推奨DPSは1人分なので、人数をかけています。実際の戦闘時間とは異なります。</p>
      <div class="rb-grid">{cards}
      </div>{dice_html}
      <p class="rb-note">※ ゲームの「ボス戦の難易度を選択」画面の表示をそのまま転記しています。色別の割合は画面に見出しがなく、何の割合か（ドロップ対象など）は未確認です。数値が多少ずれている場合があります。</p>
    </section>
    <section class="bn-section" data-tab="boss" aria-labelledby="bn-heading">
      <h2 id="bn-heading">ボス戦時の通常キャラのステータス（No.1〜80）</h2>
      <p class="bn-formula">攻撃力 ＝ 250 ＋ 500 × ((n − 1) ÷ 79) ＋ 1250 × ((n − 1) ÷ 79)<sup>6</sup><br>HP ＝ 10000 ＋ 4000 × ((n − 1) ÷ 79) ＋ 10000 × ((n − 1) ÷ 79)<sup>6</sup>（nは図鑑のNo.）</p>
      <p class="bn-note">下の表はLv1・ノーマルの値です。キャラカードの「⚔ ボス戦時」には、選んだレベルの倍率とシャイニー×2・漆黒×4・レインボー×8を掛けた値が出ます。</p>
      <details class="bn-details"><summary>No.1〜80の一覧を開く</summary>
      <div class="bn-wrap"><table class="bn-table"><thead><tr><th>No.</th><th>名前</th><th>HP</th><th>攻撃力</th></tr></thead><tbody>{bn_rows}</tbody></table></div>
      </details>
    </section>
    <!-- RAID-BOSS:END -->'''

# ---------- index.html へ反映 ----------
path=os.path.join(ROOT,'index.html'); s=open(path,encoding='utf-8').read()
for tag,block in [('RAID-BOSS',raid),('STATIC-DEX',dex)]:
    pat=re.compile(r'<!-- '+tag+r':START -->.*?<!-- '+tag+r':END -->',re.S)
    assert len(pat.findall(s))==1,f'index.html に {tag} のマーカーがありません'
    s=pat.sub(lambda _:block,s)
if '--check' in sys.argv:
    print('一致' if s==open(path,encoding='utf-8').read() else '差分あり'); sys.exit(0)
open(path,'w',encoding='utf-8').write(s)
print('index.html の静的ブロックを更新しました（レイドボス・全キャラ一覧）')
