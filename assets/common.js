// 共通設定・ユーティリティ
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://esltypiefzydwzujcmyy.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_Ptr5LUqZOVrGedppXDAZTg_ZU6BEE1F';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const HOST_NAMES = ['司会者', 'しかいしゃ', '사회자'];
export const PIN_KEY = 'ksox.pin';
export const PLAYER_KEY = 'ksox.player';

export async function rpc(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw error;
  return data;
}

// ---- サーバー時刻とのずれ補正 ----
let offset = null;
export function syncClock(serverNow, sentAt) {
  if (typeof serverNow !== 'number') return;
  const rtt = Date.now() - sentAt;
  const est = serverNow + rtt / 2 - Date.now();
  offset = offset == null ? est : offset * 0.7 + est * 0.3;
}
export const now = () => Date.now() + (offset || 0);
export function remainingMs(st) {
  if (!st || st.phase !== 'question') return 0;
  if (st.deadline == null) return st.paused_left ?? 0;
  return Math.max(0, st.deadline - now());
}

// 一定間隔で呼び出す（重ならないように）
export function loop(fn, ms) {
  let stopped = false;
  const tick = async () => {
    if (stopped) return;
    const t = Date.now();
    try { await fn(); } catch (e) { console.warn(e); }
    setTimeout(tick, Math.max(0, ms - (Date.now() - t)));
  };
  tick();
  return () => { stopped = true; };
}

// game テーブルの変更を即時受信
export function onGameChange(cb) {
  return sb.channel('game-state')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game' }, (p) => {
      if (p.new && p.new.state) cb(p.new.state);
    })
    .subscribe();
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const X_SVG = '<svg aria-hidden="true" viewBox="0 0 80 80"><path d="M14 14L66 66M66 14L14 66" stroke="#fff" stroke-width="15" stroke-linecap="round"/></svg>';
export const oMark = (cls = '') => `<span class="o-mark ${cls}" role="img" aria-label="O"></span>`;
export const xMark = (cls = '') => `<span class="x-mark ${cls}" role="img" aria-label="X">${X_SVG}</span>`;
export const mark = (a, cls = '') => (a === 'O' ? oMark(cls) : xMark(cls));
export const GEAR_SVG = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>';

export function toast(msg, ms = 2200) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// ---- 全画面演出（表示 → 約2秒でフェードアウト）。順番に再生 ----
const queue = [];
let busy = false;
export function overlay(html, theme = 'navy', hold = 900, confetti = false) {
  queue.push({ html, theme, hold, confetti });
  if (!busy) playNext();
}
function playNext() {
  const it = queue.shift();
  if (!it) { busy = false; return; }
  busy = true;
  const el = document.createElement('div');
  el.className = `ov ov-${it.theme}`;
  el.setAttribute('role', 'status');
  el.innerHTML = (it.confetti ? confettiHtml() : '') + it.html;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('fade'), it.hold);
  setTimeout(() => { el.remove(); playNext(); }, it.hold + 2050);
}
function confettiHtml() {
  const cs = ['#F5B83D', '#F28B8F', '#7FB3F0', '#FFFFFF', '#E0464E', '#AFCBF4'];
  let h = '';
  for (let i = 0; i < 40; i++) {
    const round = i % 3 === 0;
    const w = round ? 1.4 : 2.2, hh = round ? 1.4 : 0.9;
    h += `<span class="bit" style="left:${(i * 37) % 100}%;top:${(i * 61) % 100}%;width:${w}vmin;height:${hh}vmin;background:${cs[i % cs.length]};border-radius:${round ? '50%' : '3px'};transform:rotate(${(i * 47) % 180}deg)"></span>`;
  }
  return h;
}

const TROPHY = '<svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="#D4931C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>';

function fmtAmount(a) {
  const s = String(a ?? '').trim();
  if (!s) return '';
  return /^[0-9,]+$/.test(s) ? Number(s.replace(/,/g, '')).toLocaleString('ja-JP') + '<span style="font-size:.45em">円</span>' : esc(s);
}

// サーバーからの演出リストを再生
export function playOverlays(list, opts = {}) {
  for (const o of list || []) {
    if (o.type === 'prize') {
      overlay(`<div class="ov-card">
        <div style="font-size:clamp(40px,9vmin,90px)">${TROPHY}</div>
        <div class="pill pill-navy" style="font-size:clamp(16px,3vmin,26px);padding:.4em 1.2em">${esc(o.label)}</div>
        <div class="mid">賞金</div>
        <div class="big" style="color:var(--red)">${fmtAmount(o.amount)}</div>
        <div class="mid">確定！</div>
        <div class="sm" style="color:var(--sub)">生き残っている ${o.n}名 のみなさん、おめでとう！</div>
      </div>`, 'navy', 1100, true);
    } else if (o.type === 'allrevive') {
      overlay(`<div class="mid">全員不正解…！</div><div class="big">全員復活！</div><div class="sm">この問題は脱落なし。気を取り直して次へ！</div>`, 'blue', 1100, true);
    } else if (o.type === 'rev_allwrong') {
      overlay(`<div class="mid">敗者復活戦</div><div class="big">全員不正解！</div><div class="sm">もう一度チャンス！</div>`, 'gold', 900);
    } else if (o.type === 'revived' && !opts.skipRevived) {
      overlay(`<div class="mid">敗者復活戦 終了</div><div class="big">${o.n}名 復活！</div><div class="sm">おかえりなさい！</div>`, 'gold', 1100, true);
    }
  }
}

export function phaseLabel(st) {
  if (!st) return '';
  const rev = st.mode === 'revival';
  switch (st.phase) {
    case 'lobby': return '受付中';
    case 'question': return st.mode === 'practice' ? `練習問題 第${st.pno}問` : rev ? `敗者復活戦 第${st.rno}問` : `第${st.qno}問`;
    case 'reveal': return st.mode === 'practice' ? `練習問題 第${st.pno}問 正解発表` : rev ? `敗者復活戦 第${st.rno}問 正解発表` : `第${st.qno}問 正解発表`;
    case 'result': return 'ラウンド結果';
    case 'revival_intro': return '敗者復活戦 準備';
    case 'final': return '最終結果';
    default: return st.phase;
  }
}

// ---- 画像（出題中・正解発表後だけサーバーから取得できる） ----
const imgCache = new Map();
export async function fillImages(root) {
  for (const el of root.querySelectorAll('img[data-img]')) {
    if (el.dataset.loaded) continue;
    const id = el.dataset.img;
    let src = imgCache.get(id);
    if (!src) {
      try { src = await rpc('get_image', { p_id: id }); } catch { src = null; }
      if (src) imgCache.set(id, src);
    }
    if (src && el.isConnected) { el.src = src; el.style.opacity = '1'; el.dataset.loaded = '1'; }
  }
}

// ---- 賞金の等数範囲 ----
const DEFAULT_TIERS = { p1: { from: 1, to: 1 }, p2: { from: 2, to: 19 }, p3: { from: 20, to: 40 } };
export function tierList(st) {
  const t = (st && st.tiers) || DEFAULT_TIERS;
  const p = (st && st.prizes) || {};
  return ['p1', 'p2', 'p3'].map((k) => {
    const r = t[k] || DEFAULT_TIERS[k];
    return { key: k, from: r.from, to: r.to, label: r.from === r.to ? `${r.from}位` : `${r.from}〜${r.to}位`, amount: p[k] };
  });
}
