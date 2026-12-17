"use client"

import { useEffect, useRef } from "react"

// Deslizar entre secciones (categorías del catálogo del POS) con:
//  · el dedo en pantallas táctiles (el scroll vertical sigue funcionando: `touch-action: pan-y`),
//  · el arrastre con clic del ratón,
//  · el gesto de dos dedos en el trackpad de laptops (rueda horizontal).
// Un deslizamiento hacia la izquierda avanza a la siguiente sección; hacia la derecha, a la anterior.

const DRAG_START = 10 // píxeles antes de decidir si el gesto es horizontal o vertical
const DRAG_TRIGGER = 70 // recorrido horizontal que cambia de sección
const WHEEL_TRIGGER = 90 // rueda horizontal acumulada que cambia de sección
const WHEEL_COOLDOWN = 450 // ms: ignora la inercia del trackpad tras un cambio

export function useSwipeTabs(onPrev: () => void, onNext: () => void, enabled = true) {
  const ref = useRef<HTMLDivElement>(null)
  const handlers = useRef({ onPrev, onNext })
  handlers.current = { onPrev, onNext }

  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return

    let start: { x: number; y: number; id: number; mouse: boolean } | null = null
    let mode: "h" | "v" | null = null
    let fired = false
    let suppressClick = false

    const reset = () => {
      start = null
      mode = null
    }

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, mouse: e.pointerType === "mouse" }
      mode = null
      fired = false
    }
    const onMove = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (!mode) {
        if (Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return
        mode = Math.abs(dx) > Math.abs(dy) * 1.4 ? "h" : "v"
      }
      if (mode !== "h" || fired) return
      if (Math.abs(dx) >= DRAG_TRIGGER) {
        fired = true
        suppressClick = true
        if (dx < 0) handlers.current.onNext()
        else handlers.current.onPrev()
      }
    }
    const onUp = () => {
      // Tras arrastrar, el clic que suelta el ratón no debe abrir el producto bajo el puntero.
      if (suppressClick) setTimeout(() => (suppressClick = false), 0)
      reset()
    }
    const onClickCapture = (e: MouseEvent) => {
      if (!suppressClick) return
      e.preventDefault()
      e.stopPropagation()
      suppressClick = false
    }
    // Evita arrastrar imágenes o seleccionar texto mientras se desliza con el ratón.
    const onDragStart = (e: Event) => e.preventDefault()

    // Trackpad: dos dedos hacia los lados generan rueda horizontal.
    let acc = 0
    let lockedUntil = 0
    let resetTimer: ReturnType<typeof setTimeout> | undefined
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2) return
      // Gesto horizontal: no dejar que el navegador lo use para «atrás/adelante».
      e.preventDefault()
      const now = Date.now()
      if (now < lockedUntil) {
        lockedUntil = now + 150 // la inercia alarga el bloqueo hasta que el gesto termina
        return
      }
      acc += e.deltaX
      clearTimeout(resetTimer)
      resetTimer = setTimeout(() => (acc = 0), 200)
      if (Math.abs(acc) >= WHEEL_TRIGGER) {
        if (acc > 0) handlers.current.onNext()
        else handlers.current.onPrev()
        acc = 0
        lockedUntil = now + WHEEL_COOLDOWN
      }
    }

    el.addEventListener("pointerdown", onDown)
    el.addEventListener("pointermove", onMove)
    el.addEventListener("pointerup", onUp)
    el.addEventListener("pointercancel", reset)
    el.addEventListener("click", onClickCapture, true)
    el.addEventListener("dragstart", onDragStart)
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => {
      el.removeEventListener("pointerdown", onDown)
      el.removeEventListener("pointermove", onMove)
      el.removeEventListener("pointerup", onUp)
      el.removeEventListener("pointercancel", reset)
      el.removeEventListener("click", onClickCapture, true)
      el.removeEventListener("dragstart", onDragStart)
      el.removeEventListener("wheel", onWheel)
      clearTimeout(resetTimer)
    }
  }, [enabled])

  return ref
}
