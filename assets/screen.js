// スクリーン（プロジェクター投影）用。表示専用。
import {
  rpc, syncClock, remainingMs, loop, onGameChange, esc, oMark, xMark, mark,
  playOverlays, PIN_KEY, toast, fillImages, tierList,
} from './common.js?v=20261211a';

const stage = document.getElementById('stage');
const LOGO = (h = 48) => `<img src="assets/logo.png" alt="KS情報システム株式会社" style="height:${h}px;display:block">`;
const JOIN_URL = new URL('./', location.href).href;
const EMBED = new URLSearchParams(location.search).has('embed');
if (EMBED) document.getElementById('hint').style.display = 'none';

let D = null;
let st = null;
let lastOverlayId = null;
let key = '';

function fit() {
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `scale(${s})`;
}
window.addEventListener('resize', fit);
fit();

async function refresh() {
  const t = Date.now();
  const d = await rpc('screen_poll');
  syncClock(d.now, t);
  apply(d);
}
function apply(d) {
  D = d;
  st = d.state;
  const oid = st.overlay ? st.overlay.id : 0;
  if (lastOverlayId == null) lastOverlayId = oid;
  else if (oid !== lastOverlayId) { lastOverlayId = oid; playOverlays(st.overlay.list); }
  render();
}
onGameChange((s) => { if (D) { D = { ...D, state: s }; apply(D); } refresh().catch(() => {}); });
loop(refresh, 1000);
setInterval(updateDyn, 100);

// ---------------------------------------------------------------------
const deco = () => `
  <div class="bubble" aria-hidden="true" style="width:420px;height:420px;background:${st.mode === 'revival' ? 'var(--gold-bg-2)' : '#DCE8FA'};left:-140px;bottom:-200px"></div>
  <div class="bubble" aria-hidden="true" style="width:300px;height:300px;background:${st.mode === 'revival' ? 'var(--gold-bg-2)' : 'var(--bg-2)'};right:-110px;top:-140px"></div>
  <div class="bubble" aria-hidden="true" style="width:14px;height:14px;background:var(--gold);left:520px;top:120px"></div>
  <div class="bubble" aria-hidden="true" style="width:10px;height:10px;background:#F28B8F;left:140px;top:250px"></div>
  <div class="bubble" aria-hidden="true" style="width:12px;height:12px;background:#7FB3F0;left:1180px;top:660px"></div>`;

const fmtYen = (a) => {
  const s = String(a ?? '').trim();
  return /^[0-9,]+$/.test(s) ? `${Number(s.replace(/,/g, '')).toLocaleString('ja-JP')}円` : esc(s || '—');
};

function qSize(t) {
  const n = (t || '').length;
  return n <= 26 ? 38 : n <= 44 ? 32 : n <= 70 ? 27 : 23;
}

function topBar(badges) {
  return `<div class="s-top">${LOGO(48)}${badges}</div>`;
}

function render() {
  if (!st) return;
  const k = [st.phase, st.mode, st.seq, st.answer, st.a_img, st.q && st.q.img, !!st.img_big, (st.history || []).length, (D.winners || []).length, (D.ranking || []).map((x) => x.r + x.n).join(','), st.qno, st.rno].join('|');
  if (k !== key) {
    key = k;
    stage.classList.toggle('gold', st.mode === 'revival' && st.phase !== 'final');
    const big = bigImageId();
    const fn = big ? bigImage : ({ lobby, question, reveal, result, revival_intro: revivalIntro, final, ranking }[st.phase] || lobby);
    stage.innerHTML = deco() + fn() + (st.phase === 'lobby' || st.phase === 'final' || st.phase === 'ranking' || big ? '' : cornerQR());
    drawQR('qr', 345);
    drawQR('qrc', 70);
    loadImages();
  }
  updateDyn();
}

