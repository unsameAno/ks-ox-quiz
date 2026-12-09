// 参加者画面 ＋ 司会者リモコン
import {
  rpc, syncClock, remainingMs, X_SVG, loop, onGameChange, esc, oMark, xMark, mark, GEAR_SVG,
  toast, overlay, playOverlays, phaseLabel, HOST_NAMES, PIN_KEY, PLAYER_KEY,
} from './common.js';

const app = document.getElementById('app');
const LOGO = '<img class="logo" src="assets/logo.png" alt="KS情報システム株式会社">';

let ses = readJSON(localStorage.getItem(PLAYER_KEY));
let pin = sessionStorage.getItem(PIN_KEY);

function readJSON(s) { try { return s ? JSON.parse(s) : null; } catch { return null; } }
function setTheme(t) { document.body.className = 'phone' + (t ? ' ' + t : ''); }
const secs = (ms) => Math.ceil(ms / 1000);

// =====================================================================
// 起動
// =====================================================================
(async function init() {
  if (pin) {
    try {
      const h = await rpc('host_get', { p_pin: pin });
      if (h && h.ok) return startRemote(h);
    } catch (e) { console.warn(e); }
    sessionStorage.removeItem(PIN_KEY);
    pin = null;
  }
  if (ses) {
    try {
      const t = Date.now();
      const d = await rpc('poll', { p_id: ses.id, p_token: ses.token });
      syncClock(d.now, t);
      if (d.me) return startPlay(d);
    } catch (e) { console.warn(e); }
    localStorage.removeItem(PLAYER_KEY);
    ses = null;
  }
  renderJoin();
})();

// =====================================================================
// 名前入力
// =====================================================================
function renderJoin() {
  setTheme('');
  app.innerHTML = `
    <div style="display:flex;justify-content:center;margin-top:16px">${LOGO}</div>
    <div style="display:flex;justify-content:center;gap:14px;margin-top:20px">
      <span class="o-mark" style="width:110px;height:110px;font-size:110px;transform:rotate(-8deg)"></span>
      <span class="x-mark" style="width:110px;height:110px;font-size:110px;transform:rotate(8deg);margin-top:18px">${X_SVG}</span>
    </div>
    <div style="text-align:center;margin-top:12px">
      <span class="pill pill-navy">2026 KS 忘年会</span>
      <h1 style="margin:12px 0 0;font-size:32px;font-weight:800">OXクイズ大会</h1>
    </div>
    <form id="joinForm" class="center-card" style="align-items:stretch;margin-top:8px">
      <label class="field">お名前を入力してね
        <input id="nameInput" type="text" maxlength="20" autocomplete="name" enterkeyhint="go" placeholder="例：田中 太郎" required>
      </label>
      <div style="font-size:13px;color:var(--sub);line-height:1.5;text-align:left">スクリーンに表示されます。同じ名前の人がいたら、名字＋名前で入力してください。</div>
      <button class="btn btn-red" type="submit" style="font-size:20px;padding:16px">参加する</button>
    </form>`;
  const form = document.getElementById('joinForm');
  const input = document.getElementById('nameInput');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    if (HOST_NAMES.includes(name)) return openPinModal();
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const r = await rpc('join_game', { p_name: name });
      if (!r.ok) { toast('名前を1〜20文字で入力してください'); btn.disabled = false; return; }
      ses = { id: r.id, token: r.token, name };
      localStorage.setItem(PLAYER_KEY, JSON.stringify(ses));
      const t = Date.now();
      const d = await rpc('poll', { p_id: ses.id, p_token: ses.token });
      syncClock(d.now, t);
      startPlay(d);
    } catch (err) {
      console.error(err);
      toast('接続できませんでした。もう一度お試しください');
      btn.disabled = false;
    }
  });
}

