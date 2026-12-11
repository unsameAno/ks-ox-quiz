// 問題管理ページ（司会者 PIN 必須）
import { rpc, esc, toast, PIN_KEY, tierList } from './common.js?v=20261211a';

const app = document.getElementById('app');
let pin = sessionStorage.getItem(PIN_KEY);
let H = null;
let tab = 'main';
const KIND_LABEL = { main: '本戦', revival: '敗者復活戦', practice: '練習（アイスブレイク）' };
let selected = new Set();
let editing = null;      // 編集中の問題 id
let formAnswer = 'O';
let formImg = { q: undefined, a: undefined };   // undefined=変更なし / null=削除 / 'data:...'=新しい画像
const imgData = new Map();                       // 画像id -> データURL（プレビュー用）

export const SAMPLE = `# KS 忘年会 OXクイズ 問題ファイル
# 1行＝1問：  問題(日本語) | 문제(한국어) | O か X | 解説(日本語) | 해설(한국어) | 制限時間(秒)
# 한국어・解説・해설・制限時間は省略できます（省略時は10秒）
# 画像はメモ帳では入れられません。読み込んだ後、問題管理ページの「編集」から追加してください。
# 「#」で始まる行はコメント。「#敗者復活」の行より下は敗者復活戦用、「#練習」の行より下は練習問題（脱落なし）になります。「#本戦」で本戦に戻ります。

#練習
クリスマスは12月25日である。 | 크리스마스는 12월 25일이다. | O | 練習なので間違えても大丈夫！ | 연습이라 틀려도 괜찮아요!

#本戦

富士山は日本で一番高い山である。 | 후지산은 일본에서 가장 높은 산이다. | O | 標高3,776mで日本一です。 | 해발 3,776m로 일본에서 가장 높아요.
KS情報システムの創業は、20世紀である。 | KS정보시스템의 창업은 20세기이다. | O | [解説を書いてください] | [해설을 써 주세요] | 15
パンダの尻尾は黒い。 | 판다의 꼬리는 검은색이다. | X | 実は白いです。 | 사실은 흰색이에요.

#敗者復活
1年は365日である（うるう年を除く）。 | 1년은 365일이다(윤년 제외). | O
`;

// ---------------------------------------------------------------------
(async function init() {
  if (pin && (await load())) return render();
  renderLogin();
})();

async function load() {
  try {
    const h = await rpc('host_get', { p_pin: pin });
    if (!h.ok) { sessionStorage.removeItem(PIN_KEY); pin = null; return false; }
    H = h;
    const ids = new Set(H.questions.map((q) => q.id));
    selected = new Set([...selected].filter((id) => ids.has(id)));
    return true;
  } catch (e) {
    console.error(e);
    toast('接続できませんでした');
    return false;
  }
}

function renderLogin() {
  app.innerHTML = `
    <form id="lf" class="center-card" style="max-width:420px;margin:12vh auto 0;width:100%">
      <img src="assets/logo.png" alt="KS情報システム株式会社" style="height:52px">
      <h1 style="margin:0;font-size:24px">問題管理</h1>
      <div style="font-size:14px;color:var(--sub)">司会者PIN（4桁）を入力してください</div>
      <div class="field"><input id="pinIn" type="password" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="司会者PIN" style="text-align:center;letter-spacing:.5em"></div>
      <div id="err" style="min-height:20px;color:var(--red-ink);font-weight:700;font-size:14px"></div>
      <button class="btn btn-navy" style="width:100%">入る</button>
      <a href="index.html" style="font-size:13px">参加画面に戻る</a>
    </form>`;
  document.getElementById('pinIn').focus();
  document.getElementById('lf').addEventListener('submit', async (e) => {
    e.preventDefault();
    pin = document.getElementById('pinIn').value.trim();
    if (await load()) { sessionStorage.setItem(PIN_KEY, pin); render(); }
    else { document.getElementById('err').textContent = 'PINが違います'; pin = null; }
  });
}

