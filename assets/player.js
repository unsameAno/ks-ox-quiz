// 参加者画面 ＋ 司会者リモコン
import {
  rpc, syncClock, remainingMs, X_SVG, loop, onGameChange, esc, oMark, xMark, mark, GEAR_SVG,
  toast, overlay, playOverlays, phaseLabel, HOST_NAMES, PIN_KEY, PLAYER_KEY, fillImages,
} from './common.js?v=20261211a';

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
    const list = pendingOverlays.filter((o) => o.type !== 'prize');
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
  return `<div class="row headrow">
    <span class="pill pill-white namepill">${esc(P.me.name)}</span>
    ${badge}
    <span class="grow"></span>
    <span class="alivetxt" data-d="alivetxt"></span>
  </div>`;
}
const mImg = (id) => `<button type="button" class="mimg" data-zoom aria-label="画像を拡大"><img data-img="${esc(id)}" alt=""><span class="zoomhint">タップで拡大</span></button>`;

// ---- 画像の拡大表示（ピンチ・ダブルタップで拡大、ドラッグで移動） ----
function openZoom(src) {
  closeZoom();
  const v = document.createElement('div');
  v.className = 'zoomview';
  v.id = 'zoomView';
  v.setAttribute('role', 'dialog');
  v.setAttribute('aria-label', '画像の拡大表示');
  v.innerHTML = `<img src="${src}" alt="" draggable="false"><button type="button" class="zoomclose" aria-label="閉じる">×</button><div class="zoomtip">2本指で拡大・縮小　ダブルタップで拡大</div>`;
  document.body.appendChild(v);
  const img = v.querySelector('img');
  let scale = 1, tx = 0, ty = 0;
  const pts = new Map();
  let start = null; let lastTap = 0;
  const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
  const clamp = () => {
    scale = Math.max(1, Math.min(5, scale));
    if (scale === 1) { tx = 0; ty = 0; }
    const mx = (img.clientWidth * (scale - 1)) / 2; const my = (img.clientHeight * (scale - 1)) / 2;
    tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty));
  };
  const snap = () => {
    const a = [...pts.values()];
    if (a.length >= 2) {
      const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      start = { mode: 'pinch', d, scale, tx, ty, cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2 };
    } else if (a.length === 1) {
      start = { mode: 'pan', x: a[0].x, y: a[0].y, tx, ty };
    } else start = null;
  };
  v.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.zoomclose')) return;
    v.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      const t = Date.now();
      if (t - lastTap < 300) { scale = scale > 1 ? 1 : 2.5; tx = 0; ty = 0; clamp(); img.style.transition = 'transform .2s'; apply(); setTimeout(() => { img.style.transition = ''; }, 220); }
      lastTap = t;
    }
    snap();
  });
  v.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = [...pts.values()];
    if (start.mode === 'pinch' && a.length >= 2) {
      const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      scale = start.scale * (d / start.d);
      tx = start.tx + ((a[0].x + a[1].x) / 2 - start.cx);
      ty = start.ty + ((a[0].y + a[1].y) / 2 - start.cy);
    } else if (start.mode === 'pan' && scale > 1) {
      tx = start.tx + (a[0].x - start.x); ty = start.ty + (a[0].y - start.y);
    }
    clamp(); apply();
  });
  const up = (e) => { pts.delete(e.pointerId); snap(); };
  v.addEventListener('pointerup', up);
  v.addEventListener('pointercancel', up);
  v.addEventListener('wheel', (e) => { e.preventDefault(); scale *= e.deltaY < 0 ? 1.15 : 1 / 1.15; clamp(); apply(); }, { passive: false });
  v.querySelector('.zoomclose').addEventListener('click', closeZoom);
}
function closeZoom() { const v = document.getElementById('zoomView'); if (v) v.remove(); }
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-zoom]');
  if (!b) return;
  const im = b.querySelector('img');
  if (im && im.dataset.loaded) openZoom(im.src);
});
function qCard(extra = '') {
  const q = st.q || {};
  return `<div class="qcard ${q.img ? 'qshrink' : 'grow'}" ${extra}>
    ${st.mode === 'revival' ? '<div style="font-size:13px;font-weight:800;color:#B7791F">正解し続けて、終了まで残れば復活！</div>' : ''}
    ${st.mode === 'practice' ? '<div style="font-size:13px;font-weight:800;color:#1F7A4D">練習問題なので脱落はありません。気軽にどうぞ！</div>' : ''}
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
  const key = [st.phase, st.mode, st.seq, me.status, eligible(), closed, st.deadline == null, myChoice, st.answer, (P.ranking || []).length].join('|');
  if (key === viewKey) return updateDyn();
  if (viewKey && key.split('|').slice(0, 3).join('|') !== viewKey.split('|').slice(0, 3).join('|')) closeZoom();
  viewKey = key;
  const rev = st.mode === 'revival';

  if (st.phase === 'question' && eligible()) {
    setTheme((rev ? 'theme-gold ' : '') + 'fit');
    const badge = st.mode === 'practice' ? `<span class="pill" style="background:#2FA36B;color:#fff">練習 第${st.pno}問</span>` : rev ? `<span class="pill pill-gold">敗者復活戦 第${st.rno}問</span>` : `<span class="pill pill-navy">第${st.qno}問</span>`;
    const lab = (c) => {
      if (st.q && st.q.img) return closed ? (st.deadline == null && rem > 0 ? (st.wait_start ? '待機中' : '停止中') : (myChoice === c ? '回答済み' : '締切')) : (myChoice === c ? '選択中' : c);
      return closed ? (st.deadline == null && rem > 0 ? (st.wait_start ? 'スタート待ち' : '一時停止中') : (myChoice === c ? `${c} で回答済み` : '締め切り')) : (myChoice === c ? `${c} を選択中` : `${c} にする`);
    };
    const qi = st.q && st.q.img;
    app.innerHTML = `${headRow(badge)}${timerRow()}${qCard()}${qi ? mImg(qi) : ''}
      <div class="oxgrid ${qi ? 'compact' : ''}">
        <button class="oxbtn o ${myChoice === 'O' ? 'on' : ''}" data-c="O" aria-pressed="${myChoice === 'O'}" ${closed ? 'disabled' : ''}>${oMark()}<span>${lab('O')}</span></button>
        <button class="oxbtn x ${myChoice === 'X' ? 'on' : ''}" data-c="X" aria-pressed="${myChoice === 'X'}" ${closed ? 'disabled' : ''}>${xMark()}<span>${lab('X')}</span></button>
      </div>${countsBlock()}`;
    app.querySelectorAll('.oxbtn').forEach((b) => b.addEventListener('click', () => choose(b.dataset.c)));
  } else if (st.phase === 'question') {
    setTheme('theme-watch fit');
    const restingAlive = rev && me.status === 'alive';
    const badge = `<span class="pill pill-dark">${restingAlive ? '休憩中' : '観戦中'}</span><span class="pill pill-white">${rev ? `復活戦 第${st.rno}問` : `第${st.qno}問`}</span>`;
    const qi = st.q && st.q.img;
    app.innerHTML = `${headRow(badge)}${timerRow()}${qCard()}${qi ? mImg(qi) : ''}
      <div class="watchgrid ${qi ? 'compact' : ''}">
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
    if (st.mode === 'practice') msg = correct ? '正解！' : myChoice ? '残念…（練習なのでセーフ！）' : '時間切れ…（練習なのでセーフ！）';
    if (!inGame && me.status === 'out' && !rev) msg = '観戦中';
    const img = st.a_img || (st.q && st.q.img);
    const exBlock = (cls) => `<div class="qcard ${cls}" style="justify-content:flex-start;gap:6px"><div style="display:flex"><span class="pill pill-gold" style="font-size:12px;padding:3px 12px">解説</span></div>${st.explanation ? `<div style="font-size:16px;font-weight:700;line-height:1.55;white-space:pre-wrap">${esc(st.explanation)}</div>` : ''}${st.explanation_ko ? `<div style="font-size:14px;color:var(--sub);line-height:1.55;white-space:pre-wrap">${esc(st.explanation_ko)}</div>` : ''}</div>`;
    const head = headRow(st.mode === 'practice' ? `<span class="pill" style="background:#2FA36B;color:#fff">練習 第${st.pno}問</span>` : `<span class="pill ${rev ? 'pill-gold' : 'pill-navy'}">${rev ? `復活戦 第${st.rno}問` : `第${st.qno}問`}</span>`);
    if (img) {
      app.innerHTML = `${head}
        <div class="card" style="padding:14px 18px;display:flex;align-items:center;gap:14px;border-radius:24px;flex-shrink:0">
          ${mark(st.answer).replace('class="', 'style="width:64px;height:64px;font-size:64px" class="')}
          <div style="display:flex;flex-direction:column;gap:2px">
            <div style="font-size:15px;font-weight:700;color:var(--sub)">正解は ${st.answer}</div>
            ${msg ? `<div style="font-size:21px;font-weight:800;color:${correct ? '#1F7A4D' : 'var(--sub)'}">${msg}</div>` : ''}
          </div>
        </div>
        ${st.explanation || st.explanation_ko ? exBlock('qshrink') : ''}
        ${mImg(img)}
        ${statusNote()}`;
      updateDyn();
      fillImages(app);
      return;
    }
    app.innerHTML = `${head}
      <div class="center-card">
        <div style="font-size:20px;font-weight:800">正解は…</div>
        ${mark(st.answer).replace('class="', 'style="width:140px;height:140px;font-size:140px" class="')}
        ${msg ? `<div style="font-size:22px;font-weight:800;color:${correct ? '#1F7A4D' : 'var(--sub)'}">${msg}</div>` : ''}
      </div>
      ${st.explanation || st.explanation_ko ? `<div class="qcard grow" style="min-height:0;justify-content:flex-start"><div style="display:flex"><span class="pill pill-gold">解説</span></div>${st.explanation ? `<div style="font-size:17px;font-weight:700;line-height:1.6;white-space:pre-wrap">${esc(st.explanation)}</div>` : ''}${st.explanation_ko ? `<div style="font-size:15px;color:var(--sub);line-height:1.6;white-space:pre-wrap">${esc(st.explanation_ko)}</div>` : ''}</div>` : '<div class="grow"></div>'}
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
  } else if (st.phase === 'ranking') {
    setTheme('');
    const list = P.ranking || [];
    const myR = me.status === 'alive' ? 1 : me.rank_lo;
    const tie = myR ? list.filter((x) => x.r === myR).length : 0;
    app.innerHTML = `<div style="display:flex;justify-content:center;margin-top:12px">${LOGO}</div>
      <div class="center-card" style="margin-top:16px;gap:8px">
        <span class="pill pill-navy">全員の順位</span>
        ${myR
          ? `<div style="font-size:15px;font-weight:800;color:var(--sub)">あなたの順位</div>
             <div style="font-size:64px;font-weight:800;line-height:1;color:${myR === 1 ? 'var(--gold-d)' : 'var(--blue)'}">${myR}<span style="font-size:24px">位</span></div>
             <div style="font-size:14px;font-weight:700;color:var(--sub)">${list.length}名中${tie > 1 ? `（${tie}名同率）` : ''}</div>`
          : `<div style="font-size:18px;font-weight:800;color:var(--sub)">${me.out_label === '途中参加' ? '途中参加のため順位はありません' : '最後まで参加ありがとう！'}</div>`}
      </div>
      <div class="rank-list" style="margin-top:14px">
        ${list.map((x) => `<div class="rank-row${x.n === me.name ? ' me' : ''}${x.r === 1 ? ' top' : ''}"><span class="rk">${x.r ? `${x.r}位` : '—'}</span><span class="nm">${esc(x.n)}</span>${x.l ? `<span class="lb">${esc(x.l)}</span>` : ''}</div>`).join('')}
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
  fillImages(app);
}