function openPinModal() {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `
    <form class="box" role="dialog" aria-modal="true" aria-labelledby="pinTitle">
      <div style="width:64px;height:64px;border-radius:50%;background:var(--bg);display:flex;align-items:center;justify-content:center">
        <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#1B3A7A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
      </div>
      <h2 id="pinTitle" style="margin:0;font-size:22px;font-weight:800">PINを入力してください</h2>
      <div style="font-size:14px;color:var(--sub)">司会者モードに入るには4桁のPINが必要です</div>
      <div class="pinrow">${[1, 2, 3, 4].map((i) => `<input inputmode="numeric" pattern="[0-9]*" maxlength="1" aria-label="PIN ${i}桁目" autocomplete="off">`).join('')}</div>
      <div id="pinErr" style="min-height:20px;font-size:14px;font-weight:700;color:var(--red-ink)"></div>
      <div style="display:flex;gap:10px;width:100%">
        <button type="button" class="btn btn-soft" style="flex:1" data-cancel>キャンセル</button>
        <button type="submit" class="btn btn-navy" style="flex:1" disabled>入る</button>
      </div>
    </form>`;
  document.body.appendChild(m);
  const inputs = [...m.querySelectorAll('.pinrow input')];
  const ok = m.querySelector('[type=submit]');
  const val = () => inputs.map((i) => i.value).join('');
  inputs.forEach((inp, i) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(-1);
      if (inp.value && i < 3) inputs[i + 1].focus();
      ok.disabled = val().length !== 4;
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !inp.value && i > 0) inputs[i - 1].focus(); });
  });
  inputs[0].focus();
  m.querySelector('[data-cancel]').onclick = () => m.remove();
  m.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    ok.disabled = true;
    const p = val();
    try {
      const h = await rpc('host_get', { p_pin: p });
      if (h && h.ok) {
        pin = p;
        sessionStorage.setItem(PIN_KEY, p);
        m.remove();
        return startRemote(h);
      }
      m.querySelector('#pinErr').textContent = 'PINが違います';
    } catch {
      m.querySelector('#pinErr').textContent = '接続できませんでした';
    }
    inputs.forEach((i) => { i.value = ''; });
    inputs[0].focus();
  });
}

// =====================================================================
// 参加者プレイ画面
// =====================================================================
let P = null; // 最新の poll 結果
let st = null;
let lastOverlayId = null;
let pendingOverlays = [];
let prevStatus = null;
let myChoice = null;
let sending = 0;
let viewKey = '';

function startPlay(d) {
  setTheme('');
  apply(d);
  onGameChange((s) => {
    if (!P) return;
    const phaseChanged = !st || s.phase !== st.phase || s.seq !== st.seq || s.mode !== st.mode;
    takeState(s);
    render();
    if (phaseChanged || (s.overlay && s.overlay.id !== lastOverlayId)) pollNow();
  });
  loop(pollNow, 1500);
  setInterval(updateDyn, 200);
}

async function pollNow() {
  const t = Date.now();
  const d = await rpc('poll', { p_id: ses.id, p_token: ses.token });
  syncClock(d.now, t);
  apply(d);
}

function takeState(s) {
  if (st && s.seq !== st.seq) myChoice = null;
  st = s;
  const oid = s.overlay ? s.overlay.id : 0;
  if (lastOverlayId == null) lastOverlayId = oid;
  else if (oid !== lastOverlayId) { lastOverlayId = oid; pendingOverlays = s.overlay.list || []; }
}

function apply(d) {
  if (!d.me) {
    localStorage.removeItem(PLAYER_KEY);
    toast('ゲームがリセットされました。もう一度参加してください');
    setTimeout(() => location.reload(), 1500);
    return;
  }
  P = d;
  takeState(d.state);
  if (!sending) myChoice = d.choice || null;

  const s = d.me.status;
  let skipRevived = false;
  if (prevStatus && prevStatus !== s) {
    if (prevStatus === 'alive' && s === 'out') showEliminated();
    else if (prevStatus === 'candidate' && s === 'alive') { showRevivedSelf(); skipRevived = true; }
    else if (prevStatus === 'candidate' && s === 'out') overlay('<div class="mid">敗者復活戦</div><div class="big">残念…</div><div class="sm">復活ならず。最後まで観戦で楽しもう！</div>', 'slate', 900);
    else if (prevStatus === 'out' && s === 'candidate') overlay('<div class="mid">チャンス到来！</div><div class="big">敗者復活戦</div><div class="sm">正解し続けて、最後まで残れば復活！</div>', 'gold', 900, true);
  }
  prevStatus = s;
  if (pendingOverlays.length) {
    const prizes = pendingOverlays.filter((o) => o.type === 'prize');
    const list = pendingOverlays.filter((o) => o.type !== 'prize').concat(prizes.slice(-1));
    playOverlays(list, { skipRevived });
    pendingOverlays = [];
  }
  render();
}

function rankText(me, total) {
  if (me.out_label === '途中参加') return '途中参加のため観戦モードです';
  if (!me.rank_lo) return '';
  const r = me.rank_lo === me.rank_hi ? `${me.rank_lo}位` : `${me.rank_lo}〜${me.rank_hi}位`;
  return `${total}名中 ${r}`;
}