// ---------------------------------------------------------------------
function render() {
  const qs = H.questions;
  const nMain = qs.filter((q) => q.kind === 'main').length; // eslint-disable-line
  const nRev = qs.filter((q) => q.kind === 'revival').length;
  const nPr = qs.filter((q) => q.kind === 'practice').length;
  app.innerHTML = `
    <div class="hdr">
      <img src="assets/logo.png" alt="KS情報システム株式会社" style="height:48px">
      <h1 style="margin:0;font-size:24px">問題管理</h1>
      <div class="tabs" role="tablist" aria-label="表示切替">
        <button role="tab" class="pr" data-tab="practice" aria-selected="${tab === 'practice'}">練習 <span style="opacity:.8">${nPr}</span></button>
        <button role="tab" data-tab="main" aria-selected="${tab === 'main'}">本戦 <span style="opacity:.8">${nMain}</span></button>
        <button role="tab" class="rev" data-tab="revival" aria-selected="${tab === 'revival'}">敗者復活戦 <span style="opacity:.8">${nRev}</span></button>
        <button role="tab" data-tab="settings" aria-selected="${tab === 'settings'}">設定</button>
      </div>
      <span class="pill" style="background:var(--red-bg);color:#9E2A31;font-size:13px">司会者専用・スクリーンに映さないでね</span>
      <a href="index.html" class="btn btn-light" style="margin-left:auto;padding:12px 20px;font-size:15px">リモコンに戻る</a>
    </div>
    ${tab === 'settings' ? settingsView() : listView()}`;
  app.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab; selected.clear(); editing = null; render();
  }));
  if (tab === 'settings') bindSettings(); else bindList();
}

