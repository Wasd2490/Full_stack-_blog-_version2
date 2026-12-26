'use client'

import { useEffect, useRef, useState } from 'react'

/** 全站视频背景：3 → 2 → 1 轮播；尊重系统「减少动态效果」设置 */
export function GlobalVideoBg() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [currentVideo, setCurrentVideo] = useState(0)
  const [enabled, setEnabled] = useState(true)

  const videos = ['/videos/bg3.mp4', '/videos/bg2.mp4', '/videos/bg1.mp4']

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setEnabled(!mq.matches)
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !enabled) return
    video.play().catch(() => {})
  }, [currentVideo, enabled])

  if (!enabled) return null

  return (
    <div className="video-bg" aria-hidden>
      <video
        key={currentVideo}
        ref={videoRef}
        autoPlay
        muted
        loop={false}
        playsInline
        onEnded={() => setCurrentVideo((prev) => (prev + 1) % videos.length)}
      >
        <source src={videos[currentVideo]} type="video/mp4" />
      </video>
    </div>
  )
}
