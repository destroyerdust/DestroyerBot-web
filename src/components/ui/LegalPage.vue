<template>
  <header class="border-b border-line bg-deep">
    <div class="mx-auto flex h-14 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
      <RouterLink to="/" class="font-semibold">DestroyerBot</RouterLink>
    </div>
  </header>

  <main
    class="mx-auto max-w-3xl px-4 py-16 text-soft sm:px-6 [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-12 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:text-ink [&_li]:mt-2 [&_p]:mt-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5"
  >
    <h1 class="section-title text-ink">{{ title }}</h1>
    <slot />
  </main>

  <Footer />
</template>

<script setup>
import Footer from '@/components/home/Footer.vue'

/**
 * LegalPage component
 * Header, text styles and footer shared by the terms and privacy pages
 */
defineProps({
  title: {
    type: String,
    required: true,
  },
})
</script>