// ---------- 待機（QR） ----------
function lobby() {
  const p = st.prizes || {};
  const prize = (lab, v, col) => `<div style="background:#fff;border-radius:20px;padding:14px 20px;box-shadow:0 4px 16px rgba(27,58,122,.08)"><div style="font-size:14px;color:var(--sub);font-weight:700">${lab}</div><div style="font-size:24px;font-weight:800;color:${col}">${fmtYen(v)}</div></div>`;
  return `
    <div style="position:absolute;left:48px;top:32px">${LOGO(64)}</div>
    <div style="position:absolute;left:72px;top:150px;width:640px;display:flex;flex-direction:column;gap:18px">
      <span class="pill pill-navy" style="align-self:flex-start;font-size:18px;padding:6px 18px">2026 KS 忘年会</span>
      <h1 style="margin:0;font-size:76px;line-height:1.1;font-weight:800">みんなで<br><span style="color:var(--red)">O</span><span style="color:#9AA8C2">・</span><span style="color:var(--blue)">X</span> クイズ大会</h1>
      <p style="margin:0;font-size:22px;color:var(--sub);font-weight:500">スマホでQRコードを読み取って、お名前を入力してね！</p>
      <div style="display:flex;gap:12px;margin-top:18px">
        ${tierList(st).map((t, i) => prize(t.label, t.amount, i === 0 ? '#B7791F' : 'var(--navy)')).join('')}
      </div>
    </div>
    <div class="s-card" style="right:64px;top:70px;width:440px;padding:26px 30px;display:flex;flex-direction:column;align-items:center;gap:12px">
      <div style="font-size:20px;font-weight:800">参加はこちらから</div>
      <div id="qr" style="width:345px;height:345px" role="img" aria-label="参加用QRコード"></div>
      <div style="font-size:14px;color:var(--sub);word-break:break-all;text-align:center">${esc(JOIN_URL.replace(/^https?:\/\//, ''))}</div>
      <div style="width:100%;background:var(--bg);border-radius:20px;padding:8px 12px;display:flex;align-items:baseline;justify-content:center;gap:8px">
        <span style="font-size:16px;font-weight:700;color:var(--sub)">参加者</span>
        <span style="font-size:40px;font-weight:800;color:var(--blue)" data-d="total">0</span>
        <span style="font-size:18px;font-weight:700;color:var(--sub)">名</span>
      </div>
    </div>
    <div style="position:absolute;left:72px;right:72px;bottom:32px;display:flex;align-items:center;gap:10px;overflow:hidden">
      <span style="font-size:14px;font-weight:700;color:var(--sub);flex-shrink:0">さっき入った人</span>
      <div data-d="recent" style="display:flex;gap:10px;overflow:hidden"></div>
    </div>`;
}
function cornerQR() {
  return `<div style="position:absolute;right:16px;bottom:10px;background:#fff;border-radius:14px;padding:6px 6px 6px 12px;display:flex;align-items:center;gap:8px;box-shadow:0 4px 16px rgba(27,58,122,.10);z-index:5">
    <div style="font-size:12px;font-weight:800;line-height:1.4;text-align:right;color:var(--sub)">参加は<br>こちら</div>
    <div id="qrc" style="width:70px;height:70px" role="img" aria-label="参加用QRコード"></div>
  </div>`;
}
function drawQR(id, size) {
  const box = document.getElementById(id);
  if (!box || !window.qrcode) return;
  const qr = window.qrcode(0, 'M');
  qr.addData(JOIN_URL);
  qr.make();
  box.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true }).replace(/fill="(black|#000000)"/g, 'fill="#1B3A7A"');
  const svg = box.querySelector('svg');
  if (svg) { svg.setAttribute('width', String(size)); svg.setAttribute('height', String(size)); }
}

const loadImages = () => fillImages(stage);
const imgBox = (id) => `<div style="flex:1 1 0;min-height:0;min-width:0;border-radius:28px;background:#fff;box-shadow:0 12px 40px rgba(27,58,122,.10);display:flex;align-items:center;justify-content:center;overflow:hidden;padding:12px">
    <img data-img="${esc(id)}" alt="" style="max-width:100%;max-height:100%;object-fit:contain;display:block;opacity:0;transition:opacity .3s"></div>`;

const qSizeImg = (t) => { const n = (t || '').length; return n <= 26 ? 32 : n <= 44 ? 28 : n <= 70 ? 24 : 21; };

const PRACTICE_PILL = (fs = 20) => `<span class="pill" style="background:#2FA36B;color:#fff;font-size:${fs}px">練習問題 第${st.pno}問</span>`;
function qBadges(rev) {
  if (st.mode === 'practice') {
    return `${PRACTICE_PILL()}<span class="pill pill-white" style="color:#1F7A4D">練習なので脱落はありません</span>
      <span class="pill pill-white">参加 <span style="color:var(--blue);font-size:22px" data-d="total">0</span>名</span>`;
  }
  return rev
    ? `<span class="pill pill-gold" style="font-size:20px">敗者復活戦 第${st.rno}問</span>
       <span class="pill pill-white">復活候補 <span style="color:#B7791F;font-size:22px" data-d="cand">0</span>名 <span style="color:var(--sub);font-size:15px;font-weight:700">（本戦の生存者 <span data-d="alive">0</span>名は休憩中）</span></span>`
    : `<span class="pill pill-navy">第${st.qno}問</span>
       <span class="pill pill-white">生存 <span style="color:var(--blue);font-size:22px" data-d="alive">0</span> / <span data-d="total">0</span>名</span>`;
}
const qLabel = (rev) => st.mode === 'practice'
  ? `<div style="font-size:16px;font-weight:800;color:#1F7A4D;letter-spacing:.1em">PRACTICE ${String(st.pno).padStart(2, '0')} ・ 練習問題（脱落なし）</div>`
  : `<div style="font-size:16px;font-weight:800;color:${rev ? '#B7791F' : 'var(--blue)'};letter-spacing:.1em">${rev ? 'REVIVAL CHANCE ・ 最後まで残れば復活！' : `QUESTION ${String(st.qno).padStart(2, '0')}`}</div>`;