function showEliminated() {
  const a = st && st.answer;
  overlay(`
    <svg role="img" aria-label="しょんぼり顔" width="160" height="160" viewBox="0 0 180 180">
      <circle cx="90" cy="90" r="84" fill="#AFCBF4"/>
      <path d="M52 78q12-10 24 0M104 78q12-10 24 0" fill="none" stroke="#1B3A7A" stroke-width="7" stroke-linecap="round"/>
      <path d="M66 126q24-18 48 0" fill="none" stroke="#1B3A7A" stroke-width="7" stroke-linecap="round"/>
      <circle cx="44" cy="104" r="10" fill="#F28B8F" opacity=".6"/><circle cx="136" cy="104" r="10" fill="#F28B8F" opacity=".6"/>
    </svg>
    ${a ? `<div class="sm" style="color:#DCE8FA">第${st.qno}問 正解は ${a} でした</div>` : ''}
    <div class="big">脱落…</div>
    <div class="sm" style="color:#E4EFFE">ここまでおつかれさまでした！<br>このあとは観戦モードで最後まで見守ってね</div>
    ${P && P.me.rank_lo ? `<div class="pill" style="background:rgba(255,255,255,.14);color:#fff;font-size:15px;padding:10px 18px">あなたの記録：${esc(rankText(P.me, P.total))}</div>` : ''}`,
  'slate', 1300);
}

function showRevivedSelf() {
  overlay(`
    <svg role="img" aria-label="にっこり顔" width="160" height="160" viewBox="0 0 180 180">
      <circle cx="90" cy="90" r="84" fill="#fff"/>
      <path d="M52 84q12-14 24 0M104 84q12-14 24 0" fill="none" stroke="#1B3A7A" stroke-width="7" stroke-linecap="round"/>
      <path d="M60 108q30 30 60 0z" fill="#E0464E" stroke="#1B3A7A" stroke-width="6" stroke-linejoin="round"/>
      <circle cx="42" cy="108" r="11" fill="#F28B8F" opacity=".6"/><circle cx="138" cy="108" r="11" fill="#F28B8F" opacity=".6"/>
    </svg>
    <div class="sm" style="color:#4A3000">敗者復活戦 クリア！</div>
    <div class="big">復活！</div>
    <div class="sm" style="color:#4A3000">おかえりなさい！次の問題からまた参加できます</div>`,
  'gold', 1300, true);
}

function eligible() {
  if (!P || !st) return false;
  return st.mode === 'revival' ? P.me.status === 'candidate' : P.me.status === 'alive';
}

function headRow(badge) {
  return `<div class="row">
    <span class="pill pill-white" style="max-width:40%;overflow:hidden;text-overflow:ellipsis">${esc(P.me.name)}</span>
    ${badge}
    <span class="grow"></span>
    <span style="font-size:14px;font-weight:700;color:var(--sub)" data-d="alivetxt"></span>
  </div>`;
}
function qCard(extra = '') {
  const q = st.q || {};
  return `<div class="qcard grow" ${extra}>
    ${st.mode === 'revival' ? '<div style="font-size:13px;font-weight:800;color:#B7791F">正解し続けて、終了まで残れば復活！</div>' : ''}
    <div class="ja">${esc(q.text_ja)}</div>
    ${q.text_ko ? `<div class="ko">${esc(q.text_ko)}</div>` : ''}
  </div>`;
}
const timerRow = () => `<div class="row"><div class="tbar"><div data-d="tfill"></div></div><div class="tsec" data-d="tsec"></div></div>`;
const countsBlock = () => `<div class="counts">
    <div class="head"><span style="color:var(--red-ink)" data-d="co">O 0名</span><span style="font-size:12px;font-weight:700;color:var(--sub)">リアルタイム</span><span style="color:var(--blue-ink)" data-d="cx">X 0名</span></div>
    <div class="cbar"><div class="o" data-d="bo" style="flex:1"></div><div class="x" data-d="bx" style="flex:1"></div></div>
  </div>`;