function listView() {
  const qs = H.questions.filter((q) => q.kind === tab);
  const ed = editing && H.questions.find((q) => q.id === editing);
  const rows = qs.map((q, i) => `
    <tr class="${selected.has(q.id) ? 'sel' : ''}" data-row="${q.id}">
      <td style="width:6%"><input type="checkbox" data-sel="${q.id}" ${selected.has(q.id) ? 'checked' : ''} aria-label="問題${i + 1}を選択"></td>
      <td style="width:6%;font-weight:800;white-space:nowrap"><span class="grip" data-grip="${q.id}" title="ドラッグで並べ替え" aria-label="問題${i + 1}をドラッグで並べ替え" role="button" tabindex="0">⋮⋮</span>${i + 1}</td>
      <td style="width:52%"><div style="font-weight:700;white-space:pre-wrap">${esc(q.text_ja)}</div>${q.text_ko ? `<div style="font-size:13px;color:var(--sub);white-space:pre-wrap">${esc(q.text_ko)}</div>` : ''}</td>
      <td style="width:8%;text-align:center"><span class="chipox" style="background:${q.answer === 'O' ? 'var(--red-bg)' : 'var(--x-bg)'};color:${q.answer === 'O' ? 'var(--red-ink)' : 'var(--blue-ink)'}">${q.answer}</span></td>
      <td style="width:8%;text-align:center;font-weight:700;font-size:13px;color:${q.explanation || q.explanation_ko ? '#1F7A4D' : 'var(--sub)'}">${q.explanation || q.explanation_ko ? 'あり' : 'なし'}${q.q_image || q.a_image ? `<div style="color:#B7791F">画像${[q.q_image ? '問' : '', q.a_image ? '解' : ''].filter(Boolean).join('・')}</div>` : ''}</td>
      <td style="width:8%;text-align:center;font-weight:700">${q.time_limit}秒</td>
      <td style="width:12%;text-align:right;white-space:nowrap">${q.used ? '<span style="font-size:12px;color:var(--sub);font-weight:700;margin-right:6px">出題済</span>' : ''}<button class="mini" data-edit="${q.id}">編集</button></td>
    </tr>`).join('');
  return `
    <div class="layout">
      <div class="main">
        <div class="bar">
          <button class="btn btn-navy" id="impBtn">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/></svg>
            メモ帳(.txt)で一括読み込み
          </button>
          <input type="file" id="impFile" accept=".txt,text/plain" class="hidden">
          <button class="btn btn-light" id="expBtn" title="練習・本戦・敗者復活戦の全問題をメモ帳(.txt)で保存します（画像は含みません）">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>
            メモ帳(.txt)に書き出し
          </button>
          <button class="btn btn-light" id="newBtn">＋ 問題を追加</button>
          <button class="btn btn-soft" id="sampleBtn" style="font-size:13px">書き方サンプル(.txt)</button>
          <button class="btn btn-danger" id="delBtn" style="margin-left:auto" ${selected.size ? '' : 'disabled'}>選択した${selected.size}問を削除</button>
        </div>
        <div class="tbl">
          <table class="t">
            <thead><tr>
              <th scope="col" style="width:6%"><input type="checkbox" id="allSel" aria-label="すべて選択" ${qs.length && selected.size === qs.length ? 'checked' : ''}></th>
              <th scope="col" style="width:6%">No.</th>
              <th scope="col" style="width:52%">問題文（日本語 / 한국어）</th>
              <th scope="col" style="width:8%;text-align:center">正解</th>
              <th scope="col" style="width:8%;text-align:center">解説・画像</th>
              <th scope="col" style="width:8%;text-align:center">時間</th>
              <th scope="col" style="width:12%"><br></th>
            </tr></thead>
            <tbody>${rows || `<tr><td colspan="7" style="text-align:center;color:var(--sub);padding:40px 0">${KIND_LABEL[tab]}の問題がまだありません。「＋ 問題を追加」かメモ帳で追加してください。</td></tr>`}</tbody>
          </table>
        </div>
        ${tab === 'revival' ? '<div style="font-size:13px;color:var(--sub)">敗者復活戦の問題が足りなくなったら、本戦の未出題の問題を後ろから自動で使います。</div>' : ''}
        ${tab === 'practice' ? '<div style="font-size:13px;color:var(--sub)">練習問題はゲーム開始前のアイスブレイク用です。間違えても時間切れでも、だれも脱落しません。司会者リモコンの「練習問題をはじめる」で出題します。</div>' : ''}
      </div>
      <form class="side" id="qf">
        <div style="font-size:18px;font-weight:800">${ed ? '問題を編集' : `1問ずつ追加（${KIND_LABEL[tab]}）`}</div>
        <label class="lbl">問題文（日本語）<textarea id="fJa" rows="2" required placeholder="例：富士山は日本一高い山である。">${ed ? esc(ed.text_ja) : ''}</textarea></label>
        <label class="lbl">問題文（한국어・任意）<textarea id="fKo" rows="2" placeholder="예: 후지산은 일본에서 가장 높은 산이다.">${ed ? esc(ed.text_ko) : ''}</textarea></label>
        <div class="lbl">正解<div class="oxsel" role="radiogroup" aria-label="正解">
          <button type="button" class="o ${formAnswer === 'O' ? 'on' : ''}" data-ans="O" role="radio" aria-checked="${formAnswer === 'O'}">O</button>
          <button type="button" class="x ${formAnswer === 'X' ? 'on' : ''}" data-ans="X" role="radio" aria-checked="${formAnswer === 'X'}">X</button>
        </div></div>
        <label class="lbl">解説（日本語・任意）<textarea id="fEx" rows="2">${ed ? esc(ed.explanation) : ''}</textarea></label>
        <label class="lbl">해설（한국어・任意）<textarea id="fExKo" rows="2">${ed ? esc(ed.explanation_ko || '') : ''}</textarea></label>
        <div style="font-size:12px;color:var(--sub);line-height:1.5">画像は横長（4:3〜16:9）、横1600px以上がおすすめ。自動でフルHDに調整されます。</div>
        ${imgField('q', '問題の画像（出題中に表示）', ed)}
        ${imgField('a', '解説の画像（正解発表で表示）', ed)}
        <label class="lbl">制限時間（秒）<input id="fT" type="number" min="3" max="180" value="${ed ? ed.time_limit : 10}"></label>
        <button class="btn btn-navy" type="submit">${ed ? '更新する' : '追加する'}</button>
        ${ed ? '<button class="btn btn-soft" type="button" id="cancelEd">編集をやめる</button>' : ''}
      </form>
    </div>`;
}