const ring = (size, rev, fs) => `
  <div style="position:relative;width:${size}px;height:${size}px">
    <svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 180 180"><circle cx="90" cy="90" r="78" fill="none" stroke="${rev ? 'var(--gold-bg-2)' : 'var(--bg-2)'}" stroke-width="16"/><circle data-d="ring" cx="90" cy="90" r="78" fill="none" stroke="var(--gold)" stroke-width="16" stroke-linecap="round" stroke-dasharray="490" stroke-dashoffset="0" transform="rotate(-90 90 90)"/></svg>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
      <div data-d="sec" style="font-size:${fs}px;font-weight:800;line-height:1">0</div>
      <div data-d="seclab" style="font-size:14px;font-weight:700;color:var(--sub)">残り秒</div>
    </div>
  </div>`;

// ---------- 出題中 ----------
function question() {
  const rev = st.mode === 'revival';
  const q = st.q || {};
  if (q.img) return questionWithImage(rev, q);
  const fs = qSize(q.text_ja);
  const panel = (c) => {
    const o = c === 'O';
    return `<div class="oxpanel" style="background:${o ? 'var(--red-bg)' : 'var(--x-bg)'};border-color:${o ? 'var(--red-line)' : 'var(--x-line)'}">
      ${o ? oMark() : xMark()}
      <div style="display:flex;flex-direction:column;gap:10px;flex-grow:1">
        <div style="font-size:18px;font-weight:700;color:${o ? '#9E2A31' : '#1F4B91'}">いま選んでいる人</div>
        <div class="n" style="color:${o ? 'var(--red-ink)' : 'var(--blue-ink)'}"><span data-d="${o ? 'co' : 'cx'}">0</span><span style="font-size:30px"> 名</span></div>
        <div style="height:14px;background:#fff;border-radius:999px;overflow:hidden"><div data-d="${o ? 'bo' : 'bx'}" style="width:0;height:100%;background:${o ? 'var(--red)' : 'var(--blue)'};border-radius:999px;transition:width .4s"></div></div>
      </div></div>`;
  };
  return `${topBar(qBadges(rev))}
    <div class="s-card" style="left:48px;top:104px;width:900px;height:236px;padding:28px 44px;display:flex;flex-direction:column;justify-content:center;gap:12px;${rev ? 'border:4px solid var(--gold)' : ''}">
      ${qLabel(rev)}
      <div style="font-size:${fs}px;font-weight:800;line-height:1.3;word-break:break-word">${esc(q.text_ja)}</div>
      ${q.text_ko ? `<div style="font-size:${Math.round(fs * 0.6)}px;font-weight:500;color:var(--sub);line-height:1.4">${esc(q.text_ko)}</div>` : ''}
    </div>
    <div class="s-card" style="right:48px;top:104px;width:236px;height:236px;display:flex;align-items:center;justify-content:center">${ring(180, rev, 64)}</div>
    <div style="position:absolute;left:48px;right:48px;top:368px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px">${panel('O')}${panel('X')}</div>`;
}