function render() {
  if (!P || !st) return;
  const me = P.me;
  const rem = remainingMs(st);
  const closed = st.phase === 'question' && (st.deadline == null || rem <= 0);
  const key = [st.phase, st.mode, st.seq, me.status, eligible(), closed, st.deadline == null, myChoice, st.answer].join('|');
  if (key === viewKey) return updateDyn();
  viewKey = key;
  const rev = st.mode === 'revival';

  if (st.phase === 'question' && eligible()) {
    setTheme(rev ? 'theme-gold' : '');
    const badge = rev ? `<span class="pill pill-gold">敗者復活戦 第${st.rno}問</span>` : `<span class="pill pill-navy">第${st.qno}問</span>`;
    const lab = (c) => (closed ? (st.deadline == null && rem > 0 ? '一時停止中' : (myChoice === c ? `${c} で回答済み` : '締め切り')) : (myChoice === c ? `${c} を選択中` : `${c} にする`));
    app.innerHTML = `${headRow(badge)}${timerRow()}${qCard()}
      <div class="oxgrid">
        <button class="oxbtn o ${myChoice === 'O' ? 'on' : ''}" data-c="O" aria-pressed="${myChoice === 'O'}" ${closed ? 'disabled' : ''}>${oMark()}<span>${lab('O')}</span></button>
        <button class="oxbtn x ${myChoice === 'X' ? 'on' : ''}" data-c="X" aria-pressed="${myChoice === 'X'}" ${closed ? 'disabled' : ''}>${xMark()}<span>${lab('X')}</span></button>
      </div>${countsBlock()}`;
    app.querySelectorAll('.oxbtn').forEach((b) => b.addEventListener('click', () => choose(b.dataset.c)));
  } else if (st.phase === 'question') {
    setTheme('theme-watch');
    const restingAlive = rev && me.status === 'alive';
    const badge = `<span class="pill pill-dark">${restingAlive ? '休憩中' : '観戦中'}</span><span class="pill pill-white">${rev ? `復活戦 第${st.rno}問` : `第${st.qno}問`}</span>`;
    app.innerHTML = `${headRow(badge)}${timerRow()}${qCard()}
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;height:176px;flex-shrink:0">
        <div class="watchcell">${oMark('mark-soft')}<div class="n" style="color:var(--red-ink)" data-d="no">0</div><div style="font-size:13px;font-weight:700;color:var(--sub)">名が O</div></div>
        <div class="watchcell">${xMark('mark-soft')}<div class="n" style="color:var(--blue-ink)" data-d="nx">0</div><div style="font-size:13px;font-weight:700;color:var(--sub)">名が X</div></div>
      </div>
      <div class="note">${lockIcon()}<div>${restingAlive ? '敗者復活戦の間は休憩です。<br>復活者が決まったら本戦再開！' : '脱落したため回答できません。<br>敗者復活戦のチャンスを待とう！'}</div></div>`;
  } else if (st.phase === 'reveal') {
    setTheme(rev ? 'theme-gold' : '');
    const inGame = eligible();
    const correct = inGame && myChoice === st.answer;
    let msg = '';
    if (inGame) msg = rev ? (correct ? '正解！復活候補に残りました' : '') : (correct ? '正解！生き残り！' : '');
    if (!inGame && me.status === 'out' && !rev) msg = '観戦中';
    app.innerHTML = `${headRow(`<span class="pill ${rev ? 'pill-gold' : 'pill-navy'}">${rev ? `復活戦 第${st.rno}問` : `第${st.qno}問`}</span>`)}
      <div class="center-card">
        <div style="font-size:20px;font-weight:800">正解は…</div>
        ${mark(st.answer).replace('class="', 'style="width:140px;height:140px;font-size:140px" class="')}
        ${msg ? `<div style="font-size:22px;font-weight:800;color:${correct ? '#1F7A4D' : 'var(--sub)'}">${msg}</div>` : ''}
      </div>
      ${st.explanation ? `<div class="qcard grow" style="min-height:0;justify-content:flex-start"><div style="display:flex"><span class="pill pill-gold">解説</span></div><div style="font-size:17px;font-weight:700;line-height:1.6;white-space:pre-wrap">${esc(st.explanation)}</div></div>` : '<div class="grow"></div>'}
      ${statusNote()}`;
  } else if (st.phase === 'revival_intro') {
    setTheme(me.status === 'candidate' ? 'theme-gold' : 'theme-watch');
    app.innerHTML = `<div style="display:flex;justify-content:center;margin-top:12px">${LOGO}</div>
      <div class="center-card" style="margin-top:20px">
        <span class="pill pill-gold" style="font-size:16px">敗者復活戦</span>
        ${me.status === 'candidate'
          ? '<div style="font-size:30px;font-weight:800">復活のチャンス！</div><div style="font-size:16px;font-weight:700;color:var(--sub);line-height:1.6">問題に正解し続けて、<br>復活戦の終了まで残れば本戦に復活！</div>'
          : '<div style="font-size:28px;font-weight:800">ひと休み</div><div style="font-size:16px;font-weight:700;color:var(--sub);line-height:1.6">敗者復活戦の間は休憩です。<br>復活者が決まったら本戦再開！</div>'}
        <div style="font-size:15px;font-weight:800">挑戦者 <span data-d="cand">0</span>名</div>
      </div>`;
  } else if (st.phase === 'final') {
    setTheme('');
    const win = me.status === 'alive';
    app.innerHTML = `<div style="display:flex;justify-content:center;margin-top:12px">${LOGO}</div>
      <div class="center-card" style="margin-top:20px">
        <span class="pill pill-navy">最終結果</span>
        <div style="font-size:34px;font-weight:800">${win ? 'おめでとう！' : 'おつかれさまでした！'}</div>
        <div style="font-size:16px;font-weight:700;color:var(--sub);line-height:1.6">${win ? '最後まで生き残りました！<br>スクリーンを見てね' : esc(rankText(me, P.total)) || '最後まで参加ありがとう！'}</div>
      </div>`;
  } else if (st.phase === 'result') {
    setTheme(me.status === 'alive' ? '' : 'theme-watch');
    app.innerHTML = `${headRow('<span class="pill pill-navy">ラウンド結果</span>')}
      <div class="center-card" style="margin-top:10px">
        <div style="font-size:18px;font-weight:800;color:var(--sub)">生存者</div>
        <div style="font-size:96px;font-weight:800;line-height:1;color:var(--blue)" data-d="alive">0</div>
        <div style="font-size:16px;font-weight:700;color:var(--sub)">/ 参加 <span data-d="total">0</span>名</div>
      </div>${statusNote()}`;
  } else {
    // lobby
    setTheme('');
    app.innerHTML = `<div style="display:flex;justify-content:center;margin-top:12px">${LOGO}</div>
      <div class="center-card" style="margin-top:20px">
        <div style="display:flex;gap:10px">${oMark().replace('class="', 'style="width:64px;height:64px;font-size:64px" class="')}${xMark().replace('class="', 'style="width:64px;height:64px;font-size:64px" class="')}</div>
        <div style="font-size:16px;font-weight:700;color:var(--sub)">エントリー完了！</div>
        <div style="font-size:28px;font-weight:800">${esc(me.name)} さん</div>
        <div style="font-size:16px;font-weight:700;color:var(--sub);line-height:1.6">${me.status === 'out' ? '途中参加のため観戦モードです' : 'まもなく始まります。<br>スクリーンを見ながら待っててね！'}</div>
        <div class="pill pill-navy" style="font-size:15px;padding:8px 18px">参加者 <span data-d="total">0</span>名</div>
      </div>
      <div class="note" style="margin-top:auto">${lockIcon()}<div>問題が出たら O か X をタップ。時間内なら何度でも変更OK。時間内に選ばないと脱落です。</div></div>`;
  }
  updateDyn();
}

