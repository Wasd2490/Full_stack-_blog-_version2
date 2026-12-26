'use client'

import { useEffect, useRef } from 'react'

/** 背景光斑与克制的鼠标光点；位于内容之下，尊重「减少动态效果」 */
export function VisualEffects() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let w = (canvas.width = window.innerWidth)
    let h = (canvas.height = window.innerHeight)
    const mouse = { x: w / 2, y: h / 2, smoothX: w / 2, smoothY: h / 2 }

    class Blob {
      x: number; y: number; radius: number; hue: number; speedX: number; speedY: number; phase: number
      constructor() {
        this.x = Math.random() * w
        this.y = Math.random() * h
        this.radius = 220 + Math.random() * 200
        this.hue = 320 + Math.random() * 30
        this.speedX = (Math.random() - 0.5) * 0.16
        this.speedY = (Math.random() - 0.5) * 0.16
        this.phase = Math.random() * Math.PI * 2
      }
      update(time: number) {
        this.x += Math.sin(time * 0.001 + this.phase) * 0.3 + this.speedX
        this.y += Math.cos(time * 0.001 + this.phase) * 0.3 + this.speedY
        if (this.x < -this.radius) this.x = w + this.radius
        if (this.x > w + this.radius) this.x = -this.radius
        if (this.y < -this.radius) this.y = h + this.radius
        if (this.y > h + this.radius) this.y = -this.radius
      }
      draw() {
        const grad = ctx!.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius)
        grad.addColorStop(0, `hsla(${this.hue}, 70%, 68%, 0.07)`)
        grad.addColorStop(1, 'transparent')
        ctx!.fillStyle = grad
        ctx!.fillRect(0, 0, w, h)
      }
    }

    const blobs = Array.from({ length: 3 }, () => new Blob())

    const onMouse = (e: MouseEvent) => { mouse.x = e.clientX; mouse.y = e.clientY }
    const onResize = () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight }

    window.addEventListener('mousemove', onMouse, { passive: true })
    window.addEventListener('resize', onResize)

    let animId: number
    const animate = (time: number) => {
      ctx.clearRect(0, 0, w, h)
      mouse.smoothX += (mouse.x - mouse.smoothX) * 0.1
      mouse.smoothY += (mouse.y - mouse.smoothY) * 0.1

      for (const blob of blobs) { blob.update(time); blob.draw() }

      const glow = ctx.createRadialGradient(mouse.smoothX, mouse.smoothY, 0, mouse.smoothX, mouse.smoothY, 26)
      glow.addColorStop(0, 'rgba(244, 114, 182, 0.22)')
      glow.addColorStop(1, 'transparent')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(mouse.smoothX, mouse.smoothY, 26, 0, Math.PI * 2)
      ctx.fill()

      animId = requestAnimationFrame(animate)
    }
    animate(0)

    return () => {
      window.removeEventListener('mousemove', onMouse)
      window.removeEventListener('resize', onResize)
      cancelAnimationFrame(animId)
    }
  }, [])

  return <canvas ref={canvasRef} className="visual-effects" aria-hidden />
}
