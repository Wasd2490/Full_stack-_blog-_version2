'use client'

import { useState, useRef, useEffect, useCallback } from 'react'

const PLAYLIST = [
  { title: '无间渡', url: '/music/1.mp3' },
  { title: '你要的全拿走', url: '/music/2.mp3' },
  { title: '忘不掉的你', url: '/music/3.mp3' },
  { title: '把回忆拼好给你', url: '/music/4.mp3' },
]

/* 内联 SVG 图标，跟随 currentColor */
const IconPrev = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M7 6h2.2v12H7zM19 6l-9.5 6L19 18z" />
  </svg>
)
const IconNext = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M14.8 6H17v12h-2.2zM5 6l9.5 6L5 18z" />
  </svg>
)
const IconPlay = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
)
const IconPause = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" />
  </svg>
)
const IconList = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2.2" strokeLinecap="round" aria-hidden>
    <path d="M4 6.5h16M4 12h16M4 17.5h16" />
  </svg>
)
const IconMusic = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
  </svg>
)
const IconChevron = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2.2" strokeLinecap="round" aria-hidden>
    <path d="M6 9l6 6 6-6" />
  </svg>
)

const formatTime = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`
}

export function MusicPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null)
  const trackRef = useRef(0)
  const isPlayingRef = useRef(false)
  const [currentTrack, setCurrentTrack] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [showPlaylist, setShowPlaylist] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const updateProgress = () => {
      setProgress(audio.currentTime)
      setDuration(audio.duration || 0)
    }
    const onPlay = () => { isPlayingRef.current = true; setIsPlaying(true) }
    const onPause = () => { isPlayingRef.current = false; setIsPlaying(false) }
    // 播完自动下一曲：只改状态，真正的 load/play 交给下面监听 currentTrack 的 effect。
    // 旧实现在这里直接 audio.load()，此时 React 还没把 <audio src> 更新成新曲目，
    // 结果仍加载旧 src，自动连播/切歌经常失效。
    const onEnded = () => {
      const next = (trackRef.current + 1) % PLAYLIST.length
      trackRef.current = next
      isPlayingRef.current = true
      setCurrentTrack(next)
      setProgress(0)
    }

    audio.addEventListener('timeupdate', updateProgress)
    audio.addEventListener('loadedmetadata', updateProgress)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)
    return () => {
      audio.removeEventListener('timeupdate', updateProgress)
      audio.removeEventListener('loadedmetadata', updateProgress)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
    }
  }, [])

  // src 由 React 根据 currentTrack 渲染；commit 后 src 已是新曲目，再 load/play 才可靠
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.load()
    if (isPlayingRef.current) {
      audio.play().catch(() => {
        // 浏览器自动播放策略可能拒绝，同步 UI 避免显示"播放中"却没声音
        isPlayingRef.current = false
        setIsPlaying(false)
      })
    }
  }, [currentTrack])

  const loadTrack = useCallback((index: number, autoplay = isPlayingRef.current) => {
    trackRef.current = index
    isPlayingRef.current = autoplay
    setCurrentTrack(index)
    setProgress(0)
  }, [])

  const playNext = () => loadTrack((trackRef.current + 1) % PLAYLIST.length)
  const playPrev = () => loadTrack((trackRef.current - 1 + PLAYLIST.length) % PLAYLIST.length)

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) audio.pause()
    else audio.play().catch(() => { isPlayingRef.current = false; setIsPlaying(false) })
  }

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current
    if (!audio || !duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const percent = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    audio.currentTime = percent * duration
    setProgress(audio.currentTime)
  }

  return (
    <div className="music-player">
      {showPlaylist && !collapsed && (
        <div className="mp-playlist">
          <div className="mp-playlist-title">歌单 · {PLAYLIST.length} 首</div>
          {PLAYLIST.map((track, i) => (
            <button
              key={i}
              type="button"
              onClick={() => { loadTrack(i); setShowPlaylist(false) }}
              className={`mp-playlist-item ${i === currentTrack ? 'active' : ''}`}
            >
              <span className="mp-index">{String(i + 1).padStart(2, '0')}</span>
              <span>{track.title}</span>
              {i === currentTrack && <span className="mp-now">正在播放</span>}
            </button>
          ))}
        </div>
      )}

      {!collapsed && (
        <div className="mp-panel">
          <div className="mp-meta">
            <span className="mp-title">{PLAYLIST[currentTrack].title}</span>
            <span className="mp-time">{formatTime(progress)} / {formatTime(duration)}</span>
          </div>
          <div className="mp-progress" onClick={handleProgressClick} title="点击跳转播放进度" role="slider"
               aria-label="播放进度" aria-valuemin={0} aria-valuemax={Math.floor(duration) || 0} aria-valuenow={Math.floor(progress)} tabIndex={0}>
            <div className="mp-progress-fill" style={{ width: `${duration ? (progress / duration) * 100 : 0}%` }} />
          </div>
          <div className="mp-controls">
            <button type="button" className="mp-btn" onClick={playPrev} aria-label="上一曲" title="上一曲"><IconPrev /></button>
            <button type="button" className="mp-btn mp-btn-main" onClick={togglePlay}
                    aria-label={isPlaying ? '暂停' : '播放'} title={isPlaying ? '暂停' : '播放'}>
              {isPlaying ? <IconPause /> : <IconPlay />}
            </button>
            <button type="button" className="mp-btn" onClick={playNext} aria-label="下一曲" title="下一曲"><IconNext /></button>
            <button type="button" className={`mp-btn ${showPlaylist ? 'is-on' : ''}`}
                    onClick={() => setShowPlaylist(!showPlaylist)} aria-label="歌单" title="歌单"><IconList /></button>
          </div>
        </div>
      )}

      <button type="button" className="mp-toggle" onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? '展开音乐播放器' : '收起音乐播放器'} title={collapsed ? '展开播放器' : '收起播放器'}>
        {collapsed ? <IconMusic /> : <IconChevron />}
      </button>

      <audio ref={audioRef} src={PLAYLIST[currentTrack].url} preload="metadata" />
    </div>
  )
}