function statusNote() {
  const me = P.me;
  if (st.mode === 'revival') {
    if (me.status === 'candidate') return `<div class="note"><div>復活候補 <b data-d="cand" style="color:#B7791F">0</b>名 ・ 最後まで残れば復活！</div></div>`;
    if (me.status === 'alive') return '<div class="note">敗者復活戦の間は休憩です</div>';
    return '<div class="note">観戦中です</div>';
  }
  if (me.status === 'alive') return `<div class="note" style="color:#1F7A4D"><div>生き残り中！ 生存 <b data-d="alive">0</b> / <span data-d="total">0</span>名</div></div>`;
  const r = rankText(me, P.total);
  return `<div class="note">${lockIcon()}<div>観戦中${r ? `（${esc(r)}）` : ''}</div></div>`;
}

function lockIcon() {
  return '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#4A5D82" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
}

function setText(sel, v) { app.querySelectorAll(`[data-d="${sel}"]`).forEach((el) => { if (el.textContent !== String(v)) el.textContent = v; }); }

function updateDyn() {
  if (!P || !st) return;
  const rem = remainingMs(st);
  if (st.phase === 'question') {
    const dur = (st.duration || 10) * 1000;
    const paused = st.deadline == null;
    setText('tsec', paused ? '停止中' : `${secs(rem)}秒`);
    const f = app.querySelector('[data-d="tfill"]');
    if (f) f.style.width = `${Math.max(0, Math.min(100, (rem / dur) * 100))}%`;
    // 時間切れになった瞬間にボタンを締める
    const closedNow = paused || rem <= 0;
    if (closedNow && app.querySelector('.oxbtn:not([disabled])')) { viewKey = ''; render(); return; }
  }
  const c = P.counts || { o: 0, x: 0 };
  setText('co', `O ${c.o}名`); setText('cx', `X ${c.x}名`);
  setText('no', c.o); setText('nx', c.x);
  const bo = app.querySelector('[data-d="bo"]'); const bx = app.querySelector('[data-d="bx"]');
  if (bo && bx) { bo.style.flex = String(c.o || (c.x ? 0 : 1)); bx.style.flex = String(c.x || (c.o ? 0 : 1)); }
  setText('alive', P.alive); setText('total', P.total); setText('cand', P.candidates);
  setText('alivetxt', st.mode === 'revival' ? `復活候補 ${P.candidates}名` : `生存 ${P.alive}名`);
}