function imgField(slot, label, ed) {
  const curId = ed ? (slot === 'q' ? ed.q_image : ed.a_image) : null;
  const v = formImg[slot];
  const src = v === undefined ? (curId ? imgData.get(curId) || '' : '') : (v || '');
  const has = v === undefined ? !!curId : !!v;
  return `<div class="lbl">${label}
    <div style="display:flex;align-items:center;gap:10px">
      <div style="width:96px;height:64px;border-radius:12px;background:var(--bg);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">
        ${has ? `<img data-prev="${slot}" ${src ? `src="${src}"` : `data-load="${curId}"`} alt="" style="max-width:100%;max-height:100%;object-fit:contain">` : '<span style="font-size:12px">なし</span>'}
      </div>
      <label class="mini" style="cursor:pointer">${has ? '変更' : '選ぶ'}<input type="file" accept="image/*" data-file="${slot}" class="hidden"></label>
      ${has ? `<button type="button" class="mini" data-rmimg="${slot}">削除</button>` : ''}
    </div></div>`;
}

// 画像を JPEG のデータURLにする（長辺 最大1920px＝フルHD。小さい画像はそのまま）
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const max = 1920;
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let q = 0.9; let out = c.toDataURL('image/jpeg', q);
      while (out.length > 1400000 && q > 0.5) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
      resolve(out);
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('画像を読み込めませんでした')); };
    im.src = url;
  });
}

// 現在のフォーム入力を保ったまま再描画
function keepForm(fn) {
  const ids = ['fJa', 'fKo', 'fEx', 'fExKo', 'fT'];
  const vals = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)?.value]));
  fn();
  render();
  ids.forEach((id) => { const el = document.getElementById(id); if (el && vals[id] != null) el.value = vals[id]; });
}

// 入力中のフォームを消さずに保存処理をする
async function keepFormAsync(fn) {
  const ids = ['fJa', 'fKo', 'fEx', 'fExKo', 'fT'];
  const vals = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)?.value]));
  const r = await fn();
  ids.forEach((id) => { const el = document.getElementById(id); if (el && vals[id] != null) el.value = vals[id]; });
  return r;
}

