import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles, Heart, ListMusic, Clock, Play, ChevronRight, Disc3, Radio,
} from "lucide-react";
import {
  recommendApi, userApi, playlistApi, playbackApi, qqApi,
  type QQHomePlaylist,
} from "../../api/client";
import type { Song, Playlist } from "../../types/ncm";

type Source = "netease" | "qq";

interface SourceTrack {
  song: Song;
  source: Source;
}

interface MergedPlaylist {
  key: string;
  id: string;
  name: string;
  coverUrl?: string;
  trackCount?: number;
  source: Source;
  kind: "liked" | "created" | "collected";
}

const SOURCE_LABEL: Record<Source, string> = { netease: "网易云", qq: "QQ" };

export default function MergedHome() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [daily, setDaily] = useState<Song[]>([]);
  const [liked, setLiked] = useState<Song[]>([]);
  const [history, setHistory] = useState<Song[]>([]);
  const [neteasePlaylists, setNeteasePlaylists] = useState<Playlist[]>([]);
  const [qqGuessYouLike, setQqGuessYouLike] = useState<Song[]>([]);
  const [qqLibrary, setQqLibrary] = useState<{
    liked?: QQHomePlaylist;
    created: QQHomePlaylist[];
    collected: QQHomePlaylist[];
  }>({ created: [], collected: [] });
  const [qqLoggedIn, setQqLoggedIn] = useState(false);
  const [neteaseLoggedIn, setNeteaseLoggedIn] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    Promise.allSettled([
      recommendApi.daily(),
      userApi.liked(),
      userApi.history(8),
      playlistApi.created(50),
      qqApi.home(),
    ]).then(([dailyResult, likedResult, historyResult, playlistResult, qqResult]) => {
      if (cancelled) return;
      if (dailyResult.status === "fulfilled") {
        setNeteaseLoggedIn(dailyResult.value.success !== false);
        setDaily(extractSongs(dailyResult.value.data));
      }
      if (likedResult.status === "fulfilled") setLiked(extractSongs(likedResult.value.data));
      if (historyResult.status === "fulfilled") setHistory(extractSongs(historyResult.value.data));
      if (playlistResult.status === "fulfilled") setNeteasePlaylists(extractPlaylists(playlistResult.value.data));
      if (qqResult.status === "fulfilled" && qqResult.value.success && qqResult.value.data) {
        const data = qqResult.value.data;
        setQqGuessYouLike(data.guessYouLike || []);
        setQqLibrary(data.library || { created: [], collected: [] });
        setQqLoggedIn(Boolean(data.account?.loggedIn));
      }
      setReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  const recommended = mergeRecommendations(daily, qqGuessYouLike);
  const mergedPlaylists = mergePlaylists(neteasePlaylists, qqLibrary);

  const openPlaylist = (playlist: MergedPlaylist) => {
    navigate(playlist.source === "qq"
      ? `/qq/playlist/${encodeURIComponent(playlist.id)}`
      : `/playlist/${playlist.id}`);
  };

  if (!ready) {
    return (
      <div className="flex items-center justify-center min-h-full">
        <div className="text-center space-y-5">
          <div className="relative mx-auto w-16 h-16">
            <div className="absolute inset-0 rounded-2xl bg-accent/20 animate-pulse" />
            <div className="absolute inset-2 rounded-xl bg-accent/40 animate-pulse" style={{ animationDelay: "0.15s" }} />
            <Radio className="relative w-8 h-8 text-accent m-auto mt-4 animate-spin" style={{ animationDuration: "3s" }} />
          </div>
          <p className="text-sm font-medium text-text-dim tracking-wide">正在聚合双源音乐...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-5 py-8 space-y-10">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-text flex items-center gap-2">
            <Radio className="w-5 h-5 text-accent" />
            音乐首页
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-accent/10 text-accent-dim border border-accent/20">
              双源聚合
            </span>
          </h1>
          <p className="text-xs text-text-dim mt-1">网易云音乐 + QQ 音乐，推荐、歌单和分析集中在一页</p>
        </div>
        <div className="flex gap-2">
          <SourceEntry label="网易云主页" source="netease" onClick={() => navigate("/source/netease")} />
          <SourceEntry label="QQ 音乐主页" source="qq" onClick={() => navigate("/source/qq")} />
        </div>
      </div>

      {/* 为你推荐 + 分析入口 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <section className="md:col-span-2 rounded-2xl bg-surface/80 border border-border/60 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/40">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent" />
              <h2 className="text-sm font-semibold text-text">为你推荐</h2>
              <span className="text-[11px] text-text-dim">{recommended.length} 首 · 双源混合</span>
            </div>
            {recommended.length > 0 && (
              <button
                onClick={() => playTracks(recommended.map((item) => item.song))}
                className="flex items-center gap-1.5 text-xs text-accent hover:text-accent-dim smooth"
              >
                <Play className="w-3.5 h-3.5 fill-current" />播放全部
              </button>
            )}
          </div>
          {recommended.length > 0 ? (
            <div className="divide-y divide-border/40">
              {recommended.slice(0, 10).map((item, index) => (
                <TrackRow
                  key={`${item.source}-${item.song.id}-${index}`}
                  item={item}
                  onClick={() => playTracks(recommended.slice(index).map((entry) => entry.song))}
                />
              ))}
            </div>
          ) : (
            <EmptyRow text={neteaseLoggedIn || qqLoggedIn ? "暂无推荐，稍后再来看看" : "登录网易云或 QQ 音乐后获取推荐"} />
          )}
        </section>

        <div className="space-y-5">
          <button
            onClick={() => navigate("/analyze?source=all")}
            className="group w-full text-left p-5 rounded-2xl bg-gradient-to-br from-accent/10 to-sky-500/5 border border-accent/20 hover:border-accent/40 transition-all"
          >
            <div className="w-10 h-10 rounded-xl bg-accent/15 flex items-center justify-center text-accent">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="mt-3 text-[15px] font-semibold text-text">双源歌单分析</h3>
            <p className="text-xs text-text-dim mt-1 leading-relaxed">
              同时选中网易云和 QQ 歌单，AI 分析品味并从两源推荐你可能喜欢的新歌
            </p>
            <span className="inline-flex items-center gap-1 mt-3 text-xs text-accent">
              开始分析 <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </button>

          <section className="rounded-2xl bg-surface/80 border border-border/60 overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border/40">
              <Clock className="w-3.5 h-3.5 text-text-dim" />
              <h2 className="text-xs font-semibold text-text">最近播放</h2>
            </div>
            {history.length > 0 ? (
              <div className="divide-y divide-border/30">
                {history.slice(0, 4).map((song, index) => (
                  <button
                    key={`${song.id}-${index}`}
                    onClick={() => playTracks([song])}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-accent/5 smooth"
                  >
                    <span className="flex-1 text-xs text-text truncate">{song.name}</span>
                    <span className="text-[11px] text-text-dim truncate max-w-[96px]">
                      {song.artists?.map((artist) => artist.name).join(" / ")}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="px-4 py-6 text-xs text-text-dim/60 text-center">播放歌曲后显示</p>
            )}
          </section>
        </div>
      </div>

      {/* 我的歌单 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-text-dim" />
            <h2 className="text-sm font-semibold text-text">我的歌单</h2>
            <span className="text-[11px] text-text-dim">{mergedPlaylists.length} 个 · 双源</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button onClick={() => navigate("/playlists")} className="text-text-dim hover:text-accent smooth">
              网易云歌单
            </button>
            <button onClick={() => navigate("/source/qq")} className="text-text-dim hover:text-accent smooth">
              QQ 歌单
            </button>
          </div>
        </div>
        {mergedPlaylists.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {mergedPlaylists.slice(0, 10).map((playlist) => (
              <button
                key={playlist.key}
                onClick={() => openPlaylist(playlist)}
                className="group text-left rounded-2xl bg-surface/80 border border-border/60 overflow-hidden hover:border-accent/40 transition-all"
              >
                <div className="relative aspect-square bg-surface-raised overflow-hidden flex items-center justify-center">
                  {playlist.coverUrl ? (
                    <img
                      src={playlist.coverUrl}
                      alt=""
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : playlist.kind === "liked" ? (
                    <Heart className="w-9 h-9 text-accent/60 fill-current" />
                  ) : (
                    <Disc3 className="w-9 h-9 text-text-dim/30" />
                  )}
                  <span className="absolute top-2 left-2">
                    <SourceBadge source={playlist.source} />
                  </span>
                </div>
                <div className="p-3">
                  <p className="text-xs font-medium text-text truncate">{playlist.name}</p>
                  <p className="text-[11px] text-text-dim mt-0.5">
                    {playlist.kind === "liked" ? "我喜欢" : playlist.kind === "collected" ? "收藏歌单" : "创建歌单"}
                    {playlist.trackCount ? ` · ${playlist.trackCount} 首` : ""}
                  </p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface/80 border border-border/60 py-10 text-center text-sm text-text-dim/60">
            暂无歌单，登录任一音源后显示
          </div>
        )}
        {mergedPlaylists.length > 10 && (
          <p className="text-[11px] text-text-dim/50 text-center">仅展示前 10 个，进入对应音源主页查看全部</p>
        )}
      </section>

      {/* 双源收藏概览 */}
      <div className="grid grid-cols-2 gap-4">
        <SourceStat
          source="netease"
          value={liked.length}
          label="网易云红心收藏"
          extra={daily.length > 0 ? `今日推荐 ${daily.length} 首` : undefined}
        />
        <SourceStat
          source="qq"
          value={qqGuessYouLike.length}
          label="QQ 猜你喜欢"
          extra={qqLoggedIn ? "已登录 QQ 音乐" : "未登录，仅公开内容"}
        />
      </div>

      {/* 我的喜欢 */}
      {liked.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-accent fill-current" />
              <h2 className="text-sm font-semibold text-text">我喜欢的音乐</h2>
            </div>
            <button onClick={() => navigate("/liked")} className="text-xs text-text-dim hover:text-accent smooth flex items-center gap-1">
              查看全部 <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="rounded-2xl bg-surface/80 border border-border/60 divide-y divide-border/40 overflow-hidden">
            {liked.slice(0, 5).map((song, index) => (
              <TrackRow
                key={`${song.id}-${index}`}
                item={{ song, source: "netease" }}
                onClick={() => playTracks(liked.slice(index))}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ================================================================ */

function SourceEntry({ label, source, onClick }: {
  label: string;
  source: Source;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface/80 border border-border/60 text-xs font-medium text-text-dim hover:text-text hover:border-accent/40 smooth"
    >
      <SourceDot source={source} />
      {label}
      <ChevronRight className="w-3 h-3" />
    </button>
  );
}

function SourceStat({ source, value, label, extra }: {
  source: Source;
  value: number;
  label: string;
  extra?: string;
}) {
  return (
    <div className="p-4 rounded-2xl bg-surface/80 border border-border/60">
      <div className="flex items-center gap-2">
        <SourceDot source={source} />
        <SourceBadge source={source} />
      </div>
      <p className="mt-2 text-2xl font-bold text-text tabular-nums">{value}</p>
      <p className="text-xs text-text-dim mt-0.5">{label}</p>
      {extra && <p className="text-[11px] text-text-dim/60 mt-1">{extra}</p>}
    </div>
  );
}

function SourceDot({ source }: { source: Source }) {
  return <span className={`w-2 h-2 rounded-full ${source === "qq" ? "bg-accent" : "bg-sky-400"}`} />;
}

function SourceBadge({ source }: { source: Source }) {
  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
        source === "qq"
          ? "bg-accent/10 text-accent-dim border-accent/25"
          : "bg-sky-500/10 text-sky-300 border-sky-500/25"
      }`}
    >
      {SOURCE_LABEL[source]}
    </span>
  );
}

function TrackRow({ item, onClick }: { item: SourceTrack; onClick: () => void }) {
  const { song, source } = item;
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-accent/5 smooth"
    >
      <div className="w-9 h-9 rounded-lg bg-surface-raised overflow-hidden flex-shrink-0 flex items-center justify-center">
        {song.album?.coverUrl ? (
          <img src={song.album.coverUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <Play className="w-3.5 h-3.5 text-text-dim/40" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-text truncate">{song.name}</p>
        <p className="text-xs text-text-dim truncate">{song.artists?.map((artist) => artist.name).join(" / ")}</p>
      </div>
      <SourceBadge source={source} />
      <Play className="w-3.5 h-3.5 text-text-dim/40" />
    </button>
  );
}

function EmptyRow({ text }: { text: string }) {
  return <p className="px-5 py-10 text-sm text-text-dim/60 text-center">{text}</p>;
}

/* ================================================================ */

function mergeRecommendations(daily: Song[], qqGuess: Song[]): SourceTrack[] {
  const seen = new Set<string>();
  const neteasePool: SourceTrack[] = [];
  const qqPool: SourceTrack[] = [];
  const push = (pool: SourceTrack[], song: Song, source: Source) => {
    const key = normalizeKey(song);
    if (seen.has(key)) return;
    seen.add(key);
    pool.push({ song, source });
  };
  for (const song of daily) push(neteasePool, song, "netease");
  for (const song of qqGuess) push(qqPool, song, "qq");

  const merged: SourceTrack[] = [];
  const maxLength = Math.max(neteasePool.length, qqPool.length);
  for (let i = 0; i < maxLength; i++) {
    if (neteasePool[i]) merged.push(neteasePool[i]);
    if (qqPool[i]) merged.push(qqPool[i]);
  }
  return merged;
}

function mergePlaylists(netease: Playlist[], qq: {
  liked?: QQHomePlaylist;
  created: QQHomePlaylist[];
  collected: QQHomePlaylist[];
}): MergedPlaylist[] {
  const merged: MergedPlaylist[] = [];
  const seen = new Set<string>();
  const add = (playlist: {
    id: string;
    name: string;
    coverUrl?: string;
    trackCount?: number;
  }, source: Source, kind: MergedPlaylist["kind"]) => {
    const key = `${source}:${playlist.id}`;
    if (!playlist.id || seen.has(key)) return;
    seen.add(key);
    merged.push({
      key,
      id: playlist.id,
      name: playlist.name,
      coverUrl: playlist.coverUrl,
      trackCount: playlist.trackCount,
      source,
      kind,
    });
  };

  if (qq.liked) add(qq.liked, "qq", "liked");
  for (const playlist of netease) add(playlist, "netease", "created");
  for (const playlist of qq.created) add(playlist, "qq", "created");
  for (const playlist of qq.collected) add(playlist, "qq", "collected");
  return merged;
}

function normalizeKey(song: Song): string {
  const artist = song.artists?.[0]?.name ?? "";
  return `${song.name}|${artist}`.toLowerCase().replace(/[\s\p{P}]/gu, "");
}

function playTracks(songs: Song[]) {
  playbackApi.playSongs(songs.map((song) => ({
    provider: song.provider ?? "netease",
    providerId: song.providerId,
    qqMid: song.qqMid,
    mediaMid: song.mediaMid,
    encryptedId: song.encryptedId,
    originalId: song.originalId,
    name: song.name,
    artist: song.artists?.map((artist) => artist.name).join(" / "),
    duration: song.duration,
  })));
}

/** Tolerant extraction — server payloads vary between NeteaseCloudMusicApi shapes. */
function extractSongs(data: unknown): Song[] {
  const d = data as Record<string, unknown> | undefined;
  if (!d) return [];
  const inner = d.data as Record<string, unknown> | undefined;
  if (inner && Array.isArray(inner.records)) return inner.records as Song[];
  if (Array.isArray(d.songs)) return d.songs as Song[];
  if (Array.isArray(d.data)) return d.data as Song[];
  if (Array.isArray(d)) return d as Song[];
  return [];
}

function extractPlaylists(data: unknown): Playlist[] {
  const d = data as Record<string, unknown> | undefined;
  if (!d) return [];
  const inner = d.data as Record<string, unknown> | undefined;
  if (inner && Array.isArray(inner.records)) {
    return (inner.records as Array<Record<string, unknown>>).map((raw) => ({
      id: String(raw.id ?? raw.originalId ?? ""),
      name: String(raw.name ?? ""),
      coverUrl: raw.coverImgUrl ? String(raw.coverImgUrl) : undefined,
      trackCount: raw.trackCount ? Number(raw.trackCount) : undefined,
    }));
  }
  if (Array.isArray(d.playlists)) return d.playlists as Playlist[];
  if (Array.isArray(d.data)) return d.data as Playlist[];
  if (Array.isArray(d)) return d as Playlist[];
  return [];
}