async function choose(c) {
  if (remainingMs(st) <= 0) return;
  const prev = myChoice;
  myChoice = c;
  viewKey = '';
  render();
  sending++;
  try {
    const r = await rpc('submit_answer', { p_id: ses.id, p_token: ses.token, p_choice: c });
    if (!r.ok) {
      myChoice = prev;
      toast(r.error === 'timeout' || r.error === 'closed' ? '締め切られました' : r.error === 'paused' ? '一時停止中です' : '回答できませんでした');
    }
  } catch {
    myChoice = prev;
    toast('通信エラー。もう一度タップしてください');
  } finally {
    sending--;
    viewKey = '';
    render();
  }
}

// =====================================================================
// 司会者リモコン
// =====================================================================
let H = null;
let timeTouched = false;
let busyAct = false;
let rmKey = '';
let lastSeq = null;

function startRemote(h) {
  setTheme('');
  app.innerHTML = `
    <div class="row">
      <span class="pill pill-navy">司会者リモコン</span>
      <span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#1F7A4D" id="conn"><span class="dot"></span>接続中</span>
      <span class="grow"></span>
      <a href="screen.html" target="_blank" class="pill pill-white" style="text-decoration:none;color:var(--navy);font-size:12px">スクリーン</a>
      <a href="admin.html" aria-label="問題管理を開く" style="width:44px;height:44px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--navy)">${GEAR_SVG}</a>
    </div>
    <div class="rm-status" id="rmStatus"></div>
    <div class="rm-secret" id="rmSecret"></div>
    <div class="rm-time">
      <label for="rmSec" style="font-size:15px;font-weight:800;flex-grow:1" id="rmTimeLabel">制限時間</label>
      <button class="rb" type="button" aria-label="5秒減らす" data-t="-5">−</button>
      <input id="rmSec" type="number" inputmode="numeric" min="3" max="180" value="10">
      <span style="font-size:15px;font-weight:700">秒</span>
      <button class="rb" type="button" aria-label="5秒増やす" data-t="5">＋</button>
    </div>
    <div id="rmActions" style="display:flex;flex-direction:column;gap:10px"></div>
    <div style="margin-top:auto;display:flex;gap:10px">
      <button type="button" id="rmReset" class="btn btn-soft" style="flex:1;font-size:13px;padding:10px;color:var(--red-ink)">最初からやり直す</button>
      <button type="button" id="rmLogout" class="btn btn-soft" style="flex:1;font-size:13px;padding:10px">司会者モードを終了</button>
    </div>`;

  const inp = document.getElementById('rmSec');
  const clamp = (v) => Math.max(3, Math.min(180, Math.round(Number(v) || 10)));
  let tmr = null;
  const pushTime = () => {
    if (!H || H.state.phase !== 'question') return;
    clearTimeout(tmr);
    tmr = setTimeout(() => act('set_time', { time: clamp(inp.value) }, true), 500);
  };
  app.querySelectorAll('.rm-time .rb').forEach((b) => b.addEventListener('click', () => {
    inp.value = clamp(Number(inp.value) + Number(b.dataset.t));
    timeTouched = true;
    pushTime();
  }));
  inp.addEventListener('input', () => { timeTouched = true; });
  inp.addEventListener('change', () => { inp.value = clamp(inp.value); timeTouched = true; pushTime(); });
  document.getElementById('rmReset').onclick = async () => {
    const w = prompt('参加者・回答・記録をすべて消して、最初の受付（QR）画面に戻します。\n問題・賞金・PINは残ります。\n\n実行するには「リセット」と入力してください');
    if (w == null) return;
    if (w.trim() !== 'リセット') { toast('「リセット」と入力しなかったので中止しました'); return; }
    await act('reset');
    toast('リセットしました。参加者はもう一度QRから参加します');
  };
  document.getElementById('rmLogout').onclick = () => {
    if (!confirm('司会者モードを終了しますか？')) return;
    sessionStorage.removeItem(PIN_KEY);
    location.reload();
  };

  applyHost(h);
  onGameChange(() => refreshHost());
  loop(refreshHost, 1000);
  setInterval(updateRemoteDyn, 200);
}