// 画像つき：上に問題文（横いっぱい）、下に大きな画像。右の細い列に残り時間とO/X人数
function questionWithImage(rev, q) {
  const n = (q.text_ja || '').length;
  const fs = n <= 26 ? 36 : n <= 44 ? 30 : n <= 70 ? 25 : 22;
  const mini = (c) => {
    const o = c === 'O';
    return `<div style="flex:0 0 82px;box-sizing:border-box;border-radius:24px;border:3px solid ${o ? 'var(--red-line)' : 'var(--x-line)'};background:${o ? 'var(--red-bg)' : 'var(--x-bg)'};display:flex;align-items:center;gap:14px;padding:0 18px">
      ${(o ? oMark() : xMark()).replace('class="', 'style="width:54px;height:54px;font-size:54px" class="')}
      <div style="font-size:44px;font-weight:800;line-height:1;color:${o ? 'var(--red-ink)' : 'var(--blue-ink)'}"><span data-d="${o ? 'co' : 'cx'}">0</span><span style="font-size:18px"> 名</span></div>
    </div>`;
  };
  return `${topBar(qBadges(rev))}
    <div style="position:absolute;left:48px;right:48px;top:96px;bottom:102px;display:flex;flex-direction:column;gap:16px">
      <div class="s-card" style="position:relative;flex:0 0 auto;min-height:150px;padding:20px 36px;display:flex;flex-direction:column;justify-content:center;gap:8px;border-radius:32px;${rev ? 'border:4px solid var(--gold)' : ''}">
        ${qLabel(rev)}
        <div style="font-size:${fs}px;font-weight:800;line-height:1.25;word-break:break-word">${esc(q.text_ja)}</div>
        ${q.text_ko ? `<div style="font-size:${Math.round(fs * 0.6)}px;font-weight:500;color:var(--sub);line-height:1.35">${esc(q.text_ko)}</div>` : ''}
      </div>
      <div style="flex:1 1 0;min-height:0;display:flex;gap:24px">
        ${imgBox(q.img)}
        <div style="flex:0 0 284px;display:flex;flex-direction:column;gap:12px;min-height:0">
          <div class="s-card" style="position:relative;flex:1 1 168px;min-height:0;border-radius:28px;display:flex;align-items:center;justify-content:center">${ring(128, rev, 48)}</div>
          ${mini('O')}${mini('X')}
        </div>
      </div>
    </div>`;
}

