'use client'

import { useEffect, useRef } from 'react'

/** 首屏视频背景（固定，不轮播） */
export function HeroCanvas() {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    video.play().catch(() => {})
  }, [])

  return (
    <div className="hero-media" aria-hidden>
      <video ref={videoRef} autoPlay muted loop playsInline preload="metadata">
        <source src="/videos/bg3.mp4" type="video/mp4" />
      </video>
    </div>
  )
}