async function refreshHost() {
  const t = Date.now();
  try {
    const h = await rpc('host_get', { p_pin: pin });
    setConn(true);
    if (!h.ok) {
      sessionStorage.removeItem(PIN_KEY);
      toast('PINが変更されました。もう一度入ってください');
      setTimeout(() => location.reload(), 1500);
      return;
    }
    syncClock(h.now, t);
    applyHost(h);
  } catch (e) {
    setConn(false);
    throw e;
  }
}
function setConn(ok) {
  const c = document.getElementById('conn');
  if (!c) return;
  c.innerHTML = ok ? '<span class="dot"></span>接続中' : '<span class="dot off"></span>再接続中…';
  c.style.color = ok ? '#1F7A4D' : 'var(--red-ink)';
}

function applyHost(h) {
  H = h;
  const s = h.state;
  if (lastSeq !== null && s.seq !== lastSeq) timeTouched = false;
  lastSeq = s.seq;
  const inp = document.getElementById('rmSec');
  if (inp && !timeTouched && document.activeElement !== inp) {
    const v = s.phase === 'question' ? s.duration : (h.next ? h.next.time_limit : s.next_time);
    if (v) inp.value = v;
  }
  document.getElementById('rmTimeLabel').textContent = s.phase === 'question' ? '残り時間を変更' : '次の制限時間';
  renderSecret();
  renderActions();
  updateRemoteDyn();
}

function renderSecret() {
  const s = H.state;
  const box = document.getElementById('rmSecret');
  const head = '<div style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:var(--gold-ink)"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10 10 0 0 1 12 20c-7 0-11-8-11-8a18 18 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2M1 1l22 22"/></svg>司会者だけに表示（スクリーンには出ません）</div>';
  let html;
  if ((s.phase === 'question' || s.phase === 'reveal') && s.q && H.current) {
    html = `${head}<div style="font-size:15px;font-weight:700;line-height:1.45">${esc(s.q.text_ja)}</div>
      <div class="row"><span style="font-size:13px;font-weight:700;color:var(--gold-ink)">正解</span>
      <span class="pill" style="background:${H.current.answer === 'O' ? 'var(--red)' : 'var(--blue)'};color:#fff;padding:2px 14px;font-size:16px">${H.current.answer}</span></div>
      ${H.current.explanation ? `<div style="font-size:13px;color:var(--sub);line-height:1.5;white-space:pre-wrap">解説：${esc(H.current.explanation)}</div>` : ''}`;
  } else if (H.next) {
    html = `${head}<div style="font-size:12px;font-weight:800;color:var(--sub)">次の問題（${H.next.kind === 'revival' ? '敗者復活戦用' : '本戦'}）</div>
      <div style="font-size:15px;font-weight:700;line-height:1.45">${esc(H.next.text_ja)}</div>
      <div class="row"><span style="font-size:13px;font-weight:700;color:var(--gold-ink)">正解</span>
      <span class="pill" style="background:${H.next.answer === 'O' ? 'var(--red)' : 'var(--blue)'};color:#fff;padding:2px 14px;font-size:16px">${H.next.answer}</span>
      <span style="font-size:13px;color:var(--sub)">${H.next.time_limit}秒</span></div>`;
  } else {
    html = `${head}<div style="font-size:15px;font-weight:700">${s.mode === 'revival' ? '出題できる問題がありません' : '本戦の問題はすべて出題済みです'}</div>`;
  }
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
}