function bindList() {
  app.querySelectorAll('[data-file]').forEach((inp) => inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    try {
      const d = await shrinkImage(f);
      keepForm(() => { formImg[inp.dataset.file] = d; });
    } catch (err) { toast(err.message); }
  }));
  app.querySelectorAll('[data-rmimg]').forEach((b) => b.addEventListener('click', () => keepForm(() => { formImg[b.dataset.rmimg] = null; })));
  app.querySelectorAll('img[data-load]').forEach(async (im) => {
    const id = im.dataset.load;
    try {
      const d = await rpc('host_get_image', { p_pin: pin, p_id: id });
      if (d) { imgData.set(id, d); im.src = d; }
    } catch { /* プレビューなし */ }
  });
  const qs = H.questions.filter((q) => q.kind === tab);
  app.querySelectorAll('[data-sel]').forEach((c) => c.addEventListener('change', () => {
    if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel);
    render();
  }));
  const all = document.getElementById('allSel');
  if (all) all.addEventListener('change', () => { selected = all.checked ? new Set(qs.map((q) => q.id)) : new Set(); render(); });
  app.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { editing = b.dataset.edit; formImg = { q: undefined, a: undefined }; formAnswer = (H.questions.find((q) => q.id === editing) || {}).answer || 'O'; render(); document.getElementById('fJa').focus(); }));
  app.querySelectorAll('[data-ans]').forEach((b) => b.addEventListener('click', () => {
    formAnswer = b.dataset.ans;
    app.querySelectorAll('[data-ans]').forEach((x) => { const on = x.dataset.ans === formAnswer; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
  }));
  document.getElementById('newBtn').addEventListener('click', () => { editing = null; formAnswer = 'O'; formImg = { q: undefined, a: undefined }; render(); document.getElementById('fJa').focus(); });
  const ce = document.getElementById('cancelEd');
  if (ce) ce.addEventListener('click', () => { editing = null; formImg = { q: undefined, a: undefined }; render(); });
  document.getElementById('sampleBtn').addEventListener('click', () => download('OXクイズ_問題サンプル.txt', SAMPLE));
  document.getElementById('delBtn').addEventListener('click', async () => {
    if (!selected.size || !confirm(`選択した${selected.size}問を削除しますか？`)) return;
    await act('q_delete', { ids: [...selected] }, `${selected.size}問を削除しました`);
    selected.clear();
  });
  document.getElementById('qf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const arg = {
      kind: tab, text_ja: document.getElementById('fJa').value.trim(), text_ko: document.getElementById('fKo').value.trim(),
      answer: formAnswer, explanation: document.getElementById('fEx').value.trim(),
      explanation_ko: document.getElementById('fExKo').value.trim(), time: Number(document.getElementById('fT').value) || 10,
    };
    if (!arg.text_ja) return toast('問題文を入力してください');
    const btn = e.submitter || document.querySelector('#qf [type=submit]');
    if (btn) btn.disabled = true;
    try {
      let id = editing;
      if (editing) {
        arg.id = editing;
        const r = await rpc('host_action', { p_pin: pin, p_action: 'q_update', p_arg: arg });
        if (!r.ok) throw new Error(r.error);
      } else {
        const r = await rpc('host_action', { p_pin: pin, p_action: 'q_add', p_arg: arg });
        if (!r.ok) throw new Error(r.error);
        id = r.id;
      }
      for (const slot of ['q', 'a']) {
        if (formImg[slot] === undefined) continue;
        const r = await rpc('host_action', { p_pin: pin, p_action: 'q_set_image', p_arg: { id, slot, data: formImg[slot] } });
        if (!r.ok) throw new Error(r.error === 'image_too_large' ? '画像が大きすぎます' : r.error);
      }
      toast(editing ? '更新しました' : '追加しました');
      editing = null;
      formImg = { q: undefined, a: undefined };
      await load();
    } catch (err) {
      toast(`保存できませんでした：${err.message || err}`, 5000);
      await load();
    }
    render();
  });
  document.getElementById('impBtn').addEventListener('click', () => document.getElementById('impFile').click());
  document.getElementById('impFile').addEventListener('change', onImport);
  document.getElementById('expBtn').addEventListener('click', onExport);
  bindDrag();
}

// ---------- ドラッグで並べ替え（マウス・タッチ両対応。⋮⋮ をつかんで動かす） ----------
function bindDrag() {
  const tbody = app.querySelector('table.t tbody');
  if (!tbody) return;
  const ids = () => [...tbody.querySelectorAll('tr[data-row]')].map((r) => r.dataset.row);
  tbody.querySelectorAll('[data-grip]').forEach((g) => {
    g.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const row = g.closest('tr');
      const before = ids().join(',');
      row.classList.add('dragging');
      // 行を動かすとポインターキャプチャが外れるので window で受ける
      const move = (ev) => {
        const rows = [...tbody.querySelectorAll('tr[data-row]')].filter((r) => r !== row);
        let target = null;
        for (const r of rows) {
          const b = r.getBoundingClientRect();
          if (ev.clientY < b.top + b.height / 2) { target = r; break; }
        }
        if (target) { if (row.nextElementSibling !== target) tbody.insertBefore(row, target); }
        else if (tbody.lastElementChild !== row) tbody.appendChild(row);
        // 端に来たら自動スクロール
        if (ev.clientY < 60) window.scrollBy(0, -12);
        else if (ev.clientY > window.innerHeight - 60) window.scrollBy(0, 12);
      };
      const up = async () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        row.classList.remove('dragging');
        const after = ids();
        if (after.join(',') !== before) await keepFormAsync(() => act('q_reorder', { ids: after }, '並び順を保存しました'));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    // キーボード：↑↓で1つずつ移動
    g.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const list = ids(); const i = list.indexOf(g.dataset.grip); const j = e.key === 'ArrowUp' ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      keepFormAsync(() => act('q_reorder', { ids: list })).then(() => { const n = app.querySelector(`[data-grip="${g.dataset.grip}"]`); if (n) n.focus(); });
    });
  });
}

