// 問題管理ページ（司会者 PIN 必須）
import { rpc, esc, toast, PIN_KEY } from './common.js';

const app = document.getElementById('app');
let pin = sessionStorage.getItem(PIN_KEY);
let H = null;
let tab = 'main';
let selected = new Set();
let editing = null;      // 編集中の問題 id
let formAnswer = 'O';

export const SAMPLE = `# KS 忘年会 OXクイズ 問題ファイル
# 1行＝1問：  問題(日本語) | 문제(한국어) | O か X | 解説 | 制限時間(秒)
# 한국어・解説・制限時間は省略できます（省略時は10秒）
# 「#」で始まる行はコメント。「#敗者復活」の行より下は敗者復活戦用の問題になります。

富士山は日本で一番高い山である。 | 후지산은 일본에서 가장 높은 산이다. | O | 標高3,776mで日本一です。
KS情報システムの創業は、20世紀である。 | KS정보시스템의 창업은 20세기이다. | O | [解説を書いてください] | 15
パンダの尻尾は黒い。 | 판다의 꼬리는 검은색이다. | X | 実は白いです。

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
  const nMain = qs.filter((q) => q.kind === 'main').length;
  const nRev = qs.filter((q) => q.kind === 'revival').length;
  app.innerHTML = `
    <div class="hdr">
      <img src="assets/logo.png" alt="KS情報システム株式会社" style="height:48px">
      <h1 style="margin:0;font-size:24px">問題管理</h1>
      <div class="tabs" role="tablist" aria-label="表示切替">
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
  if (ed) formAnswer = ed.answer;
  const rows = qs.map((q, i) => `
    <tr class="${selected.has(q.id) ? 'sel' : ''}">
      <td style="width:6%"><input type="checkbox" data-sel="${q.id}" ${selected.has(q.id) ? 'checked' : ''} aria-label="問題${i + 1}を選択"></td>
      <td style="width:6%;font-weight:800">${i + 1}</td>
      <td style="width:52%"><div style="font-weight:700;white-space:pre-wrap">${esc(q.text_ja)}</div>${q.text_ko ? `<div style="font-size:13px;color:var(--sub);white-space:pre-wrap">${esc(q.text_ko)}</div>` : ''}</td>
      <td style="width:8%;text-align:center"><span class="chipox" style="background:${q.answer === 'O' ? 'var(--red-bg)' : 'var(--x-bg)'};color:${q.answer === 'O' ? 'var(--red-ink)' : 'var(--blue-ink)'}">${q.answer}</span></td>
      <td style="width:8%;text-align:center;font-weight:700;color:${q.explanation ? '#1F7A4D' : 'var(--sub)'}">${q.explanation ? 'あり' : 'なし'}</td>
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
              <th scope="col" style="width:8%;text-align:center">解説</th>
              <th scope="col" style="width:8%;text-align:center">時間</th>
              <th scope="col" style="width:12%"><br></th>
            </tr></thead>
            <tbody>${rows || `<tr><td colspan="7" style="text-align:center;color:var(--sub);padding:40px 0">${tab === 'main' ? '本戦' : '敗者復活戦'}の問題がまだありません。右のフォームかメモ帳で追加してください。</td></tr>`}</tbody>
          </table>
        </div>
        ${tab === 'revival' ? '<div style="font-size:13px;color:var(--sub)">敗者復活戦の問題が足りなくなったら、本戦の未出題の問題を後ろから自動で使います。</div>' : ''}
      </div>
      <form class="side" id="qf">
        <div style="font-size:18px;font-weight:800">${ed ? '問題を編集' : `1問ずつ追加（${tab === 'main' ? '本戦' : '敗者復活戦'}）`}</div>
        <label class="lbl">問題文（日本語）<textarea id="fJa" rows="2" required placeholder="例：富士山は日本一高い山である。">${ed ? esc(ed.text_ja) : ''}</textarea></label>
        <label class="lbl">問題文（한국어・任意）<textarea id="fKo" rows="2" placeholder="예: 후지산은 일본에서 가장 높은 산이다.">${ed ? esc(ed.text_ko) : ''}</textarea></label>
        <div class="lbl">正解<div class="oxsel" role="radiogroup" aria-label="正解">
          <button type="button" class="o ${formAnswer === 'O' ? 'on' : ''}" data-ans="O" role="radio" aria-checked="${formAnswer === 'O'}">O</button>
          <button type="button" class="x ${formAnswer === 'X' ? 'on' : ''}" data-ans="X" role="radio" aria-checked="${formAnswer === 'X'}">X</button>
        </div></div>
        <label class="lbl">解説（任意）<textarea id="fEx" rows="3">${ed ? esc(ed.explanation) : ''}</textarea></label>
        <label class="lbl">制限時間（秒）<input id="fT" type="number" min="3" max="180" value="${ed ? ed.time_limit : 10}"></label>
        <button class="btn btn-navy" type="submit">${ed ? '更新する' : '追加する'}</button>
        ${ed ? '<button class="btn btn-soft" type="button" id="cancelEd">編集をやめる</button>' : ''}
      </form>
    </div>`;
}