function renderActions() {
  const s = H.state;
  const rev = s.mode === 'revival';
  const key = [s.phase, s.mode, s.deadline == null, !!H.next, H.candidates, busyAct].join('|');
  if (key === rmKey) return;
  rmKey = key;
  const b = (act, label, cls = 'btn-light', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${busyAct ? 'disabled' : ''} ${extra}>${label}</button>`;
  let html = '';
  if (s.phase === 'lobby') {
    html = `${b('start_question', H.next ? 'ゲーム開始（第1問を出題）' : '問題が登録されていません', 'btn-red rm-big', H.next ? '' : 'disabled')}`;
  } else if (s.phase === 'question') {
    html = `<div class="rm-grid">
        ${s.deadline == null ? b('resume', '再開') : b('pause', '一時停止')}
        ${b('close', '締め切る')}
      </div>${b('reveal', '正解発表', 'btn-navy rm-big')}`;
  } else if (rev) {
    html = `${b('start_question', s.phase === 'revival_intro' ? '復活戦 第1問を出題' : '次の復活問題へ', 'btn-red rm-big', H.next ? '' : 'disabled')}
      ${b('revival_end', `復活戦を終了 → ${H.candidates}名 復活`, 'btn-gold rm-big', s.phase === 'revival_intro' ? 'disabled' : '')}`;
  } else if (s.phase === 'final') {
    html = `<div class="note" style="justify-content:center;color:var(--navy)">ゲーム終了！スクリーンに優勝者を表示中</div>
      <div class="rm-grid">${b('result', 'ラウンド結果を表示')}${b('revival_start', '敗者復活戦', 'btn-gold')}</div>`;
  } else {
    html = `<div class="rm-grid">
        ${s.phase === 'reveal' ? b('result', 'ラウンド結果') : b('final', '最終結果へ')}
        ${b('revival_start', '敗者復活戦', 'btn-gold')}
      </div>
      ${b('start_question', H.next ? '次の問題へ' : '最終結果へ（問題終了）', 'btn-red rm-big')}
      ${s.phase === 'reveal' ? b('final', '最終結果へ', 'btn-soft', 'style="font-size:13px;padding:10px"') : ''}`;
  }
  const box = document.getElementById('rmActions');
  box.innerHTML = html;
  box.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => onAct(el.dataset.act)));
}

function onAct(a) {
  const s = H.state;
  const inp = document.getElementById('rmSec');
  if (a === 'start_question') return act(a, { time: Math.max(3, Math.min(180, Number(inp.value) || 10)) });
  if (a === 'revival_start' && !confirm('脱落者全員で敗者復活戦を始めますか？')) return;
  if (a === 'revival_end' && !confirm(`復活戦を終了して、${H.candidates}名を本戦に復活させますか？`)) return;
  if (a === 'final' && !confirm('最終結果（優勝者発表）に進みますか？')) return;
  if (a === 'reveal' && s.deadline != null && remainingMs(s) > 0 && !confirm('まだ時間が残っています。締め切って正解発表しますか？')) return;
  act(a);
}

const ERR = {
  no_question: '出題できる問題がありません', no_losers: '脱落者がいません', bad_phase: '今は実行できません',
  in_question: '出題中です', not_question: '出題中ではありません', question_deleted: '問題が削除されています',
};
async function act(action, arg = {}, silent = false) {
  if (busyAct && !silent) return;
  if (!silent) { busyAct = true; rmKey = ''; renderActions(); }
  try {
    const r = await rpc('host_action', { p_pin: pin, p_action: action, p_arg: arg });
    if (!r.ok) toast(ERR[r.error] || `エラー：${r.error}`);
    if (action === 'start_question' && r.ok) timeTouched = false;
  } catch (e) {
    console.error(e);
    toast('通信エラー。もう一度押してください');
  } finally {
    if (!silent) { busyAct = false; rmKey = ''; }
    refreshHost().catch(() => {});
  }
}

function updateRemoteDyn() {
  if (!H) return;
  const s = H.state;
  const c = H.counts || { o: 0, x: 0 };
  const rem = remainingMs(s);
  const rev = s.mode === 'revival';
  let timer = '';
  if (s.phase === 'question') timer = s.deadline == null ? '<span style="font-size:20px;font-weight:800;color:#B7791F">一時停止中</span>' : `<span style="font-size:14px;font-weight:700;color:var(--sub)">残り</span><span style="font-size:26px;font-weight:800;color:#B7791F">${secs(rem)}秒</span>`;
  const total = rev ? `復活候補 ${H.candidates}名` : `生存 ${H.alive} / ${H.total}名`;
  const qtotal = (H.questions || []).filter((q) => q.kind === 'main').length;
  const html = `
    <div style="display:flex;align-items:baseline;gap:8px">
      <span style="font-size:18px;font-weight:800">${esc(phaseLabel(s))}</span>
      ${!rev && s.qno ? `<span style="font-size:13px;font-weight:700;color:var(--sub)">/ 全${qtotal}問</span>` : ''}
      <span class="grow"></span>${timer}
    </div>
    <div style="display:flex;justify-content:space-between;font-size:14px;font-weight:800">
      <span style="color:var(--red-ink)">O ${s.phase === 'reveal' && s.last ? s.last.o : c.o}名</span>
      <span style="color:var(--sub)">${total}</span>
      <span style="color:var(--blue-ink)">X ${s.phase === 'reveal' && s.last ? s.last.x : c.x}名</span>
    </div>
    <div class="cbar"><div class="o" style="flex:${c.o || (c.x ? 0 : 1)}"></div><div class="x" style="flex:${c.x || (c.o ? 0 : 1)}"></div></div>
    ${s.phase === 'reveal' && s.last ? `<div style="font-size:13px;font-weight:700;color:var(--sub)">正解 ${s.last.correct}名 ・ ${rev ? '残り' : '生存'} ${s.last.after}名</div>` : ''}`;
  const box = document.getElementById('rmStatus');
  if (box && box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
}
