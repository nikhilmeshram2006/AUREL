import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { art, searchAll } from '../api';
import { matchesSearchQuery, stripScriptChars } from '../utils/studioCore';
import { useCatalog, usePlayer, usePlayerActions, usePlayerTime, useRouter, useSiteConfig } from '../store';
import { Close, Lyrics, Next, Pause, Play, Search } from './Icons';

export function TopBar({ onOpenMobileMenu }) {
  const { path, navigate } = useRouter();
  const catalog = useCatalog();
  const player = usePlayerActions();
  const siteConfig = useSiteConfig();
  const [q, setQ] = useState('');
  const deferredQ = useDeferredValue(q);
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState(null);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const on = (e) => !boxRef.current?.contains(e.target) && setOpen(false);
    window.addEventListener('mousedown', on);
    return () => window.removeEventListener('mousedown', on);
  }, []);

  useEffect(() => {
    const term = deferredQ.trim();
    if (term.length < 2) {
      setRemote(null);
      return;
    }
    const id = setTimeout(() => {
      searchAll(term).then(setRemote).catch(() => {});
    }, 220);
    return () => clearTimeout(id);
  }, [deferredQ]);

  const allSongs = useMemo(() => Object.values(catalog.songs), [catalog]);
  const allArtists = useMemo(() => Object.values(catalog.artists), [catalog]);

  const localSongs = useMemo(() => {
    const t = deferredQ.trim();
    if (!t) return [];
    const out = [];
    for (let i = 0; i < allSongs.length; i++) {
      const s = allSongs[i];
      if (matchesSearchQuery(s._q || `${s.title} ${s.artist} ${s.album} ${s.genre}`, t)) {
        out.push(s);
        if (out.length >= 6) break;
      }
    }
    return out;
  }, [deferredQ, allSongs]);

  const localArtists = useMemo(() => {
    const t = deferredQ.trim();
    if (!t) return [];
    const out = [];
    for (let i = 0; i < allArtists.length; i++) {
      const a = allArtists[i];
      if (matchesSearchQuery(a._q || a.name, t)) {
        out.push(a);
        if (out.length >= 5) break;
      }
    }
    return out;
  }, [deferredQ, allArtists]);

  const mergedArtists = useMemo(() => {
    const map = new Map();
    localArtists.forEach((a) => map.set(a.name.toLowerCase(), a));
    (remote?.artists || []).forEach((a) => {
      if (!map.has(a.name.toLowerCase())) map.set(a.name.toLowerCase(), a);
    });
    return [...map.values()].slice(0, 5);
  }, [localArtists, remote]);

  const mergedSongs = useMemo(() => {
    const map = new Map();
    localSongs.forEach((s) => map.set(`${s.title.toLowerCase()}|${s.artist.toLowerCase()}`, s));
    (remote?.songs || []).forEach((s) => {
      const k = `${s.title.toLowerCase()}|${s.artist.toLowerCase()}`;
      if (!map.has(k)) map.set(k, s);
    });
    return [...map.values()].slice(0, 6);
  }, [localSongs, remote]);

  const submit = (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    navigate(`/search/${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="top-search-bar" ref={boxRef}>
      <div className="top-left-cluster">
        <button className="mobile-menu-btn" onClick={onOpenMobileMenu} aria-label="Open menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <button className="top-logo-btn" onClick={() => navigate('/')} title="Go to Home">
          <img src={siteConfig?.logoUrl || 'logo.png'} alt={siteConfig?.siteName || 'AUREL'} decoding="async" />
          <span>{siteConfig?.siteName || 'AUREL'}</span>
        </button>
      </div>

      <div className="top-search-center">
        <form className={`top-search-form ${path.startsWith('/search') || open ? 'active' : ''}`} onSubmit={submit}>
          <Search size={16} />
          <input
            ref={inputRef}
            value={q}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQ(stripScriptChars(e.target.value, 120));
              setOpen(true);
            }}
            placeholder="Search songs, artists (SZA, YOASOBI, Indila…)"
            aria-label="Search AUREL"
          />
          {q ? (
            <button
              type="button"
              className="dock-clear"
              onClick={() => {
                setQ('');
                inputRef.current?.focus();
              }}
              aria-label="Clear"
            >
              <Close size={13} />
            </button>
          ) : (
            <button type="button" className="dock-go" onClick={() => navigate('/search')} title="Browse genres">
              Browse
            </button>
          )}
        </form>

        {open && q.trim() && (
          <div className="top-search-pop glass">
            {mergedArtists.length > 0 && (
              <div className="dp-sec">
                <div className="dp-label">Artists</div>
                {mergedArtists.map((a) => (
                  <div
                    key={a.id}
                    className="dp-row"
                    onClick={() => {
                      setOpen(false);
                      navigate(`/artist/${a.id}`);
                    }}
                  >
                    {a.image ? (
                      <img className="round" src={a.image} alt={a.name} loading="lazy" decoding="async" />
                    ) : (
                      <div className="dp-avatar-fallback">{(a.name || '?')[0]}</div>
                    )}
                    <div className="dp-meta">
                      <div className="t">{a.name}</div>
                      <div className="s">Artist · {a.genre || 'Music'}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="dp-sec">
              <div className="dp-label">Full-Length Songs</div>
              {mergedSongs.map((s) => (
                <div
                  key={s.id}
                  className="dp-row"
                  onClick={() => {
                    player.playSong(s, mergedSongs);
                    setOpen(false);
                  }}
                >
                  <img src={art(s.art, 120)} alt={s.title} loading="lazy" decoding="async" />
                  <div className="dp-meta">
                    <div className="t">
                      {s.title} {s.lyrics === 'synced' && <Lyrics size={11} />}
                    </div>
                    <div className="s">{s.artist}</div>
                  </div>
                  <Play size={15} />
                </div>
              ))}
            </div>
            <button className="dp-all" onClick={submit}>
              See all results for “{q}” →
            </button>
          </div>
        )}
      </div>

      <div className="top-bar-spacer" />
    </div>
  );
}

function MiniPlayer() {
  const player = usePlayer();
  const { t, d } = usePlayerTime();
  const song = player.current;
  const pillRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startT: 0, dy: 0, dragging: false });
  const justDraggedRef = useRef(false);
  if (!song) return null;
  const pct = d > 0 ? Math.min(100, (t / d) * 100) : 0;

  const begin = (x, y) => {
    dragRef.current = { active: true, startX: x, startY: y, startT: performance.now(), dy: 0, dragging: false };
  };

  const move = (x, y) => {
    const st = dragRef.current;
    if (!st.active) return;
    const dx = x - st.startX;
    const dy = y - st.startY;
    if (!st.dragging) {
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
        st.active = false;
        return;
      }
      if (dy < -6 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        st.dragging = true;
        pillRef.current?.classList.add('dragging');
      }
    }
    if (st.dragging) {
      const clamped = Math.max(-56, Math.min(0, dy));
      st.dy = clamped;
      if (pillRef.current) {
        pillRef.current.style.transform = `translate3d(0, ${clamped}px, 0)`;
      }
    }
  };

  const end = () => {
    const st = dragRef.current;
    if (!st.active) return;
    const wasDragging = st.dragging;
    const upDist = -st.dy;
    const dt = Math.max(1, performance.now() - st.startT);
    const vel = upDist / dt;
    st.active = false;
    st.dragging = false;
    st.dy = 0;
    if (pillRef.current) {
      pillRef.current.classList.remove('dragging');
      pillRef.current.style.transform = '';
    }
    if (wasDragging) {
      justDraggedRef.current = true;
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 260);
      if (upDist >= 34 || (upDist >= 18 && vel >= 0.35)) {
        player.setNowOpen(true);
      }
    }
  };

  return (
    <div
      ref={pillRef}
      className="mini-player glass"
      onClick={() => {
        if (!justDraggedRef.current) player.setNowOpen(true);
      }}
      onTouchStart={(e) => {
        if (e.touches.length !== 1 || e.target?.closest?.('.mp-btns')) return;
        begin(e.touches[0].clientX, e.touches[0].clientY);
      }}
      onTouchMove={(e) => {
        if (!dragRef.current.active || e.touches.length !== 1) return;
        move(e.touches[0].clientX, e.touches[0].clientY);
      }}
      onTouchEnd={end}
      onTouchCancel={end}
      onMouseDown={(e) => {
        if (e.button !== 0 || e.target?.closest?.('.mp-btns')) return;
        begin(e.clientX, e.clientY);
        const onMove = (ev) => move(ev.clientX, ev.clientY);
        const onUp = () => {
          end();
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      }}
    >
      <div className="mp-progress" style={{ width: `${pct}%` }} />
      <img className="mp-art" src={art(song.art, 160)} alt="" decoding="async" />
      <div className="mp-meta">
        <div className="mp-title">
          {song.title}
          {song.lyrics === 'synced' && <Lyrics size={12} />}
        </div>
        <div className="mp-sub">{song.artist}</div>
      </div>
      <div className="mp-btns" onClick={(e) => e.stopPropagation()}>
        <button className="mp-btn" onClick={player.toggle} aria-label={player.playing ? 'Pause' : 'Play'}>
          {player.playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <button className="mp-btn" onClick={player.next} aria-label="Next">
          <Next size={20} />
        </button>
      </div>
    </div>
  );
}

export default function BottomDock() {
  const player = usePlayer();
  if (!player.current) return null;

  return (
    <div className="dock-wrap">
      <MiniPlayer />
    </div>
  );
}
