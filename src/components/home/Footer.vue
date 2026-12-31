<template>
  <footer class="border-t border-line bg-deep" aria-label="Site footer">
    <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div class="flex flex-col gap-8 sm:flex-row sm:justify-between">
        <div>
          <p class="text-lg font-semibold">DestroyerBot</p>
          <p class="mt-2 text-sm text-soft">Logs, roles and raid lookups for Discord</p>
        </div>

        <nav class="flex flex-col gap-2 text-sm text-soft" aria-label="Footer">
          <a
            href="https://github.com/destroyerdust/DestroyerBot"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center gap-2 transition-colors hover:text-ink"
          >
            <AppIcon name="github" />
            Bot repository
          </a>
          <a
            href="https://github.com/destroyerdust/DestroyerBot-web"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center gap-2 transition-colors hover:text-ink"
          >
            <AppIcon name="github" />
            Website repository
          </a>
          <span class="flex items-center gap-2 text-faint">
            <AppIcon name="discord" />
            Discord invite coming soon
          </span>
        </nav>
      </div>

      <div
        class="mt-12 flex flex-col gap-2 border-t border-line pt-6 text-sm text-faint sm:flex-row sm:justify-between"
      >
        <p>&copy; {{ new Date().getFullYear() }} DestroyerBot. All rights reserved</p>
        <nav class="flex gap-4" aria-label="Legal">
          <RouterLink to="/terms" class="transition-colors hover:text-ink"
            >Terms of service</RouterLink
          >
          <RouterLink to="/privacy" class="transition-colors hover:text-ink"
            >Privacy policy</RouterLink
          >
        </nav>
        <p>Built with Vue, Vite and Tailwind</p>
      </div>
    </div>

    <Transition
      enter-active-class="transition-opacity duration-200"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-150"
      leave-to-class="opacity-0"
    >
      <button
        v-if="showBackToTop"
        @click="scrollToTop"
        class="btn btn-secondary fixed right-4 bottom-4 z-50 size-11 px-0 sm:right-8 sm:bottom-8"
        aria-label="Scroll to top"
      >
        <AppIcon name="arrow-up" />
      </button>
    </Transition>
  </footer>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Footer component
 * Repository links, credits, legal links and a back-to-top button
 */

const showBackToTop = ref(false)

const handleScroll = () => {
  showBackToTop.value = window.scrollY > 500
}

const scrollToTop = () => {
  window.scrollTo({ top: 0 })
}

onMounted(() => {
  window.addEventListener('scroll', handleScroll)
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
})
</script>
