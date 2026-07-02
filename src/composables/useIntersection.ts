import { ref, watch, onUnmounted } from 'vue'
import type { Ref } from 'vue'

/**
 * Track if an element is in the viewport.
 * Used to pause JS-heavy calculations when off-screen.
 */
export function useIntersection(
  target: Ref<HTMLElement | null>,
  options: IntersectionObserverInit = {}
) {
  const isIntersecting = ref(false)
  let observer: IntersectionObserver | null = null

  function cleanup() {
    observer?.disconnect()
    observer = null
  }

  function observe(el: HTMLElement) {
    cleanup()
    observer = new IntersectionObserver(
      ([entry]) => {
        isIntersecting.value = entry.isIntersecting
      },
      { threshold: 0.1, ...options }
    )
    observer.observe(el)
  }

  const stopWatch = watch(
    target,
    (el) => {
      if (el) observe(el)
      else cleanup()
    },
    { immediate: true }
  )

  onUnmounted(() => {
    stopWatch()
    cleanup()
  })

  return { isIntersecting }
}