async function act(action, arg, okMsg) {
  try {
    const r = await rpc('host_action', { p_pin: pin, p_action: action, p_arg: arg });
    if (!r.ok) { toast(`エラー：${r.error}`); return false; }
    if (okMsg) toast(okMsg);
    await load();
    render();
    return true;
  } catch (e) {
    console.error(e);
    toast(`保存できませんでした：${e.message || '通信エラー'}`, 5000);
    return false;
  }
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- メモ帳読み込み ----------
function decode(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { /* Shift_JIS のメモ帳ファイル */ }
  try { return new TextDecoder('shift_jis').decode(buf); } catch { return new TextDecoder().decode(buf); }
}
export function parseTxt(text) {
  const rows = []; const errors = [];
  let kind = 'main';
  text.replace(/^﻿/, '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    if (line.startsWith('#') || line.startsWith('＃')) {
      const tag = line.replace(/^[#＃]\s*/, '').replace(/\s+/g, '');
      if (/^(敗者復活戦?|復活戦?|패자부활전?|부활전?)$/.test(tag)) kind = 'revival';
      else if (/^(練習(問題)?|연습(문제)?)$/.test(tag)) kind = 'practice';
      else if (/^(本戦|本選|본선|본전)$/.test(tag)) kind = 'main';
      return;
    }
    if (line.startsWith('//')) return;
    const f = line.split(/[|｜]/).map((s) => s.trim());
    const norm = (s) => ({ O: 'O', 'Ｏ': 'O', '○': 'O', '〇': 'O', o: 'O', X: 'X', 'Ｘ': 'X', '×': 'X', '✕': 'X', x: 'X' }[s] || null);
    let ai = -1;
    for (let j = 1; j < Math.min(f.length, 3); j++) if (norm(f[j])) { ai = j; break; }
    if (!f[0] || ai < 0) { errors.push(i + 1); return; }
    const rest = f.slice(ai + 1);
    let t = 10;
    if (rest.length && /^[0-9０-９]+\s*(秒|초|s)?$/.test(rest[rest.length - 1])) {
      const n = Number(rest.pop().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[^0-9]/g, ''));
      if (n >= 3 && n <= 180) t = n;
    }
    rows.push({
      kind, text_ja: f[0], text_ko: ai === 2 ? f[1] : '', answer: norm(f[ai]),
      explanation: rest[0] || '', explanation_ko: rest[1] || '', time: t,
    });
  });
  return { rows, errors };
}

