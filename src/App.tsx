import { useEffect, useRef, useState } from 'react';
import { createGame, drawGame, jumpGame, names, orbCount, orbGoal, plantWeb, sound, updateGame, type Difficulty, type Game } from './game';

type Page = 'home' | 'manual' | 'levels' | 'exit';
const button = 'min-h-11 cursor-pointer rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-200';
const panel = 'rounded-xl border border-[#2b3532] bg-[#151c19]';
function Icon({ name, className = '' }: { name: string; className?: string }) {
  const paths: Record<string, string> = {
    play: 'm9 5 11 7-11 7V5Z', book: 'M12 6C8 3 4 4 2 5v15c4-2 7-1 10 1 3-2 6-3 10-1V5c-3-1-6-2-10 1Zm0 0v15',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    tune: 'M4 7h16M4 17h16M9 4v6M16 14v6', exit: 'M10 4H4v16h6m5-13 5 5-5 5m-7-5h12',
    sound: 'M11 4 5 9H2v6h3l6 5V4Zm4 4q6 4 0 8m3-11q9 7 0 14',
    pause: 'M8 5v14M16 5v14', heart: 'M20 5c-4-4-8 1-8 1S8 1 4 5c-5 5 8 15 8 15S25 10 20 5Z',
    expand: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
    arrow: 'm9 5 7 7-7 7', back: 'm14 5-7 7 7 7', trophy: 'M7 3h10v7c0 7-10 7-10 0V3Zm0 2H3v4q0 5 5 5m9-9h4v4q0 5-5 5m-4 1v6m-4 0h8',
    spider: 'M9 10 3 6 2 3m7 9-7-2m7 4-7 3m8-1-5 5m10-11 6-4 1-3m-7 9 7-2m-7 4 7 3m-8-1 5 5M12 7c-7 0-6 12 0 12s7-12 0-12Z',
  };
  return <svg className={`h-5 w-5 shrink-0 ${className}`} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] || paths.spider} /></svg>;
}
function loadName() { try { return (localStorage.getItem('spider-name') || '').slice(0, 16); } catch { return ''; } }
function loadProgress() { try { return Math.max(1, Math.min(10, Number(localStorage.getItem('spider-unlocked')) || 1)); } catch { return 1; } }
export default function App() {
  const dpr = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 2);
  const difficulty: Difficulty = 'Hard';
  const [page, setPage] = useState<Page>('home');
  const [selected, setSelected] = useState(1);
  const [unlocked, setUnlocked] = useState(loadProgress);
  const [muted, setMuted] = useState(false);
  const [autoJump, setAutoJump] = useState(false);
  const [playerName, setPlayerName] = useState(loadName);
  const [askName, setAskName] = useState<number | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [expanded, setExpanded] = useState(true);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fullscreenNote, setFullscreenNote] = useState('');
  const gamePanel = useRef<HTMLElement>(null), fullscreenButton = useRef<HTMLButtonElement>(null), stage = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState(680);
  const expandedRef = useRef(false), toggleFullscreenRef = useRef<() => Promise<void>>(async () => {});
  expandedRef.current = expanded;
  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch { setFullscreenNote('Use your browser’s fullscreen exit control.'); return; }
      }
      setExpanded(true); setFullscreenNote(''); fullscreenButton.current?.focus(); return;
    }
    setExpanded(true); setFullscreenNote('');
    try {
      if (!gamePanel.current?.requestFullscreen) throw new Error('Unavailable');
      await gamePanel.current.requestFullscreen();
    } catch {
      setFullscreenNote('Window-filling mode · browser fullscreen is unavailable here.');
    }
  }
  toggleFullscreenRef.current = toggleFullscreen;
  useEffect(() => {
    const changed = () => {
      setNativeFullscreen(Boolean(document.fullscreenElement));
      if (!document.fullscreenElement) {
        setFullscreenNote(''); fullscreenButton.current?.focus();
        if (game.current.status === 'playing') { game.current.status = 'paused'; setView({ ...game.current }); }
      }
    };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [expanded]);
  // Fit the maze to the largest square the stage allows (full screen height on desktop).
  useEffect(() => {
    const el = stage.current; if (!el) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const next = expandedRef.current ? Math.floor(Math.min(w, h)) : Math.floor(Math.min(w, 680));
      if (next > 100) setSide(next);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [expanded, page]);
  const jumpHeld = useRef(false), autoJumpRef = useRef(false);
  function toggleAutoJump() {
    autoJumpRef.current = !autoJumpRef.current;
    setAutoJump(autoJumpRef.current);
  }
  function stopJumping() {
    jumpHeld.current = false; autoJumpRef.current = false; setAutoJump(false);
  }
  const [view, setView] = useState(() => createGame(1, 'Hard'));
  const game = useRef<Game>(view), canvas = useRef<HTMLCanvasElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const sync = () => setView({ ...game.current });
  function start(level = selected, carry = false) {
    stopJumping(); setExpanded(true);
    const old = game.current;
    game.current = createGame(level, difficulty, carry ? old.score : 0, carry ? old.lives : undefined);
    game.current.status = 'playing'; setSelected(level); setPage('home'); sound(1, !muted); sync();
  }
  function begin(level = selected) { setNameDraft(playerName); setAskName(level); }
  function confirmName() {
    const n = nameDraft.trim().slice(0, 16); if (!n) return;
    setPlayerName(n); try { localStorage.setItem('spider-name', n); } catch { /* Storage may be disabled. */ }
    const level = askName ?? 1; setAskName(null); start(level);
  }
  function home() {
    stopJumping(); game.current.status = 'ready'; setPage('home'); sync();
    setExpanded(false); setFullscreenNote('');
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }
  function move(x: number, y: number) { if (game.current.status === 'playing') game.current.wanted = { x, y }; }
  function jump() { jumpGame(game.current, !mutedRef.current); sync(); }
  function web() { plantWeb(game.current, !mutedRef.current); sync(); }
  function pause() {
    jumpHeld.current = false;
    const g = game.current;
    if (g.status === 'playing' || g.status === 'paused') { g.status = g.status === 'playing' ? 'paused' : 'playing'; sync(); }
  }
  useEffect(() => {
    let frame = 0, last = 0, lastUI = 0;
    const loop = (now: number) => {
      const g = game.current, previous = g.status;
      if (jumpHeld.current || autoJumpRef.current) jumpGame(g, !mutedRef.current);
      updateGame(g, Math.min(now - (last || now), 60), !mutedRef.current); last = now;
      if (previous === 'playing' && (g.status === 'complete' || g.status === 'victory')) {
        setUnlocked(v => { const n = Math.max(v, Math.min(10, g.level + 1)); try { localStorage.setItem('spider-unlocked', String(n)); } catch { /* Storage may be disabled. */ } return n; });
      }
      const cv = canvas.current, ctx = cv?.getContext('2d');
      if (cv && ctx) { const k = cv.width / 680; ctx.setTransform(k, 0, 0, k, 0, 0); drawGame(ctx, g, now); ctx.setTransform(1, 0, 0, 1, 0, 0); }
      if (now - lastUI > 100 || previous !== g.status) { setView({ ...g }); lastUI = now; }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop); return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      const dirs: Record<string, number[]> = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };
      const dir = dirs[e.key] || dirs[e.key.toLowerCase()];
      if (dir) { e.preventDefault(); move(dir[0], dir[1]); }
      if (e.code === 'KeyE' && game.current.status === 'playing') {
        e.preventDefault(); if (!e.repeat) web();
      }
      if (e.code === 'Space' && game.current.status === 'playing') {
        e.preventDefault(); jumpHeld.current = true; if (!e.repeat) jump();
      }
      if (e.code === 'KeyF' && !e.repeat) { e.preventDefault(); void toggleFullscreenRef.current(); }
      if (e.key === 'Escape') {
        e.preventDefault();
        pause();
      }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') jumpHeld.current = false; };
    const blur = () => { jumpHeld.current = false; if (game.current.status === 'playing') { game.current.status = 'paused'; sync(); } };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);
  const isGame = view.status !== 'ready';
  const nav = [
    { name: 'Start Game', icon: 'play', action: () => begin(), id: 'home' },
    { name: 'Game Manual', icon: 'book', action: () => { home(); setPage('manual'); }, id: 'manual' },
    { name: 'Level Selection', icon: 'grid', action: () => { home(); setPage('levels'); }, id: 'levels' },
    { name: 'Exit Game', icon: 'exit', action: () => { home(); setPage('exit'); }, id: 'exit' },
  ];
  const remaining = orbCount(view);
  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0c110f] font-sans text-[#eaf0e7]">
      <header className="flex min-h-22 items-center justify-between gap-4 border-b border-[#29312a] px-5 md:px-9">
        <a href="#" onClick={e => { e.preventDefault(); home(); }} className="flex items-center gap-3 focus-visible:ring-2 focus-visible:ring-lime-200">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#516944] bg-[#a8ce78]/10 text-[#b9e88e]"><Icon name="spider" className="h-8 w-8" /></div>
          <div><div className="font-display text-lg font-bold tracking-tight">SPIDER MAZE<span className="text-[#b9e88e]">.</span></div><div className="text-xs tracking-[.28em] text-[#aab6a8]">A D V E N T U R E</div></div>
        </a>
        <div className="flex items-center gap-5"><span className="hidden items-center gap-2 text-xs tracking-widest text-[#b4bfb2] md:flex"><span className="h-1.5 w-1.5 rounded-full bg-[#b9e88e]" /> A LITTLE SPIDER. A BIG ADVENTURE.</span><button aria-label={muted ? 'Enable sound' : 'Mute sound'} aria-pressed={!muted} onClick={() => setMuted(!muted)} className={`${button} flex min-w-11 items-center justify-center border border-[#354033] text-[#c9deb7]`}><Icon name="sound" />{muted && <span className="text-xs">Off</span>}</button></div>
      </header>
      <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[242px_minmax(0,1fr)]">
        <aside className="flex min-w-0 flex-col border-b border-[#29312a] p-5 lg:min-h-[calc(100vh-88px)] lg:border-r lg:border-b-0 lg:p-6">
          <p className="mb-5 hidden text-xs font-medium tracking-[.2em] text-[#9ca995] lg:block">YOUR ADVENTURE</p>
          <nav aria-label="Main menu" className="flex gap-2 overflow-x-auto lg:flex-col">
            {nav.map(item => <button key={item.id} onClick={item.action} className={`${button} flex shrink-0 items-center gap-3 px-3 text-left text-sm ${page === item.id ? 'bg-[#b9e88e] font-semibold text-[#15200f]' : 'text-[#b9c3b5] hover:bg-[#202a21]'}`}><Icon name={item.icon} />{item.name}{page === item.id && <span className="ml-auto hidden lg:block">↗</span>}</button>)}
          </nav>
          <div className="mt-auto hidden pt-20 lg:block">
            <div className="relative overflow-hidden rounded-xl border border-[#35422f] bg-gradient-to-br from-[#233120] to-[#151d16] p-4">
              <Icon name="spider" className="mb-4 h-9 w-9 text-[#b9e88e]" /><p className="font-display font-semibold">Small legs. Big courage.</p><p className="mt-2 text-sm leading-relaxed text-[#b1bda9]">Every great adventure starts with a single step. Or eight.</p>
              <div className="mt-5 flex gap-1">{Array.from({ length: 10 }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < unlocked - 1 ? 'bg-[#b9e88e]' : 'bg-[#3c4935]'}`} />)}</div><p className="mt-2 text-xs text-[#b5c0ad]">{unlocked - 1} / 10 levels explored</p>
            </div>
            <p className="mt-6 text-xs text-[#98a592]">Made for curious little explorers.</p><p className="mt-2 text-xs text-[#98a592]">v1.0 · Progress saved on this device</p>
          </div>
        </aside>
        <main className="min-w-0 px-4 py-7 md:px-8 lg:px-9">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div><p className="mb-2 text-xs font-medium tracking-[.21em] text-[#b9e88e]">INTO THE UNDERGROWTH</p><h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{page === 'manual' ? 'The field guide.' : page === 'levels' ? 'Choose your path.' : page === 'exit' ? 'Until next time.' : 'A web of adventure awaits.'}</h1><p className="mt-2 text-sm text-[#acb8a7]">Collect the light. Outsmart the shadows. Find your way home.</p></div>
            <span className="flex items-center gap-2 rounded-full border border-[#3b4934] bg-[#1b261a] px-3 py-2 text-xs text-[#c4dfaf]"><span className="h-1.5 w-1.5 rounded-full bg-[#b9e88e]" />{playerName ? `Explorer · ${playerName}` : 'New explorer'}</span>
          </div>
          {page === 'home' ? <>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_264px]">
              <section ref={gamePanel} aria-label="Spider Maze Adventure game" className={`${panel} min-w-0 ${expanded ? 'fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-hidden rounded-none border-0 bg-[#0b1516]' : 'overflow-hidden'}`}>
                <div className={`flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[#2b3532] bg-[#111c16] px-3 md:px-5 ${expanded ? 'py-1' : 'py-2'}`}>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-display text-sm font-semibold text-[#d9efc7]">SPIDER MAZE <span className="text-[#9dc87c]">/ {String(view.level).padStart(2, '0')}</span></span>
                    {playerName && <span className="text-sm font-medium text-[#d9efc7]">{playerName}</span>}
                    <span className="text-sm text-[#c7dcba]">Score {view.score} <span className="mx-2">·</span>{orbGoal - remaining}/{orbGoal} orbs <span className="mx-2">·</span>{view.lives} lives <span className="mx-2">·</span>{Math.ceil(view.time)}s</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {expanded && <button onClick={toggleAutoJump} disabled={view.status !== 'playing'} aria-pressed={autoJump} className={`${button} hidden border border-[#52663f] px-3 text-sm text-[#d0e9b6] [@media(pointer:fine)]:block`}>Auto-jump {autoJump ? 'ON' : 'OFF'}</button>}
                    <button onClick={pause} disabled={!isGame || ['over', 'complete', 'victory'].includes(view.status)} aria-label={view.status === 'paused' ? 'Resume game' : 'Pause game'} className={`${button} flex min-w-11 items-center justify-center border border-[#52663f] text-[#d0e9b6]`}><Icon name={view.status === 'paused' ? 'play' : 'pause'} /></button>
                    <button onClick={home} className={`${button} border border-[#52663f] px-3 text-sm text-[#d0e9b6]`}>Menu</button>
                    <button ref={fullscreenButton} onClick={() => void toggleFullscreen()} aria-pressed={nativeFullscreen} className={`${button} flex items-center gap-2 border border-[#52663f] px-3 text-sm text-[#d0e9b6]`}><Icon name="expand" />{nativeFullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
                  </div>
                </div>
                {fullscreenNote && <p role="status" className="px-4 py-1 text-sm text-[#d0e9b6]">{fullscreenNote}</p>}
                {!expanded && <div className="border-b border-[#2b3532] px-5 py-3"><h2 className="text-sm font-semibold">{names[view.level - 1]} · Level {view.level} of 10</h2></div>}
                <div ref={stage} className={`relative bg-[radial-gradient(ellipse_at_center,#14291f_0%,#09110f_80%)] ${expanded ? 'flex min-h-0 flex-1 items-center justify-center overflow-hidden p-0' : 'p-3 md:p-5'}`}>
                  <canvas ref={canvas} width={Math.round(side * dpr)} height={Math.round(side * dpr)} style={{ width: side, height: side }} aria-label={`Maze level ${view.level}. ${remaining} orbs remaining. Use arrow keys or WASD to move.`} className={`mx-auto block ${expanded ? 'rounded-none' : 'rounded-lg'}`} />
                  {view.status !== 'playing' && <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#08110e]/65 p-4 backdrop-blur-[3px]">
                    <section aria-label="Game status" className="w-full max-w-[340px] rounded-2xl border border-[#5c7349] bg-[#142019]/95 px-5 py-5 text-center shadow-2xl md:py-8">
                      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#65844e] bg-[#b9e88e]/10 text-[#c3ee9c]"><Icon name={view.status === 'complete' || view.status === 'victory' ? 'trophy' : 'spider'} className="h-9 w-9" /></div>
                      <p className="text-xs tracking-[.17em] text-[#b9e88e]">{view.status === 'ready' ? 'THE UNDERGROWTH IS CALLING' : view.status === 'paused' ? 'TAKE A LITTLE BREATHER' : 'YOUR ADVENTURE'}</p>
                      <h2 className="font-display mt-3 text-2xl font-semibold md:text-3xl">{view.status === 'ready' ? 'Ready, little spider?' : view.status === 'paused' ? 'Hanging tight.' : view.status === 'complete' ? 'Level complete!' : view.status === 'victory' ? 'You made it home!' : 'A brave adventure.'}</h2>
                      <p className="mt-3 text-sm leading-relaxed text-[#b7c5b0]">{view.status === 'ready' ? 'A maze of mystery. A trail of glowing orbs. And eight little legs to find the way.' : view.status === 'paused' ? 'Your maze will be right here when you’re ready.' : view.status === 'victory' ? `All 10 mazes conquered${playerName ? `, ${playerName}` : ''}! Final score: ${view.score.toLocaleString()}.` : `${view.status === 'over' ? 'Game over. ' : ''}Score: ${view.score.toLocaleString()} · Every step counts.`}</p>
                      <button onClick={() => view.status === 'paused' ? pause() : view.status === 'complete' ? start(view.level + 1, true) : view.status === 'ready' ? begin(selected) : start(1)} className={`${button} mt-5 flex w-full items-center justify-center gap-2 bg-[#b9e88e] px-4 font-semibold text-[#182411] hover:bg-[#cef5aa]`}><Icon name="play" />{view.status === 'ready' ? 'Let’s explore' : view.status === 'paused' ? 'Resume adventure' : view.status === 'complete' ? 'Next level' : 'Restart game'}<span className="ml-auto">→</span></button>
                      {view.status === 'ready' ? <p className="mt-4 text-xs text-[#b7c5b0]">WASD / ARROW KEYS TO MOVE</p> : <div className="mt-2 flex flex-wrap justify-center gap-2">{view.status === 'paused' && <button className={`${button} px-3 text-sm text-[#cad4c4]`} onClick={() => start(view.level)}>Restart level</button>}<button onClick={home} className={`${button} px-3 text-sm text-[#cad4c4]`}>Main menu</button></div>}
                    </section>
                  </div>}
                </div>
                {expanded && <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-[#2b3532] bg-[#151c19] p-2 [@media(pointer:fine)]:hidden">
                  <span className="mr-2 hidden text-sm text-[#b6c9aa]">WASD / arrows · Space to jump · E for webs</span>
                  {[{ x: -1, y: 0, label: 'Left', symbol: '←' }, { x: 0, y: -1, label: 'Up', symbol: '↑' }, { x: 0, y: 1, label: 'Down', symbol: '↓' }, { x: 1, y: 0, label: 'Right', symbol: '→' }].map(d => <button key={d.label} aria-label={`Move ${d.label.toLowerCase()}`} onPointerDown={e => { e.preventDefault(); move(d.x, d.y); }} className={`${button} min-w-11 touch-none border border-[#526046] bg-[#273222] px-3 text-lg`}>{d.symbol}</button>)}
                  <button onClick={jump} disabled={view.status !== 'playing' || view.jumpRemaining > 0} className={`${button} bg-[#b9e88e] px-4 text-sm font-semibold text-[#182411] disabled:bg-[#34452b] disabled:text-[#d0e9b6]`}>Jump</button>
                  <button onClick={web} disabled={view.status !== 'playing' || view.webCooldown > 0 || view.webs.size >= 3} className={`${button} border border-[#8bbbd2] bg-[#233d49] px-3 text-sm text-[#dcf3ff] disabled:cursor-default`}>{view.webs.size >= 3 ? '3/3 webs placed' : view.webCooldown > 0 ? `Web · ${(view.webCooldown / 1000).toFixed(1)}s` : 'Plant web · E'}</button>
                  <button onClick={toggleAutoJump} disabled={view.status !== 'playing'} aria-pressed={autoJump} className={`${button} border border-[#526046] px-3 text-sm text-[#d0e9b6]`}>Auto-jump {autoJump ? 'ON' : 'OFF'}</button>
                </div>}
                <div className={`flex shrink-0 flex-wrap justify-between gap-2 border-t border-[#2b3532] px-4 py-1 text-xs text-[#b3beac] ${expanded ? 'hidden' : ''}`}><span>Catch five orbs to unlock the exit · {view.webs.size}/3 webs planted</span><span>WASD / arrows · Space jump · E web · ESC pause</span></div>
              </section>
              <aside className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
                <section className={`${panel} border-[#567a8d] p-5`}>
                  <h3 className="flex items-center justify-between text-sm font-semibold text-[#c9e9fa]">Web shooter <kbd className="rounded border border-[#567a8d] px-2 py-1 text-xs">E</kbd></h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#bdd2dc]">Plant a web on your tile, or your landing tile while jumping. Enemies caught in it are harmless and stunned for 3 seconds.</p>
                  <button onClick={web} disabled={view.status !== 'playing' || view.webCooldown > 0 || view.webs.size >= 3} className={`${button} mt-4 w-full border border-[#8bbbd2] bg-[#233d49] px-4 text-sm font-semibold text-[#dcf3ff] disabled:cursor-default`}>
                    {view.webs.size >= 3 ? 'Web limit reached · 3/3' : view.webCooldown > 0 ? `Reloading · ${(view.webCooldown / 1000).toFixed(1)}s` : 'Plant web'}
                  </button>
                  <p className="mt-3 text-xs leading-relaxed text-[#b8ced8]">{view.webs.size} / 3 traps placed · 3s cooldown · A slot opens when a trap activates or expires after 15s.</p>
                </section>
                <section className={`${panel} border-[#47777b] p-5`}>
                  <p className="text-xs tracking-[.16em] text-[#a6e5ed]">CATCH THE LIGHT</p>
                  <div className="mt-3 flex items-baseline justify-between">
                    <h3 className="text-lg font-semibold">{orbGoal - remaining} / {orbGoal} caught</h3>
                    <span className="text-sm text-[#efb6a5]">{view.enemies.length} hunters</span>
                  </div>
                  <div className="my-4 flex gap-2" aria-label={`${orbGoal - remaining} of ${orbGoal} orbs caught`}>
                    {Array.from({ length: orbGoal }, (_, i) => <span key={i} className={`h-3 flex-1 rounded-full border ${i < orbGoal - remaining ? 'border-[#a6f2ff] bg-[#a6f2ff] shadow-[0_0_9px_#78cadb]' : 'border-[#567276] bg-[#213537]'}`} />)}
                  </div>
                  <p className="text-sm leading-relaxed text-[#bdd2cc]">Catch them before they vanish! Uncaught orbs reappear nearby after 1.3 seconds. Amber means an orb is about to disappear.</p>
                  <p className="mt-3 text-sm font-medium text-[#b8ebee]">{remaining ? `${view.orbs.filter(o => o.visible).length} visible · ${view.orbs.filter(o => !o.visible).length} reappearing` : 'Exit unlocked! Find the ↗ gate.'}</p>
                </section>
                <section className={`${panel} p-5`}>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#d4ecbf]">Jumping spider</h3>
                    <kbd className="rounded border border-[#495241] px-2 py-1 text-xs text-[#cbd6c0]">SPACE</kbd>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#b5c0ad]">Unlimited jumps! Hold Space to keep leaping, or enable Auto-jump. Choose a direction with an open landing tile.</p>
                  <button onClick={jump} disabled={view.status !== 'playing' || view.jumpRemaining > 0} aria-label="Jump two tiles in chosen direction" className={`${button} mt-4 w-full border border-[#779456] bg-[#b9e88e] px-4 text-sm font-semibold text-[#182411] disabled:cursor-default disabled:border-[#45533b] disabled:bg-[#283521] disabled:text-[#c4d2b9]`}>
                    {view.jumpRemaining > 0 ? 'Airborne!' : 'Jump ↑'}
                  </button>
                  <button onClick={toggleAutoJump} disabled={view.status !== 'playing'} aria-pressed={autoJump} className={`${button} mt-2 w-full border px-4 text-sm font-semibold disabled:cursor-default ${autoJump ? 'border-[#b9e88e] bg-[#34492a] text-[#daf5c4]' : 'border-[#526046] text-[#c4d2b9]'}`}>
                    Auto-jump: {autoJump ? 'ON · tap to stop' : 'OFF · tap to start'}
                  </button>
                  <p className="mt-2 text-xs text-[#adbaa4]">No cooldown · Safe while airborne</p>
                </section>
                <section className={`${panel} p-5`}><p className="text-xs tracking-[.16em] text-[#b2bea9]">YOUR EXPEDITION</p><div className="mt-5 flex items-start justify-between"><div><p className="text-sm text-[#b5c0ad]">Total score</p><p className="font-display mt-1 text-4xl font-semibold tracking-tight">{String(view.score).padStart(5, '0')}</p></div><Icon name="trophy" className="mt-2 h-6 w-6 text-[#dcc285]" /></div><div className="my-5 h-px bg-[#30392d]" /><div className="flex items-center justify-between text-sm"><span className="text-[#b5c0ad]">Lives left</span><span aria-label={`${view.lives} lives`} className="flex gap-1 text-[#e99e8e]">{Array.from({ length: view.lives }, (_, i) => <Icon key={i} name="heart" className="h-4 w-4" />)}</span></div><div className="mt-4 flex justify-between text-sm"><span className="text-[#b5c0ad]">Orbs remaining</span><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#e2e8af] shadow-[0_0_8px_#d7ec9a]" />{remaining}</span></div><div className="mt-4 flex justify-between text-sm"><span className="text-[#b5c0ad]">Time remaining</span><span className="font-mono">{Math.floor(view.time / 60)}:{String(Math.floor(view.time % 60)).padStart(2, '0')}</span></div></section>
                <section className={`${panel} p-5`}><h3 className="text-xs tracking-[.16em] text-[#b2bea9]">LITTLE HELPERS</h3><div className="mt-4 space-y-4">{[
                  { label: 'Golden Web', detail: '+250 bonus points', color: 'text-[#e8ca7b]', symbol: '✧', effect: 0 },
                  { label: 'Web Shield', detail: '8 seconds of protection', color: 'text-[#9acde9]', symbol: '♢', effect: view.shield },
                  { label: 'Speed Boost', detail: 'A little extra scurry', color: 'text-[#d4abe4]', symbol: 'ϟ', effect: view.speed },
                  { label: 'Spider Power', detail: 'Turn the tables', color: 'text-[#b9e88e]', symbol: '✳', effect: view.power },
                ].map(p => <div key={p.label} className="flex items-center gap-3"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-current/20 text-2xl ${p.color}`}>{p.symbol}</span><div><p className="text-sm font-medium">{p.label} {p.effect > 0 && <span className="text-[#b9e88e]">{Math.ceil(p.effect / 1000)}s</span>}</p><p className="mt-0.5 text-xs text-[#aebba5]">{p.detail}</p></div></div>)}</div><p className="mt-4 border-t border-[#30392d] pt-3 text-xs text-[#adbaa4]">Power-ups appear from level 5.</p></section>
                <section className="rounded-xl border border-[#425136] bg-[#20291b] p-4"><p className="text-sm font-medium text-[#d0e9b6]">✧ A thread of wisdom</p><p className="mt-2 text-sm leading-relaxed text-[#becbb3]">Keep moving, watch the corners, and never trust a quiet beetle.</p></section>
              </aside>
            </div>
            <div className="mt-5 grid gap-5 md:grid-cols-[1fr_auto]">
              <section className={`${panel} flex flex-wrap items-center justify-between gap-4 px-5 py-4`}><div className="flex items-center gap-3"><Icon name="grid" className="text-[#b9e88e]" /><div><h3 className="text-sm font-medium">Eight legs. Simple controls.</h3><p className="mt-1 text-xs text-[#b0bda7]">Use WASD or arrow keys to explore.</p></div></div><div className="flex gap-1">{['W', 'A', 'S', 'D'].map(k => <kbd key={k} className="flex h-8 w-8 items-center justify-center rounded border border-[#495241] bg-[#242c20] text-xs text-[#cbd6c0]">{k}</kbd>)}</div></section>
              <button onClick={() => { home(); setPage('manual'); }} className={`${button} flex items-center justify-center gap-3 border border-[#303b2d] px-5 text-sm text-[#c3cfba]`}><Icon name="book" /> First time here? Read the guide <Icon name="arrow" /></button>
            </div>
            <div className="mx-auto mt-5 grid w-44 grid-cols-3 gap-2 lg:hidden">{[{ x: 0, y: -1, t: '↑' }, { x: -1, y: 0, t: '←' }, { x: 0, y: 1, t: '↓' }, { x: 1, y: 0, t: '→' }].map((d, i) => <button key={d.t} aria-label={`Move ${['up', 'left', 'down', 'right'][i]}`} onPointerDown={e => { e.preventDefault(); move(d.x, d.y); }} className={`${button} touch-none border border-[#526046] bg-[#273222] text-xl ${i === 0 ? 'col-start-2' : i === 1 ? 'col-start-1' : ''}`}>{d.t}</button>)}</div>
          </> : <section className={`${panel} min-h-[560px] p-6 md:p-9`}>
            <button onClick={home} className={`${button} mb-5 inline-flex items-center gap-2 px-3 text-sm text-[#c2cdc3]`}><Icon name="back" /> Main menu</button>
            {page === 'manual' && <p className="mb-6 rounded-lg border border-[#52663f] bg-[#24321d] p-4 text-sm leading-relaxed text-[#d1e6be]"><strong>Unlimited spider jumps!</strong> Press Space or tap Jump to leap two tiles in your last chosen direction, with no cooldown. Hold Space for continuous jumping, or toggle Auto-jump on; release Space or turn the toggle off to stop repeating. Clear a wall or enemy, but land on an open tile. You cannot be hit while airborne; enemies at your landing tile are still dangerous. Skipped orbs must still be collected. Auto-jump resets when starting a level or returning to the menu.</p>}
            {page === 'manual' && <div className="max-w-3xl">
              <h2 className="font-display text-3xl font-semibold">A tiny explorer’s handbook</h2>
              <p className="mt-4 rounded-lg border border-[#567a8d] bg-[#233d49] p-4 text-sm leading-relaxed text-[#dcf3ff]">Start with three lives. Press E or tap Plant web to place a trap on your current tile (your landing tile when airborne). A grounded enemy touching it is harmless and cannot move or jump for 3 seconds. Wait 3 seconds between placements, with a maximum of three planted webs at once. At the limit, wait until one activates or expires after 15 seconds to free a slot. Enemies can jump over webs, but landing on one traps them.</p>
              <p className="mt-4 leading-relaxed text-[#bcc8b5]">Catch five glowing orbs while six jumping enemies chase you, then reach the ↗ exit. This applies to all ten levels. Orbs stay visible for roughly 8–15 seconds, turn amber just before disappearing, hide for 1.3 seconds, and reappear on reachable paths nearby. Hidden orbs cannot be caught and still count as remaining; caught orbs never respawn. Each catch earns 10 points; finishing earns 500 plus a time bonus.</p>
              <div className="mt-8 grid gap-8 md:grid-cols-2">
                <div>
                  <h3 className="mb-4 text-lg font-semibold text-[#c5e99e]">Find your feet</h3>
                  {['W / ↑ — Move up', 'A / ← — Move left', 'S / ↓ — Move down', 'D / → — Move right', 'ESC — Pause / resume'].map(t => <p key={t} className="mb-3 text-sm text-[#c6d1be]">{t}</p>)}
                  <p className="mt-5 text-sm leading-relaxed text-[#b5c3ac]">On mobile, use the directional buttons below the maze. Your spider keeps moving. Queue a turn before reaching a junction.</p>
                </div>
                <div>
                  <h3 className="mb-4 text-lg font-semibold text-[#c5e99e]">Know the undergrowth</h3>
                  {[
                    'Six enemies chase you on every level, from anywhere in the maze.',
                    'Red Ant — pursues you through the tunnels.',
                    'Blue Beetle — a faster pursuer. Black Scorpions join the six-hunter team from level 6.',
                    'All six hunters can jump two tiles. Watch their landing rings!',
                    'Golden Web — a rare 250-point treasure.',
                    'Shield / Speed / Power — 8-second advantages from level 5. Spider Power interrupts the chase and lets you defeat enemies for 200 points.',
                  ].map(t => <p key={t} className="mb-3 text-sm leading-relaxed text-[#c6d1be]">{t}</p>)}
                </div>
              </div>
              <p className="mt-7 rounded-lg bg-[#242e20] p-4 text-sm leading-relaxed text-[#c8d9ba]">Running out of time costs a life. Enemy contact costs a life unless protected. After a hit, enjoy a brief safety window. Finish all ten mazes to win. Completed levels unlock locally on this browser.</p>
            </div>}
            {page === 'levels' && <><h2 className="font-display text-2xl font-semibold">Ten mazes. One way home.</h2><p className="mt-2 text-sm text-[#b5c3ac]">Finish each level to discover the next. Replay any unlocked maze.</p><div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{names.map((n, i) => <button disabled={i + 1 > unlocked} onClick={() => begin(i + 1)} key={n} className={`${button} min-h-36 border border-[#3b4734] bg-[#202a1f] p-4 text-left hover:border-[#b9e88e] disabled:cursor-not-allowed disabled:bg-[#171e18]`}><span className="font-display text-3xl text-[#b9e88e]">{String(i + 1).padStart(2, '0')}</span><p className="mt-3 text-sm font-semibold">{n}</p><p className="mt-2 text-xs text-[#b3c2a9]">{i + 1 > unlocked ? 'Locked · finish prior level' : 'Explore →'}</p></button>)}</div></>}
            {page === 'exit' && <div className="mx-auto max-w-md py-16 text-center"><Icon name="spider" className="mx-auto h-20 w-20 text-[#b9e88e]" /><h2 className="font-display mt-6 text-3xl">Rest those eight little legs.</h2><p className="mt-4 leading-relaxed text-[#b5c3ac]">Your unlocked levels are saved on this device. You can close this tab, or return when the undergrowth calls.</p><button onClick={home} className={`${button} mt-7 bg-[#b9e88e] px-6 font-semibold text-[#182411]`}>Back to the adventure</button></div>}
          </section>}
          <footer className="mt-7 flex flex-wrap justify-between gap-2 text-xs text-[#98a68f]"><span>STAY CURIOUS. STAY A LITTLE CREEPY.</span><span>10 levels of tiny, eight-legged courage <span className="ml-2 text-[#b9e88e]">✧</span></span></footer>
        </main>
      </div>
      {askName !== null && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#050a08]/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="name-title">
        <div onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAskName(null); } }} className="w-full max-w-sm rounded-2xl border border-[#5c7349] bg-[#142019] p-6 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#65844e] bg-[#b9e88e]/10 text-[#c3ee9c]"><Icon name="spider" className="h-9 w-9" /></div>
          <p className="text-xs tracking-[.17em] text-[#b9e88e]">BEFORE YOU ENTER</p>
          <h2 id="name-title" className="font-display mt-2 text-2xl font-semibold">What’s your name, explorer?</h2>
          <input autoFocus value={nameDraft} onChange={e => setNameDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); confirmName(); } }} maxLength={16} placeholder="Enter your name" aria-label="Your name" className="mt-5 min-h-11 w-full rounded-lg border border-[#52663f] bg-[#0c110f] px-3 text-center text-[#eaf0e7] outline-none focus:ring-2 focus:ring-lime-200" />
          <button type="button" onClick={confirmName} disabled={!nameDraft.trim()} className={`${button} mt-4 flex w-full items-center justify-center gap-2 bg-[#b9e88e] px-4 font-semibold text-[#182411] hover:bg-[#cef5aa] disabled:cursor-not-allowed disabled:opacity-50`}><Icon name="play" />Start playing</button>
          <button type="button" onClick={() => setAskName(null)} className={`${button} mt-2 px-3 text-sm text-[#cad4c4]`}>Cancel</button>
        </div>
      </div>}
    </div>
  );
}