function statusNote() {
  const me = P.me;
  if (st.mode === 'practice') return '<div class="note" style="color:#1F7A4D"><div>練習中！本番はこのあと始まります</div></div>';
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
    setText('tsec', paused ? (st.wait_start ? '待機中' : '停止中') : `${secs(rem)}秒`);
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
  setText('alivetxt', st.mode === 'practice' ? `参加 ${P.total}名` : st.mode === 'revival' ? `復活候補 ${P.candidates}名` : `生存 ${P.alive}名`);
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
      <span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#1F7A4D" id="conn"><span class="dot"></span><span class="t">接続中</span></span>
      <span class="grow"></span>
      <a href="screen.html" target="_blank" class="pill pill-white" style="text-decoration:none;color:var(--navy);font-size:12px">スクリーン</a>
      <a href="admin.html" aria-label="問題管理を開く" style="width:44px;height:44px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;color:var(--navy)">${GEAR_SVG}</a>
    </div>
    <div class="rm-status" id="rmStatus"></div>
    <button type="button" id="rmPeople" class="btn btn-light" style="justify-content:space-between;padding:12px 18px;font-size:15px">
      <span>生存者一覧</span><span id="rmPeopleN" style="color:var(--blue)">0名 ›</span>
    </button>
    <div class="rm-secret" id="rmSecret"></div>
    <div class="rm-time">
      <label for="rmSec" style="font-size:15px;font-weight:800;flex-grow:1" id="rmTimeLabel">制限時間</label>
      <button class="rb" type="button" aria-label="5秒減らす" data-t="-5">−</button>
      <input id="rmSec" type="number" inputmode="numeric" min="3" max="180" value="10">
      <span style="font-size:15px;font-weight:700">秒</span>
      <button class="rb" type="button" aria-label="5秒増やす" data-t="5">＋</button>
    </div>
    <label class="rm-switch"><input type="checkbox" id="rmAutoPause"><span>出題したら一時停止で待つ<br><small>問題を読み上げてから「カウントスタート！」</small></span></label>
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
    if (!confirm('本当にリセットしますか？\n\n参加者・回答・記録をすべて消して、最初の受付（QR）画面に戻します。\n（問題・賞金・PINは残ります）')) return;
    if (await act('reset')) toast('リセットしました。参加者はもう一度QRから参加します');
  };
  document.getElementById('rmLogout').onclick = () => {
    if (!confirm('司会者モードを終了しますか？')) return;
    sessionStorage.removeItem(PIN_KEY);
    location.reload();
  };

  document.getElementById('rmPeople').addEventListener('click', openPeople);
  document.getElementById('rmSecret').addEventListener('click', (e) => {
    if (e.target.closest('[data-pick]')) openPicker();
    else if (e.target.closest('[data-unpick]')) act('set_next', { id: '' }, true).then((ok) => ok && toast('順番どおりに戻しました'));
  });
  const ap = document.getElementById('rmAutoPause');
  ap.checked = autoPause();
  ap.addEventListener('change', () => { try { localStorage.setItem('ksox.autoPause', ap.checked ? '1' : '0'); } catch { /* 保存できなくても動作には影響なし */ } });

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
  c.innerHTML = ok ? '<span class="dot"></span><span class="t">接続中</span>' : '<span class="dot off"></span><span class="t">再接続中…</span>';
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
  const pn = document.getElementById('rmPeopleN');
  if (pn) pn.textContent = `${s.mode === 'revival' ? `復活候補 ${h.candidates}` : h.alive}名 ›`;
  renderPeople();
}