// ---------- 正解・解説 ----------
function reveal() {
  const rev = st.mode === 'revival';
  const L = st.last || { o: 0, x: 0, correct: 0, after: 0 };
  const wrongPill = st.answer === 'O' ? `X ${L.x}名` : `O ${L.o}名`;
  const rightPill = st.answer === 'O' ? `O ${L.o}名` : `X ${L.x}名`;
  const q = st.q || {};
  const img = st.a_img || q.img;
  const exJa = st.explanation || '';
  const exKo = st.explanation_ko || '';
  const hasEx = exJa || exKo;
  const len = exJa.length;
  const exSize = img ? (len > 70 ? 20 : len > 40 ? 23 : 26) : (len > 90 ? 22 : 28);
  const body = hasEx
    ? `${img ? '' : `<div style="font-size:22px;font-weight:700;color:var(--sub);line-height:1.4">${esc(q.text_ja)}</div><div style="height:2px;background:var(--bg);border-radius:2px"></div>`}
       ${exJa ? `<div style="font-size:${exSize}px;font-weight:700;line-height:1.55;white-space:pre-wrap">${esc(exJa)}</div>` : ''}
       ${exKo ? `<div style="font-size:${Math.round(exSize * 0.75)}px;font-weight:500;color:var(--sub);line-height:1.55;white-space:pre-wrap">${esc(exKo)}</div>` : ''}`
    : `<div style="font-size:${img ? qSizeImg(q.text_ja) : qSize(q.text_ja)}px;font-weight:800;line-height:1.4">${esc(q.text_ja)}</div>
       ${q.text_ko ? `<div style="font-size:${img ? 18 : 22}px;color:var(--sub)">${esc(q.text_ko)}</div>` : ''}`;
  const pills = `<span class="pill" style="background:#E3F5EC;color:#1F7A4D;font-size:17px">${rightPill} 正解</span>
        <span class="pill" style="background:var(--bg);color:var(--sub);font-size:17px">${wrongPill} ${st.mode === 'practice' ? '不正解' : rev ? '復活ならず' : '脱落'}</span>`;
  const head = `<div style="display:flex;align-items:center;gap:10px"><span class="pill pill-gold" style="font-size:16px">${hasEx ? '解説' : '問題'}</span><span style="font-size:16px;font-weight:700;color:var(--sub)">${hasEx ? '해설' : '문제'}</span></div>`;
  const footer = `<div style="position:absolute;left:48px;bottom:30px" class="pill pill-white">
      <span style="font-size:18px">${st.mode === 'practice' ? '練習なので全員そのまま！ 参加' : rev ? '復活候補' : '生存'} <span style="color:${rev ? '#B7791F' : 'var(--blue)'};font-size:26px">${L.after}</span> 名</span>
    </div>`;
  const badge = st.mode === 'practice' ? PRACTICE_PILL() : rev ? `<span class="pill pill-gold" style="font-size:20px">敗者復活戦 第${st.rno}問</span>` : `<span class="pill pill-navy">第${st.qno}問</span>`;
  if (img) {
    const exLen = exJa.length;
    const exFs = exLen > 60 ? 21 : exLen > 34 ? 24 : 26;
    return `${topBar(badge)}
      <div style="position:absolute;left:48px;right:48px;top:96px;bottom:102px;display:flex;flex-direction:column;gap:16px">
        <div style="flex:0 0 auto;display:flex;gap:16px;min-height:150px">
          <div class="s-card" style="position:relative;flex:0 0 230px;border-radius:32px;display:flex;align-items:center;justify-content:center;gap:14px">
            <div style="font-size:20px;font-weight:800;line-height:1.3">正解は</div>
            ${mark(st.answer).replace('class="', 'style="width:100px;height:100px;font-size:100px" class="')}
          </div>
          <div class="s-card" style="position:relative;flex:1 1 0;min-width:0;border-radius:32px;padding:18px 32px;display:flex;flex-direction:column;justify-content:center;gap:8px">
            ${hasEx ? `<div style="display:flex;align-items:center;gap:8px"><span class="pill pill-gold" style="font-size:14px;padding:4px 14px">解説</span><span style="font-size:14px;font-weight:700;color:var(--sub)">해설</span></div>
              ${exJa ? `<div style="font-size:${exFs}px;font-weight:800;line-height:1.35;white-space:pre-wrap">${esc(exJa)}</div>` : ''}
              ${exKo ? `<div style="font-size:${Math.round(exFs * 0.7)}px;font-weight:500;color:var(--sub);line-height:1.45;white-space:pre-wrap">${esc(exKo)}</div>` : ''}`
            : `<div style="font-size:26px;font-weight:800;line-height:1.35">${esc(q.text_ja)}</div>${q.text_ko ? `<div style="font-size:18px;color:var(--sub)">${esc(q.text_ko)}</div>` : ''}`}
          </div>
        </div>
        <div style="flex:1 1 0;min-height:0;display:flex;gap:24px">
          ${imgBox(img)}
          <div class="s-card" style="position:relative;flex:0 0 284px;box-sizing:border-box;border-radius:28px;padding:22px;display:flex;flex-direction:column;gap:12px">
            <div style="background:#E3F5EC;border-radius:18px;padding:10px 16px;display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:16px;font-weight:800;color:#1F7A4D">${st.answer} 正解</span>
              <span style="font-size:30px;font-weight:800;color:#1F7A4D">${st.answer === 'O' ? L.o : L.x}<span style="font-size:15px"> 名</span></span>
            </div>
            <div style="background:var(--bg);border-radius:18px;padding:10px 16px;display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:16px;font-weight:800;color:var(--sub)">${st.answer === 'O' ? 'X' : 'O'} ${st.mode === 'practice' ? '不正解' : rev ? '復活ならず' : '脱落'}</span>
              <span style="font-size:30px;font-weight:800;color:var(--sub)">${st.answer === 'O' ? L.x : L.o}<span style="font-size:15px"> 名</span></span>
            </div>
            <div style="margin-top:auto;text-align:center">
              <div style="font-size:16px;font-weight:800;color:var(--sub)">${st.mode === 'practice' ? '参加者（全員そのまま）' : rev ? '復活候補' : '生存者'}</div>
              <div style="font-size:68px;font-weight:800;line-height:1;color:${rev ? '#B7791F' : 'var(--blue)'}">${L.after}<span style="font-size:22px;color:var(--sub)"> 名</span></div>
            </div>
          </div>
        </div>
      </div>`;
  }
  return `${topBar(badge)}
    <div class="s-card" style="left:48px;top:104px;width:380px;height:500px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px">
      <div style="font-size:26px;font-weight:800">正解は…</div>
      ${mark(st.answer).replace('class="', 'style="width:210px;height:210px;font-size:210px" class="')}
      <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap;justify-content:center">${pills}</div>
    </div>
    <div class="s-card" style="left:456px;right:48px;top:104px;height:500px;padding:40px 48px;display:flex;flex-direction:column;gap:18px">
      ${head}${body}
    </div>${footer}`;
}