function bindList() {
  const qs = H.questions.filter((q) => q.kind === tab);
  app.querySelectorAll('[data-sel]').forEach((c) => c.addEventListener('change', () => {
    if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel);
    render();
  }));
  const all = document.getElementById('allSel');
  if (all) all.addEventListener('change', () => { selected = all.checked ? new Set(qs.map((q) => q.id)) : new Set(); render(); });
  app.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { editing = b.dataset.edit; render(); document.getElementById('fJa').focus(); }));
  app.querySelectorAll('[data-ans]').forEach((b) => b.addEventListener('click', () => {
    formAnswer = b.dataset.ans;
    app.querySelectorAll('[data-ans]').forEach((x) => { const on = x.dataset.ans === formAnswer; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
  }));
  document.getElementById('newBtn').addEventListener('click', () => { editing = null; formAnswer = 'O'; render(); document.getElementById('fJa').focus(); });
  const ce = document.getElementById('cancelEd');
  if (ce) ce.addEventListener('click', () => { editing = null; render(); });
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
      answer: formAnswer, explanation: document.getElementById('fEx').value.trim(), time: Number(document.getElementById('fT').value) || 10,
    };
    if (!arg.text_ja) return toast('問題文を入力してください');
    if (editing) { arg.id = editing; await act('q_update', arg, '更新しました'); editing = null; }
    else await act('q_add', arg, '追加しました');
    render();
  });
  document.getElementById('impBtn').addEventListener('click', () => document.getElementById('impFile').click());
  document.getElementById('impFile').addEventListener('change', onImport);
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
      else if (/^(本戦|本選|본선|본전)$/.test(tag)) kind = 'main';
      return;
    }
    if (line.startsWith('//')) return;
    const f = line.split(/[|｜]/).map((s) => s.trim());
    const norm = (s) => ({ O: 'O', 'Ｏ': 'O', '○': 'O', '〇': 'O', o: 'O', X: 'X', 'Ｘ': 'X', '×': 'X', '✕': 'X', x: 'X' }[s] || null);
    let ai = -1;
    for (let j = 1; j < Math.min(f.length, 3); j++) if (norm(f[j])) { ai = j; break; }
    if (!f[0] || ai < 0) { errors.push(i + 1); return; }
    const t = Number((f[ai + 2] || '').replace(/[^0-9]/g, ''));
    rows.push({
      kind, text_ja: f[0], text_ko: ai === 2 ? f[1] : '', answer: norm(f[ai]),
      explanation: f[ai + 1] || '', time: t >= 3 && t <= 180 ? t : 10,
    });
  });
  return { rows, errors };
}

async function onImport(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const { rows, errors } = parseTxt(decode(await file.arrayBuffer()));
  if (!rows.length) return alert('読み込める問題がありませんでした。\n書き方サンプルを確認してください。');
  const nm = rows.filter((r) => r.kind === 'main').length;
  const nr = rows.length - nm;
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="impT" style="max-width:460px">
      <h2 id="impT" style="margin:0;font-size:20px">${esc(file.name)}</h2>
      <div style="font-size:16px;font-weight:700">本戦 <b>${nm}</b>問 ・ 敗者復活戦 <b>${nr}</b>問</div>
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
  const p = H.state.prizes || {};
  return `
    <div class="set">
      <h2>賞金</h2>
      <div style="font-size:14px;color:var(--sub)">数字だけ入れると「3,000円」のように表示されます。生存者数が各ラインを下回った瞬間に、お祝い演出が出ます。</div>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">
        <label class="lbl">1位<input id="p1" value="${esc(p.p1)}"></label>
        <label class="lbl">2〜19位<input id="p2" value="${esc(p.p2)}"></label>
        <label class="lbl">20〜40位<input id="p3" value="${esc(p.p3)}"></label>
      </div>
      <button class="btn btn-navy" id="savePrize" style="align-self:flex-start">賞金を保存</button>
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
  document.getElementById('savePrize').addEventListener('click', () => act('set_prizes', {
    p1: document.getElementById('p1').value.trim(), p2: document.getElementById('p2').value.trim(), p3: document.getElementById('p3').value.trim(),
  }, '賞金を保存しました'));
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