function autoPause() {
  try { return localStorage.getItem('ksox.autoPause') !== '0'; } catch { return true; }
}

// ---- 生存者一覧（司会者だけ） ----
let peopleTab = null;
function openPeople() {
  peopleTab = H && H.state.mode === 'revival' ? 'candidate' : 'alive';
  const m = document.createElement('div');
  m.className = 'modal';
  m.id = 'peopleModal';
  m.style.alignItems = 'stretch';
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="pplT" style="max-width:480px;align-items:stretch;max-height:100%;overflow:hidden">
      <div class="row"><h2 id="pplT" style="margin:0;font-size:20px">参加者一覧</h2><span class="grow"></span><button type="button" class="btn btn-soft" data-close style="padding:8px 16px;font-size:14px">閉じる</button></div>
      <div class="row" id="pplTabs" role="tablist"></div>
      <div id="pplList" style="display:flex;flex-wrap:wrap;gap:8px;overflow-y:auto;align-content:flex-start;min-height:120px"></div>
    </div>`;
  document.body.appendChild(m);
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) { m.remove(); peopleTab = null; } });
  renderPeople();
}
function renderPeople() {
  const m = document.getElementById('peopleModal');
  if (!m || !H) return;
  const ps = H.players || [];
  const groups = [['alive', '生存'], ['candidate', '復活候補'], ['out', '脱落']].filter(([k]) => k !== 'candidate' || ps.some((p) => p.status === 'candidate'));
  const tabs = groups.map(([k, lab]) => {
    const n = ps.filter((p) => p.status === k).length;
    const on = peopleTab === k;
    return `<button type="button" role="tab" aria-selected="${on}" data-pt="${k}" class="btn ${on ? (k === 'candidate' ? 'btn-gold' : 'btn-navy') : 'btn-soft'}" style="padding:8px 14px;font-size:14px;box-shadow:none">${lab} ${n}</button>`;
  }).join('');
  const list = ps.filter((p) => p.status === peopleTab)
    .map((p) => `<span class="pill" style="background:${peopleTab === 'out' ? 'var(--bg)' : peopleTab === 'candidate' ? 'var(--gold-bg)' : '#E3F5EC'};color:var(--navy);font-size:15px;padding:8px 14px">${esc(p.name)}${peopleTab === 'out' && p.out ? `<span style="font-size:11px;color:var(--sub);font-weight:700">${esc(p.out)}</span>` : ''}</span>`).join('')
    || '<div style="color:var(--sub);font-weight:700;margin:auto">いません</div>';
  const tb = m.querySelector('#pplTabs'); const ls = m.querySelector('#pplList');
  if (tb.dataset.h !== tabs) { tb.innerHTML = tabs; tb.dataset.h = tabs; tb.querySelectorAll('[data-pt]').forEach((b) => b.addEventListener('click', () => { peopleTab = b.dataset.pt; renderPeople(); })); }
  if (ls.dataset.h !== list) { ls.innerHTML = list; ls.dataset.h = list; }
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
      ${H.current.explanation ? `<div style="font-size:13px;color:var(--sub);line-height:1.5;white-space:pre-wrap">解説：${esc(H.current.explanation)}</div>` : ''}
      ${H.current.explanation_ko ? `<div style="font-size:13px;color:var(--sub);line-height:1.5;white-space:pre-wrap">해설：${esc(H.current.explanation_ko)}</div>` : ''}
      ${H.current.q_image || H.current.a_image ? `<div style="font-size:12px;font-weight:700;color:var(--gold-ink)">画像：${[H.current.q_image ? '問題' : '', H.current.a_image ? '解説' : ''].filter(Boolean).join('・')}</div>` : ''}`;
  } else if (H.next) {
    html = `${head}<div style="font-size:12px;font-weight:800;color:var(--sub)">次の問題（${{ revival: '敗者復活戦用', practice: '練習' }[H.next.kind] || '本戦'}）</div>
      <div style="font-size:15px;font-weight:700;line-height:1.45">${esc(H.next.text_ja)}</div>
      <div class="row"><span style="font-size:13px;font-weight:700;color:var(--gold-ink)">正解</span>
      <span class="pill" style="background:${H.next.answer === 'O' ? 'var(--red)' : 'var(--blue)'};color:#fff;padding:2px 14px;font-size:16px">${H.next.answer}</span>
      <span style="font-size:13px;color:var(--sub)">${H.next.time_limit}秒</span></div>`;
  } else {
    html = `${head}<div style="font-size:15px;font-weight:700">${s.mode === 'revival' ? '出題できる問題がありません' : '本戦の問題はすべて出題済みです'}</div>`;
  }
  html += pickFooter();
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
  renderPicker();
}