// ---------- メモ帳書き出し（読み込みと同じ形式。そのまま読み込み直せる） ----------
export function toTxt(questions) {
  // 1つの欄の中に改行や「|」があると読み込みで崩れるので置き換える
  const cell = (s) => String(s || '').replace(/\r?\n/g, ' ').replace(/[|｜]/g, '／').trim();
  const line = (q) => {
    const f = [cell(q.text_ja)];
    if (cell(q.text_ko)) f.push(cell(q.text_ko));
    f.push(q.answer);
    const ex = [cell(q.explanation), cell(q.explanation_ko)];
    while (ex.length && !ex[ex.length - 1]) ex.pop();
    f.push(...ex, String(q.time_limit || 10));
    return f.join(' | ');
  };
  const out = [
    '# KS 忘年会 OXクイズ 問題ファイル（問題管理から書き出し）',
    '# 1行＝1問：  問題(日本語) | 문제(한국어) | O か X | 解説(日本語) | 해설(한국어) | 制限時間(秒)',
    '# 画像は含まれていません。読み込んだ後、問題管理ページの「編集」から追加してください。',
  ];
  for (const [kind, tag] of [['practice', '#練習'], ['main', '#本戦'], ['revival', '#敗者復活']]) {
    const qs = questions.filter((q) => q.kind === kind);
    if (!qs.length) continue;
    out.push('', tag, ...qs.map(line));
  }
  return out.join('\n') + '\n';
}

function onExport() {
  if (!H.questions.length) return toast('書き出す問題がありません');
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  download(`OXクイズ_問題_${ymd}.txt`, toTxt(H.questions));
  const nImg = H.questions.filter((q) => q.q_image || q.a_image).length;
  toast(`${H.questions.length}問を書き出しました${nImg ? `（画像${nImg}問分は含まれません）` : ''}`, nImg ? 5000 : 3000);
}

