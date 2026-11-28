const duration = 225

export function cardZoom(element: Element, origin: HTMLElement | null, entering: boolean) {
  const layer = element as HTMLElement
  if (typeof layer.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return []
  const fade = layer.animate(entering ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], {
    duration, easing: 'ease-out', fill: 'both'
  })
  const portrait = layer.querySelector<HTMLElement>('.detail-portrait')
  if (!portrait || !origin?.isConnected) return [fade]
  const to = portrait.getBoundingClientRect()
  const from = origin.getBoundingClientRect()
  if (!to.width || !to.height || !from.width || !from.height) return [fade]
  const scaled = { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` }
  const normal = { transformOrigin: '0 0', transform: 'translate(0,0) scale(1)' }
  const ghost = portrait.cloneNode(true) as HTMLElement
  ghost.classList.add('detail-zoom-ghost')
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' })
  portrait.style.visibility = 'hidden'
  layer.append(ghost)
  const zoom = ghost.animate(entering ? [scaled, normal] : [normal, scaled], {
    duration, easing: entering ? 'cubic-bezier(.2,.72,.35,1)' : 'cubic-bezier(.4,0,.68,.38)', fill: 'both'
  })
  const cleanup = () => { ghost.remove(); portrait.style.visibility = '' }
  void zoom.finished.then(cleanup, cleanup)
  return [fade, zoom]
}