// ---- 次の問題を選ぶ（司会者が自由に番号を移動） ----
const KIND_LABEL = { practice: '練習', main: '本戦', revival: '敗者復活戦' };
function pickKinds(s) {
  return s.mode === 'practice' ? ['practice'] : s.mode === 'revival' ? ['revival', 'main'] : ['main'];
}
function qNumbered() {
  const out = [];
  const cnt = {};
  for (const q of (H.questions || [])) { cnt[q.kind] = (cnt[q.kind] || 0) + 1; out.push({ ...q, no: cnt[q.kind] }); }
  return out;
}
function pickFooter() {
  const s = H.state;
  if (s.phase === 'final' || s.phase === 'ranking') return '';
  const nx = H.next && qNumbered().find((q) => q.id === H.next.id);
  const inQ = s.phase === 'question' || s.phase === 'reveal';
  const lab = nx ? `${inQ ? '次：' : ''}${KIND_LABEL[nx.kind]} ${nx.no}番${s.next_id ? '（選択中）' : ''}` : '';
  return `<div class="row" style="gap:8px;margin-top:4px;flex-wrap:wrap">
      ${lab ? `<span style="flex-basis:100%;font-size:12px;font-weight:800;color:${s.next_id ? 'var(--red)' : 'var(--sub)'}">${esc(lab)}</span>` : ''}
      <span class="grow"></span>
      ${s.next_id ? '<button type="button" class="btn btn-soft" data-unpick style="padding:6px 12px;font-size:12px;box-shadow:none">順番どおりに戻す</button>' : ''}
      <button type="button" class="btn btn-navy" data-pick style="padding:6px 14px;font-size:13px;box-shadow:none">問題を選ぶ</button>
    </div>`;
}
function openPicker() {
  const m = document.createElement('div');
  m.className = 'modal';
  m.id = 'pickModal';
  m.style.alignItems = 'stretch';
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="pickT" style="max-width:520px;align-items:stretch;max-height:100%;overflow:hidden">
      <div class="row"><h2 id="pickT" style="margin:0;font-size:20px">次に出す問題を選ぶ</h2><span class="grow"></span><button type="button" class="btn btn-soft" data-close style="padding:8px 16px;font-size:14px">閉じる</button></div>
      <div style="font-size:12px;font-weight:700;color:var(--sub)">選んだ問題が次の出題になります。そのあとは選んだ問題の次の番号から順番どおりに出します（飛ばした問題には戻りません）。</div>
      <div id="pickList" style="display:flex;flex-direction:column;gap:6px;overflow-y:auto;min-height:120px"></div>
    </div>`;
  document.body.appendChild(m);
  m.addEventListener('click', async (e) => {
    if (e.target === m || e.target.closest('[data-close]')) { m.remove(); return; }
    const b = e.target.closest('[data-qid]');
    if (b) {
      const q = qNumbered().find((x) => x.id === b.dataset.qid);
      if (q && q.used && !confirm('この問題は出題済みです。もう一度出しますか？')) return;
      if (await act('set_next', { id: b.dataset.qid }, true)) { m.remove(); toast(`次の問題：${KIND_LABEL[q.kind]} ${q.no}番`); }
    }
  });
  renderPicker();
}
function renderPicker() {
  const m = document.getElementById('pickModal');
  if (!m || !H) return;
  const kinds = pickKinds(H.state);
  const nextId = H.next && H.next.id;
  const curId = H.state.q && (H.state.phase === 'question' || H.state.phase === 'reveal') ? H.state.q.id : null;
  const list = qNumbered().filter((q) => kinds.includes(q.kind))
    .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind))
    .map((q) => {
      const isNext = q.id === nextId; const isCur = q.id === curId;
      return `<button type="button" data-qid="${q.id}" class="btn" style="justify-content:flex-start;gap:10px;padding:10px 12px;border-radius:16px;box-shadow:none;text-align:left;
          background:${isNext ? '#FFE9EA' : q.used ? 'var(--bg)' : '#fff'};border:2px solid ${isNext ? 'var(--red)' : 'var(--bg-2)'};color:var(--navy)">
        <span style="flex:0 0 auto;font-size:12px;font-weight:800;padding:4px 8px;border-radius:999px;background:${q.kind === 'revival' ? 'var(--gold)' : q.kind === 'practice' ? '#2FA36B' : 'var(--navy)'};color:${q.kind === 'revival' ? '#4A3000' : '#fff'}">${kinds.length > 1 ? KIND_LABEL[q.kind] + ' ' : ''}${q.no}</span>
        <span style="flex:1;min-width:0;font-size:14px;font-weight:700;line-height:1.35;opacity:${q.used && !isNext ? '.55' : '1'};overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">${esc(q.text_ja)}</span>
        <span style="flex:0 0 auto;font-size:11px;font-weight:800;color:${isNext ? 'var(--red)' : 'var(--sub)'}">${isCur ? '出題中' : isNext ? '次' : q.used ? '出題済' : ''}</span>
      </button>`;
    }).join('') || '<div style="color:var(--sub);font-weight:700;margin:auto">問題がありません</div>';
  const ls = m.querySelector('#pickList');
  if (ls.dataset.h !== list) { ls.innerHTML = list; ls.dataset.h = list; }
}

function renderActions() {
  const s = H.state;
  const rev = s.mode === 'revival';
  const imgNow = s.phase === 'question' ? (s.q && s.q.img) : s.phase === 'reveal' ? (s.a_img || (s.q && s.q.img)) : null;
  const practiceLeft = (H.questions || []).filter((q) => q.kind === 'practice' && !q.used).length;
  const key = [s.phase, s.mode, s.deadline == null, !!H.next, H.candidates, busyAct, !!imgNow, !!s.img_big, practiceLeft, !!s.wait_start].join('|');
  if (key === rmKey) return;
  rmKey = key;
  const b = (act, label, cls = 'btn-light', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${busyAct ? 'disabled' : ''} ${extra}>${label}</button>`;
  let html = '';
  const pBtn = (label) => `<button type="button" class="btn rm-big" data-act="practice_start" ${busyAct ? 'disabled' : ''} style="background:#2FA36B;color:#fff;box-shadow:0 5px 0 #1F7A4D">${label}</button>`;
  if (s.phase === 'lobby') {
    html = `${practiceLeft ? pBtn(`練習問題をはじめる（残り${practiceLeft}問）`) : ''}
      ${b('start_question', H.next ? (practiceLeft ? '本番スタート！（練習なし）' : '本番スタート！') : '問題が登録されていません', 'btn-red rm-big', H.next ? '' : 'disabled')}`;
  } else if (s.phase === 'question') {
    html = s.wait_start
      ? `<button type="button" class="btn rm-big" data-act="resume" ${busyAct ? 'disabled' : ''} style="background:#2FA36B;color:#fff;box-shadow:0 5px 0 #1F7A4D;font-size:22px">カウントスタート！</button>
         <div style="font-size:13px;font-weight:700;color:var(--sub);text-align:center">問題を読み上げてから押してください（押すまで回答できません）</div>
         <div class="rm-grid">${b('close', '締め切る')}${b('reveal', '正解発表')}</div>`
      : `<div class="rm-grid">
        ${s.deadline == null ? b('resume', '再開') : b('pause', '一時停止')}
        ${b('close', '締め切る')}
      </div>${b('reveal', '正解発表', 'btn-navy rm-big')}`;
  } else if (s.mode === 'practice') {
    html = `<div class="note" style="justify-content:center;color:#1F7A4D">練習中：だれも脱落しません</div>
      ${practiceLeft ? pBtn(`次の練習問題へ（残り${practiceLeft}問）`) : ''}
      ${b('practice_end', '練習おわり → 本番の受付画面へ', 'btn-navy rm-big')}`;
  } else if (rev) {
    html = `${b('start_question', s.phase === 'revival_intro' ? '復活戦 第1問を出題' : '次の復活問題へ', 'btn-red rm-big', H.next ? '' : 'disabled')}
      ${b('revival_end', `復活戦を終了 → ${H.candidates}名 復活`, 'btn-gold rm-big', s.phase === 'revival_intro' ? 'disabled' : '')}`;
  } else if (s.phase === 'final') {
    html = `<div class="note" style="justify-content:center;color:var(--navy)">ゲーム終了！スクリーンに優勝者を表示中</div>
      ${b('ranking', '全員の順位を表示', 'btn-navy rm-big')}
      <div class="rm-grid">${b('result', 'ラウンド結果を表示')}${b('revival_start', '敗者復活戦', 'btn-gold')}</div>`;
  } else if (s.phase === 'ranking') {
    html = `<div class="note" style="justify-content:center;color:var(--navy)">スクリーンに全員の順位を表示中</div>
      <div class="rm-grid">${b('final', '優勝者の画面に戻る')}${b('result', 'ラウンド結果を表示')}</div>`;
  } else {
    html = `<div class="rm-grid">
        ${s.phase === 'reveal' ? b('result', 'ラウンド結果') : b('final', '最終結果へ')}
        ${b('revival_start', '敗者復活戦', 'btn-gold')}
      </div>
      ${b('start_question', H.next ? '次の問題へ' : '最終結果へ（問題終了）', 'btn-red rm-big')}
      ${s.phase === 'reveal' ? b('final', '最終結果へ', 'btn-soft', 'style="font-size:13px;padding:10px"') : ''}`;
  }
  if (imgNow) {
    html = `<button type="button" class="btn ${s.img_big ? 'btn-navy' : 'btn-light'}" data-act="image_big" ${busyAct ? 'disabled' : ''} style="height:56px;border-radius:20px;font-size:16px;border:3px solid var(--navy)">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${s.img_big ? '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>' : '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'}</svg>
      ${s.img_big ? 'スクリーンを元の画面に戻す' : 'スクリーンで画像を大きく表示'}</button>` + html;
  }
  const box = document.getElementById('rmActions');
  box.innerHTML = html;
  box.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => onAct(el.dataset.act)));
}