async function onImport(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const { rows, errors } = parseTxt(decode(await file.arrayBuffer()));
  if (!rows.length) return alert('読み込める問題がありませんでした。\n書き方サンプルを確認してください。');
  const nm = rows.filter((r) => r.kind === 'main').length;
  const nr = rows.filter((r) => r.kind === 'revival').length;
  const np = rows.filter((r) => r.kind === 'practice').length;
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="impT" style="max-width:460px">
      <h2 id="impT" style="margin:0;font-size:20px">${esc(file.name)}</h2>
      <div style="font-size:16px;font-weight:700">${np ? `練習 <b>${np}</b>問 ・ ` : ''}本戦 <b>${nm}</b>問 ・ 敗者復活戦 <b>${nr}</b>問</div>
      ${errors.length ? `<div style="font-size:13px;color:var(--red-ink);font-weight:700">読み込めなかった行：${errors.slice(0, 15).join(', ')}${errors.length > 15 ? ' …' : ''}</div>` : ''}
      <div style="font-size:14px;color:var(--sub);text-align:center">今ある問題（${H.questions.length}問）はどうしますか？</div>
      <div style="display:flex;flex-direction:column;gap:10px;width:100%">
        <button class="btn btn-navy" data-m="append">今の問題の後ろに追加</button>
        <button class="btn btn-danger" data-m="replace">全部消して置き換える</button>
        <button class="btn btn-soft" data-m="cancel">やめる</button>
      </div></div>`;
  document.body.appendChild(m);
  m.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', async () => {
    const mode = b.dataset.m;
    m.remove();
    if (mode === 'cancel') return;
    if (mode === 'replace' && !confirm('今ある問題をすべて削除して置き換えます。よろしいですか？')) return;
    await act('q_import', { rows, replace: mode === 'replace' }, `${rows.length}問を読み込みました`);
  }));
}

// ---------- 設定 ----------
function settingsView() {
  const tl = tierList(H.state);
  const row = (t, i) => `
    <div class="tierrow">
      <div class="tiername">${['1等', '2等', '3等'][i]}</div>
      <div class="lbl">順位の範囲
        <div style="display:flex;align-items:center;gap:6px;font-size:15px;font-weight:800;color:var(--navy)">
          <span data-from="${i}" style="min-width:28px;text-align:right">${t.from}</span>位 〜
          <input id="t${i + 1}" type="number" inputmode="numeric" min="1" max="999" value="${t.to}" style="width:84px;flex:0 0 84px">位
        </div>
      </div>
      <label class="lbl">賞金<input id="p${i + 1}" inputmode="numeric" value="${esc(t.amount ?? '')}" placeholder="例：3000" style="width:100%;box-sizing:border-box"></label>
    </div>`;
  return `
    <div class="set">
      <h2>賞金と順位の範囲</h2>
      <div style="font-size:14px;color:var(--sub);line-height:1.6">「〜何位まで」を入れると、次の賞の開始順位が自動で決まります。賞金の範囲と金額は受付画面に表示されます（自動の「賞金確定」ポップアップは出ません）。賞金は数字だけ入れると「3,000円」のように表示されます。</div>
      ${tl.map(row).join('')}
      <button class="btn btn-navy" id="savePrize" style="align-self:flex-start">賞金と範囲を保存</button>
    </div>
    <div class="set">
      <h2>司会者PINの変更</h2>
      <div style="font-size:14px;color:var(--sub)">初期PINは 1225 です。本番前に必ず変更してください。</div>
      <div class="bar"><label class="lbl" style="width:180px">新しいPIN（数字4桁）<input id="newPin" inputmode="numeric" maxlength="4" autocomplete="off"></label>
      <button class="btn btn-navy" id="savePin" style="align-self:flex-end">PINを変更</button></div>
    </div>
    <div class="set">
      <h2>ゲームのリセット</h2>
      <div style="font-size:14px;color:var(--sub)">参加者と回答をすべて消して、受付（QR）画面に戻します。問題・賞金・PINは残ります。リハーサルの後に使ってください。</div>
      <button class="btn btn-danger" id="resetBtn" style="align-self:flex-start">ゲームをリセット</button>
    </div>
    <div class="set">
      <h2>メモ帳ファイルの書き方</h2>
      <pre>${esc(SAMPLE)}</pre>
      <button class="btn btn-soft" id="sampleBtn2" style="align-self:flex-start">サンプルをダウンロード</button>
    </div>`;
}
function bindSettings() {
  const tv = (i) => Number(document.getElementById(`t${i}`).value);
  const syncFrom = () => {
    const f2 = app.querySelector('[data-from="1"]'); const f3 = app.querySelector('[data-from="2"]');
    if (f2) f2.textContent = tv(1) + 1;
    if (f3) f3.textContent = tv(2) + 1;
  };
  ['t1', 't2', 't3'].forEach((id) => document.getElementById(id).addEventListener('input', syncFrom));
  document.getElementById('savePrize').addEventListener('click', () => {
    const t1 = tv(1), t2 = tv(2), t3 = tv(3);
    if (!(t1 >= 1 && t1 < t2 && t2 < t3 && t3 <= 999)) return toast('範囲は 1等 < 2等 < 3等 の順に大きくしてください', 4000);
    act('set_prizes', {
      p1: document.getElementById('p1').value.trim(), p2: document.getElementById('p2').value.trim(), p3: document.getElementById('p3').value.trim(),
      t1, t2, t3,
    }, '賞金と範囲を保存しました');
  });
  document.getElementById('savePin').addEventListener('click', async () => {
    const np = document.getElementById('newPin').value.trim();
    if (!/^\d{4}$/.test(np)) return toast('数字4桁で入力してください');
    if (!confirm(`PINを ${np} に変更しますか？`)) return;
    const r = await rpc('host_action', { p_pin: pin, p_action: 'set_pin', p_arg: { pin: np } });
    if (!r.ok) return toast('変更できませんでした');
    pin = np;
    sessionStorage.setItem(PIN_KEY, np);
    toast('PINを変更しました');
    render();
  });
  document.getElementById('resetBtn').addEventListener('click', async () => {
    if (!confirm('本当にリセットしますか？\n\n参加者・回答・記録をすべて消して、最初の受付（QR）画面に戻します。\n（問題・賞金・PINは残ります）')) return;
    await act('reset', {}, 'リセットしました');
  });
  document.getElementById('sampleBtn2').addEventListener('click', () => download('OXクイズ_問題サンプル.txt', SAMPLE));
}