// ---------- 画像を全画面で表示（司会者リモコンの「画像を大きく」） ----------
function bigImageId() {
  if (!st.img_big) return null;
  if (st.phase === 'question') return (st.q && st.q.img) || null;
  if (st.phase === 'reveal') return st.a_img || (st.q && st.q.img) || null;
  return null;
}
function bigImage() {
  const rev = st.mode === 'revival';
  const q = st.q || {};
  const isQ = st.phase === 'question';
  const no = st.mode === 'practice' ? `練習問題 第${st.pno}問` : rev ? `敗者復活戦 第${st.rno}問` : `第${st.qno}問`;
  const head = isQ
    ? `<span class="pill ${rev ? 'pill-gold' : 'pill-navy'}" style="${st.mode === 'practice' ? 'background:#2FA36B;' : ''}font-size:16px;padding:6px 16px;flex-shrink:0">${no}</span>
       <div style="min-width:0;flex:1;display:flex;flex-direction:column;gap:2px">
         <div style="font-size:24px;font-weight:800;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(q.text_ja)}</div>
         ${q.text_ko ? `<div style="font-size:15px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(q.text_ko)}</div>` : ''}
       </div>
       <span class="pill" style="background:var(--gold-bg);color:var(--gold-ink);font-size:16px;padding:6px 14px;flex-shrink:0">残り <span data-d="sec" style="font-size:24px;margin:0 2px">0</span>秒</span>
       <span class="pill" style="background:var(--red-bg);color:var(--red-ink);font-size:16px;flex-shrink:0">O <span data-d="co">0</span></span>
       <span class="pill" style="background:var(--x-bg);color:var(--blue-ink);font-size:16px;flex-shrink:0">X <span data-d="cx">0</span></span>`
    : `<span class="pill" style="background:${st.answer === 'O' ? 'var(--red)' : 'var(--blue)'};color:#fff;font-size:18px;padding:8px 18px;flex-shrink:0">正解 ${st.answer}</span>
       <div style="min-width:0;flex:1;display:flex;flex-direction:column;gap:2px">
         <div style="font-size:22px;font-weight:800;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(st.explanation || q.text_ja)}</div>
         ${(st.explanation ? st.explanation_ko : q.text_ko) ? `<div style="font-size:15px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(st.explanation ? st.explanation_ko : q.text_ko)}</div>` : ''}
       </div>`;
  return `
    <div style="position:absolute;left:20px;right:20px;top:16px;bottom:16px;display:flex;flex-direction:column;gap:12px">
      <div class="s-card" style="position:relative;flex:0 0 auto;border-radius:22px;padding:10px 18px;display:flex;align-items:center;gap:14px">
        ${LOGO(30)}${head}
      </div>
      ${imgBox(bigImageId())}
    </div>`;
}

// ---------- ラウンド結果 ----------
function result() {
  const hist = (st.history || []).slice(-8);
  const max = Math.max(1, ...hist.map((h) => h.n));
  const p = st.prizes || {};
  const alive = D.alive;
  const tier = ''; // 賞金確定の自動表示は使わない
  const bars = hist.map((h, i) => {
    const last = i === hist.length - 1;
    return `<div style="flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:8px">
      <div style="font-size:22px;font-weight:800;color:${last ? 'var(--blue)' : 'var(--sub)'}">${h.n}</div>
      <div style="width:100%;height:${Math.max(6, Math.round((h.n / max) * 280))}px;background:${h.label === '復活' ? 'var(--gold)' : last ? 'var(--blue)' : 'var(--x-line)'};border-radius:16px 16px 6px 6px"></div>
    </div>`;
  }).join('');
  const labels = hist.map((h) => `<div style="flex:1;text-align:center;font-size:15px;font-weight:700;color:var(--sub)">${esc(h.label)}</div>`).join('');
  return `${topBar('<span class="pill pill-navy">ラウンド結果</span>')}
    <div class="s-card" style="left:48px;top:104px;width:380px;height:510px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">
      <div style="font-size:22px;font-weight:800;color:var(--sub)">${st.qno ? `第${st.qno}問 終了時点` : ''}</div>
      <div style="font-size:26px;font-weight:800">生存者</div>
      <div style="font-size:150px;font-weight:800;line-height:1;color:var(--blue)" data-d="alive">0</div>
      <div style="font-size:22px;font-weight:700;color:var(--sub)">/ 参加 <span data-d="total">0</span>名</div>
      ${tier ? `<div style="margin-top:18px;background:#FFF4DC;color:var(--gold-ink);border-radius:20px;padding:12px 20px;font-size:17px;font-weight:800">${tier}</div>` : ''}
    </div>
    <div class="s-card" style="left:456px;right:48px;top:104px;height:510px;padding:36px 44px;display:flex;flex-direction:column;gap:20px">
      <div style="display:flex;align-items:baseline;justify-content:space-between">
        <div style="font-size:24px;font-weight:800">ラウンド別 生存者数</div>
        <div style="font-size:15px;font-weight:700;color:var(--sub)">脱落者は観戦中</div>
      </div>
      <div style="flex-grow:1;display:flex;align-items:flex-end;gap:18px;border-bottom:3px solid var(--bg);padding-bottom:4px">${bars || '<div style="margin:auto;color:var(--sub)">まだ記録がありません</div>'}</div>
      <div style="display:flex;gap:18px">${labels}</div>
    </div>`;
}

// ---------- 敗者復活戦 準備 ----------
function revivalIntro() {
  return `${topBar('<span class="pill pill-gold" style="font-size:20px">敗者復活戦</span>')}
    <div class="s-card" style="left:50%;top:50%;transform:translate(-50%,-46%);width:820px;padding:56px;display:flex;flex-direction:column;align-items:center;gap:18px;border:4px solid var(--gold)">
      <div style="font-size:24px;font-weight:800;color:#B7791F;letter-spacing:.12em">REVIVAL CHANCE</div>
      <div style="font-size:88px;font-weight:800;line-height:1.1">敗者復活戦</div>
      <div style="font-size:26px;font-weight:700;color:var(--sub)">正解し続けて、最後まで残れば本戦に復活！</div>
      <div style="display:flex;gap:16px;margin-top:10px">
        <span class="pill" style="background:var(--gold);color:#4A3000;font-size:24px;padding:12px 26px">挑戦者 <span data-d="cand">0</span>名</span>
        <span class="pill" style="background:var(--bg);font-size:20px;padding:12px 22px">本戦の生存者 <span data-d="alive">0</span>名は休憩</span>
      </div>
    </div>`;
}

// ---------- 最終結果 ----------
function final() {
  const w = D.winners || [];
  const cs = ['#F5B83D', '#F28B8F', '#7FB3F0', '#E0464E', '#AFCBF4'];
  let bits = '';
  for (let i = 0; i < 34; i++) bits += `<div class="bubble" aria-hidden="true" style="left:${(i * 137) % 1260}px;top:${(i * 263) % 700}px;width:${i % 3 ? 20 : 12}px;height:${i % 3 ? 8 : 12}px;border-radius:${i % 3 ? '3px' : '50%'};background:${cs[i % 5]};transform:rotate(${(i * 47) % 180}deg)"></div>`;
  const names = w.length === 1
    ? `<div style="font-size:96px;font-weight:800;line-height:1.1;color:var(--red)">${esc(w[0])} さん</div>`
    : (() => {
      const n = w.length;
      const fs = n <= 12 ? 22 : n <= 24 ? 18 : n <= 40 ? 15 : n <= 60 ? 13 : 12;
      const pad = n <= 24 ? '8px 18px' : n <= 60 ? '5px 12px' : '4px 9px';
      const gap = n <= 24 ? 10 : 6;
      return `<div style="display:flex;flex-wrap:wrap;gap:${gap}px;justify-content:center;flex:0 1 auto;min-height:0;overflow:hidden;align-content:flex-start">${w.map((x) => `<span class="chip" style="font-size:${fs}px;padding:${pad};background:var(--bg)">${esc(x)}</span>`).join('')}</div>`;
    })();
  return `${bits}
    <div style="position:absolute;left:48px;top:28px">${LOGO(48)}</div>
    <div style="position:absolute;left:0;right:0;top:84px;bottom:36px;display:flex;align-items:center;justify-content:center">
    <div class="s-card" style="position:relative;width:1040px;max-height:100%;padding:${w.length > 40 ? 28 : 40}px 48px;display:flex;flex-direction:column;align-items:center;gap:${w.length > 40 ? 12 : 16}px">
      <span class="pill pill-navy" style="font-size:20px;padding:8px 22px">最終結果</span>
      <div style="font-size:${w.length === 1 ? 44 : w.length > 40 ? 40 : 52}px;font-weight:800;flex-shrink:0">${w.length === 1 ? '優勝は…' : w.length ? `最後まで生き残った ${w.length}名` : '生存者なし'}</div>
      ${names}
      <div style="font-size:24px;font-weight:800;color:var(--sub);flex-shrink:0">おめでとうございます！</div>
    </div></div>`;
}

// ---------- 全員の順位（1位〜最下位） ----------
function ranking() {
  const list = D.ranking || [];
  const n = list.length;
  const cols = n <= 12 ? 2 : n <= 30 ? 3 : n <= 60 ? 4 : n <= 100 ? 5 : 6;
  const rows = Math.max(1, Math.ceil(n / cols));
  const H = 516; // 一覧に使える高さ
  const rh = Math.min(52, Math.floor(H / rows));
  const fs = Math.max(11, Math.min(26, Math.floor(rh * 0.5)));
  const bw = Math.round(fs * 3.1);
  const cell = (x) => {
    const top = x.r === 1;
    const rank = x.r ? `${x.r}位` : '—';
    return `<div style="display:flex;align-items:center;gap:${Math.round(fs * 0.45)}px;height:${rh - 4}px;padding:0 ${Math.round(fs * 0.5)}px;border-radius:${Math.round(rh / 2)}px;background:${top ? 'var(--gold-bg)' : '#fff'};min-width:0">
      <span style="flex:0 0 ${bw}px;text-align:center;font-weight:800;font-size:${Math.round(fs * 0.82)}px;line-height:1;padding:${Math.round(fs * 0.22)}px 0;border-radius:999px;background:${top ? 'var(--gold)' : x.r ? 'var(--navy)' : 'var(--bg-2)'};color:${top ? '#4A3000' : x.r ? '#fff' : 'var(--sub)'}">${rank}</span>
      <span style="font-size:${fs}px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">${esc(x.n)}</span>
      ${x.l ? `<span style="flex-shrink:0;font-size:${Math.round(fs * 0.62)}px;font-weight:700;color:var(--sub)">${esc(x.l)}</span>` : ''}
    </div>`;
  };
  return `${topBar(`<span class="pill pill-navy" style="font-size:22px;padding:10px 24px">全員の順位</span>
      <span class="pill pill-white" style="font-size:20px;padding:10px 22px">参加 ${n}名</span>`)}
    <div style="position:absolute;left:40px;right:40px;top:122px;height:${(n ? Math.min(H, rows * rh) : 160) + 24}px;background:rgba(255,255,255,.55);border-radius:32px;padding:12px 16px;box-sizing:border-box">
      ${n ? `<div style="display:grid;grid-auto-flow:column;grid-template-rows:repeat(${rows},${rh}px);grid-template-columns:repeat(${cols},minmax(0,1fr));column-gap:14px;align-items:center">${list.map(cell).join('')}</div>`
          : '<div style="display:flex;height:100%;align-items:center;justify-content:center;font-size:28px;font-weight:800;color:var(--sub)">参加者がいません</div>'}
    </div>
    <div style="position:absolute;left:0;right:0;bottom:16px;text-align:center;font-size:20px;font-weight:800;color:var(--sub)">みなさん、ご参加ありがとうございました！</div>`;
}

// ---------- 動的な数字 ----------
function setText(sel, v) { stage.querySelectorAll(`[data-d="${sel}"]`).forEach((el) => { if (el.textContent !== String(v)) el.textContent = v; }); }
function updateDyn() {
  if (!D || !st) return;
  setText('total', D.total); setText('alive', D.alive); setText('cand', D.candidates);
  const c = D.counts || { o: 0, x: 0 };
  setText('co', c.o); setText('cx', c.x);
  const sum = c.o + c.x;
  const bo = stage.querySelector('[data-d="bo"]'); const bx = stage.querySelector('[data-d="bx"]');
  if (bo) bo.style.width = `${sum ? (c.o / sum) * 100 : 0}%`;
  if (bx) bx.style.width = `${sum ? (c.x / sum) * 100 : 0}%`;
  if (st.phase === 'question') {
    const rem = remainingMs(st);
    const dur = (st.duration || 10) * 1000;
    const paused = st.deadline == null;
    setText('sec', paused ? Math.ceil(rem / 1000) : Math.ceil(rem / 1000));
    setText('seclab', st.wait_start ? 'スタート待ち' : paused ? '一時停止中' : rem <= 0 ? '締め切り' : '残り秒');
    const ring = stage.querySelector('[data-d="ring"]');
    if (ring) ring.setAttribute('stroke-dashoffset', String(490 * (1 - Math.max(0, Math.min(1, rem / dur)))));
  }
  const rc = stage.querySelector('[data-d="recent"]');
  if (rc) {
    const h = (D.recent || []).map((n) => `<span class="chip">${esc(n)}</span>`).join('');
    if (rc.dataset.h !== h) { rc.innerHTML = h; rc.dataset.h = h; }
  }
}

// ---------- 予備のキーボード操作（司会者 PIN が必要） ----------
async function hostKey(action) {
  let pin = sessionStorage.getItem(PIN_KEY);
  if (!pin) {
    pin = window.prompt('司会者PIN（4桁）');
    if (!pin) return;
  }
  try {
    const r = await rpc('host_action', { p_pin: pin, p_action: action, p_arg: { time: st.next_time } });
    if (r.ok) sessionStorage.setItem(PIN_KEY, pin);
    else if (r.error === 'bad_pin') { sessionStorage.removeItem(PIN_KEY); toast('PINが違います'); }
    else toast(`操作できません（${r.error}）`);
    refresh().catch(() => {});
  } catch { toast('通信エラー'); }
}
window.addEventListener('keydown', (e) => {
  if (EMBED) return;
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'f' || e.key === 'F') {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
    return;
  }
  if (!st) return;
  if (e.key === ' ' || e.key === 'ArrowRight') {
    e.preventDefault();
    if (st.phase === 'question') hostKey('reveal');
    else if (st.phase === 'reveal' && st.mode === 'main') hostKey('result');
    else if (st.phase !== 'final') hostKey('start_question');
  } else if (e.key === 'Enter') {
    if (st.phase === 'question') hostKey('reveal');
  } else if (e.key === 'p' || e.key === 'P') {
    if (st.phase === 'question') hostKey(st.deadline == null ? 'resume' : 'pause');
  }
});
document.addEventListener('fullscreenchange', () => { document.getElementById('hint').style.display = document.fullscreenElement ? 'none' : ''; });