function onAct(a) {
  const s = H.state;
  const inp = document.getElementById('rmSec');
  if (a === 'start_question' || a === 'practice_start') return act(a, { time: Math.max(3, Math.min(180, Number(inp.value) || 10)), paused: autoPause() });
  if (a === 'practice_end' && !confirm('練習を終わって、本番の受付画面に戻りますか？')) return;
  if (a === 'revival_start' && !confirm('脱落者全員で敗者復活戦を始めますか？')) return;
  if (a === 'revival_end' && !confirm(`復活戦を終了して、${H.candidates}名を本戦に復活させますか？`)) return;
  if (a === 'final' && s.phase !== 'ranking' && !confirm('最終結果（優勝者発表）に進みますか？')) return;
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
  let ok = false;
  try {
    const r = await rpc('host_action', { p_pin: pin, p_action: action, p_arg: arg });
    if (!r.ok) toast(ERR[r.error] || `エラー：${r.error}`);
    if ((action === 'start_question' || action === 'practice_start') && r.ok) timeTouched = false;
    ok = !!r.ok;
  } catch (e) {
    console.error(e);
    toast('通信エラー。もう一度押してください');
  } finally {
    if (!silent) { busyAct = false; rmKey = ''; }
    refreshHost().catch(() => {});
  }
  return ok;
}

function updateRemoteDyn() {
  if (!H) return;
  const s = H.state;
  const c = H.counts || { o: 0, x: 0 };
  const rem = remainingMs(s);
  const rev = s.mode === 'revival';
  let timer = '';
  if (s.phase === 'question') timer = s.deadline == null ? `<span style="font-size:20px;font-weight:800;color:#B7791F">${s.wait_start ? 'スタート待ち' : '一時停止中'}</span>` : `<span style="font-size:14px;font-weight:700;color:var(--sub)">残り</span><span style="font-size:26px;font-weight:800;color:#B7791F">${secs(rem)}秒</span>`;
  const total = rev ? `復活候補 ${H.candidates}名` : `生存 ${H.alive} / ${H.total}名`;
  const qtotal = (H.questions || []).filter((q) => q.kind === 'main').length;
  const html = `
    <div style="display:flex;align-items:baseline;gap:4px 8px;flex-wrap:wrap">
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
