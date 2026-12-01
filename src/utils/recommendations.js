export const SESSION_SEED = Math.floor(Math.random() * 0x7fffffff) || 1337;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle(list, seed = SESSION_SEED) {
  const arr = [...list];
  const rand = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function hexToVibe(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return [0.4, 0.35, 0.5];
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lum = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (lum > 0.5 ? 2 - max - min : max + min);
  const warmth = Math.max(0, Math.min(1, 0.5 + (r - b) * 0.5));
  return [lum, sat, warmth];
}

export function getRecommendedSongs(allSongs, lib, seed = SESSION_SEED, limit = 16) {
  if (!allSongs?.length) return { songs: [], subtitle: 'Fresh full-length picks tailored to your vibe' };

  const recent = lib?.recent || [];
  const liked = lib?.liked || [];
  const following = lib?.following || [];
  const playlists = lib?.playlists || [];
  const byGenreStat = lib?.stats?.byGenre || {};
  const byArtistStat = lib?.stats?.byArtist || {};

  const hasHistory =
    recent.length > 0 ||
    liked.length > 0 ||
    following.length > 0 ||
    Object.keys(byGenreStat).length > 0 ||
    playlists.some((p) => p.songs?.length > 0);

  if (!hasHistory) {
    const synced = seededShuffle(allSongs.filter((s) => s.lyrics === 'synced'), seed + 101);
    const local = seededShuffle(
      allSongs.filter((s) => s.lyrics !== 'synced' && (s.audio || '').startsWith('data/audio/')),
      seed + 202
    );
    const rest = seededShuffle(
      allSongs.filter((s) => s.lyrics !== 'synced' && !(s.audio || '').startsWith('data/audio/')),
      seed + 303
    );
    return {
      songs: [...synced.slice(0, 10), ...local.slice(0, 4), ...rest].slice(0, limit),
      subtitle: 'Fresh full-length picks tailored to your vibe',
    };
  }

  const genreW = {};
  const artistW = {};
  const langW = {};
  const artistNames = new Map();
  let vibeSum = [0, 0, 0];
  let vibeTotal = 0;

  const addSignal = (song, weight) => {
    if (!song) return;
    if (song.genre) genreW[song.genre] = (genreW[song.genre] || 0) + weight;
    if (song.artistId) {
      artistW[song.artistId] = (artistW[song.artistId] || 0) + weight;
      if (song.artist) artistNames.set(song.artistId, song.artist);
    }
    if (song.lang) langW[song.lang] = (langW[song.lang] || 0) + weight;
    const v = hexToVibe(song.colors?.[0]);
    vibeSum[0] += v[0] * weight;
    vibeSum[1] += v[1] * weight;
    vibeSum[2] += v[2] * weight;
    vibeTotal += weight;
  };

  recent.forEach((s, idx) => addSignal(s, Math.max(1.2, 4.2 - idx * 0.18)));
  liked.forEach((s) => addSignal(s, 3.2));
  playlists.forEach((p) => (p.songs || []).forEach((s) => addSignal(s, 2.2)));
  following.forEach((a) => {
    if (a?.id) {
      artistW[a.id] = (artistW[a.id] || 0) + 3.5;
      if (a.name) artistNames.set(a.id, a.name);
    }
  });
  Object.entries(byGenreStat).forEach(([g, secs]) => {
    if (secs > 0) genreW[g] = (genreW[g] || 0) + Math.min(5, secs / 180);
  });
  Object.entries(byArtistStat).forEach(([aid, info]) => {
    if (info?.s > 0) {
      artistW[aid] = (artistW[aid] || 0) + Math.min(5, info.s / 180);
      if (info.name) artistNames.set(aid, info.name);
    }
  });

  const userVibe = vibeTotal > 0 ? vibeSum.map((x) => x / vibeTotal) : [0.4, 0.4, 0.5];
  const maxGenre = Math.max(1, ...Object.values(genreW));
  const maxArtist = Math.max(1, ...Object.values(artistW));
  const maxLang = Math.max(1, ...Object.values(langW));
  const veryRecentIds = new Set(recent.slice(0, 3).map((s) => s.id));
  const rand = mulberry32(seed + 777);

  const scored = allSongs.map((s) => {
    const gScore = (genreW[s.genre] || 0) / maxGenre;
    const aScore = (artistW[s.artistId] || 0) / maxArtist;
    const lScore = (langW[s.lang] || 0) / maxLang;
    const sv = hexToVibe(s.colors?.[0]);
    const dist = Math.hypot(sv[0] - userVibe[0], sv[1] - userVibe[1], sv[2] - userVibe[2]);
    const vibeScore = Math.max(0, 1 - dist / 1.4);
    const syncBonus = s.lyrics === 'synced' ? 0.35 : 0;
    const localBonus = (s.audio || '').startsWith('data/audio/') ? 0.25 : 0;
    const recencyPenalty = veryRecentIds.has(s.id) ? -1.1 : 0;
    const jitter = rand() * 0.65;

    const total = gScore * 2.6 + aScore * 2.1 + lScore * 0.9 + vibeScore * 1.4 + syncBonus + localBonus + recencyPenalty + jitter;
    return { song: s, score: total };
  });

  scored.sort((a, b) => b.score - a.score);

  const topArtists = Object.entries(artistW)
    .sort((a, b) => b[1] - a[1])
    .map(([aid]) => artistNames.get(aid))
    .filter(Boolean)
    .slice(0, 2);

  const topGenre = Object.entries(genreW).sort((a, b) => b[1] - a[1])[0]?.[0];
  const genreLabel = topGenre ? topGenre.charAt(0).toUpperCase() + topGenre.slice(1) : '';
  const subtitle = topArtists.length
    ? `Inspired by ${topArtists.join(' & ')}${genreLabel ? ` · Your ${genreLabel} vibe` : ''}`
    : 'Fresh picks matching your listening history & vibe';

  return {
    songs: scored.slice(0, limit).map((x) => x.song),
    subtitle,
  };
}
