<template>
  <section id="commands" class="border-t border-line">
    <div class="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <h2 class="section-title">Commands</h2>
      <p class="mt-4 text-soft tabular-nums">
        {{ totalCommands }} commands in {{ categories.length - 1 }} categories,
        {{ adminCommands }} of them need a permission
      </p>

      <div class="mt-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex flex-wrap gap-1" role="group" aria-label="Filter by category">
          <button
            v-for="category in categories"
            :key="category.id"
            @click="setActiveCategory(category.id)"
            :aria-pressed="activeCategory === category.id"
            :class="[
              'flex h-9 items-center gap-2 rounded-lg px-3 text-sm transition-colors',
              activeCategory === category.id
                ? 'bg-raised text-ink'
                : 'text-soft hover:bg-card hover:text-ink',
            ]"
          >
            {{ category.name }}
            <span
              :class="[
                'font-mono text-xs',
                activeCategory === category.id ? 'text-accent' : 'text-faint',
              ]"
              >{{ getCategoryCommandCount(category.id) }}</span
            >
          </button>
        </div>

        <div class="relative w-full lg:w-72">
          <AppIcon
            name="search"
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-soft"
          />
          <input
            ref="searchInput"
            v-model="searchQuery"
            type="text"
            placeholder="Search"
            aria-label="Search commands"
            class="field px-9"
          />
          <kbd
            class="pointer-events-none absolute top-1/2 right-2 flex size-5 -translate-y-1/2 items-center justify-center rounded border border-line font-mono text-xs text-soft"
            >/</kbd
          >
        </div>
      </div>

      <p class="sr-only" role="status">
        {{ searchQuery ? `${filteredCommands.length} commands found` : '' }}
      </p>

      <section v-for="group in commandGroups" :key="group.name" class="mt-10">
        <h3 class="text-sm font-medium">
          <span v-if="activeCategory === 'all'" class="mr-2 font-normal text-faint">{{
            group.category
          }}</span>
          {{ group.name }}
        </h3>
        <ul class="mt-3 border-b border-line">
          <li
            v-for="command in group.commands"
            :key="command.name"
            class="relative border-t border-line"
          >
            <details class="group">
              <summary
                class="grid cursor-pointer list-none grid-cols-[1rem_1fr] gap-x-3 gap-y-1 py-4 pr-12 transition-colors hover:bg-card lg:grid-cols-[1rem_14rem_1fr_15rem] lg:gap-x-4 [&::-webkit-details-marker]:hidden"
              >
                <AppIcon
                  name="chevron-right"
                  class="mt-1 text-faint transition-transform group-open:rotate-90"
                />
                <code class="font-mono text-sm leading-6">/{{ command.name }}</code>
                <span class="col-start-2 text-sm leading-6 text-soft lg:col-start-auto">{{
                  command.description
                }}</span>
                <span
                  v-if="command.permissions"
                  class="col-start-2 text-xs leading-6 text-faint lg:col-start-auto lg:text-right"
                  >{{ command.permissions }}</span
                >
              </summary>

              <div class="space-y-4 pr-12 pb-6 pl-7 text-sm lg:pl-68">
                <dl v-if="command.parameters?.length" class="space-y-2">
                  <div
                    v-for="param in command.parameters"
                    :key="param.name"
                    class="grid gap-x-4 sm:grid-cols-[9rem_1fr]"
                  >
                    <dt class="font-mono leading-6">{{ param.name }}</dt>
                    <dd class="leading-6 text-soft">
                      {{ param.description }}
                      <span v-if="param.required" class="text-accent">Required</span>
                    </dd>
                  </div>
                </dl>
                <div v-if="command.examples?.length">
                  <p class="text-xs text-faint">Examples</p>
                  <code
                    v-for="example in command.examples"
                    :key="example"
                    class="mt-1 block font-mono leading-6 break-words"
                    >{{ example }}</code
                  >
                </div>
              </div>
            </details>

            <button
              @click="copyCommand(command.name)"
              class="absolute top-3 right-1 flex size-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-ink"
              :aria-label="copiedCommand === command.name ? 'Copied' : `Copy /${command.name}`"
            >
              <AppIcon
                :name="copiedCommand === command.name ? 'check' : 'copy'"
                :class="copiedCommand === command.name && 'text-positive'"
              />
            </button>
          </li>
        </ul>
      </section>
      <p v-if="filteredCommands.length === 0" class="mt-10 border-t border-line py-12 text-soft">
        No commands match this search
      </p>

      <h3 class="mt-16 text-lg font-medium">Using commands</h3>
      <dl class="mt-6 grid gap-x-12 gap-y-6 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="[term, tip] in TIPS" :key="term">
          <dt class="font-medium">{{ term }}</dt>
          <dd class="mt-1 text-soft">{{ tip }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { COMMAND_CATEGORIES, COMMAND_DOCUMENTATION } from '@/data/documentation.js'
import { useDebounce } from '@/composables/useDebounce.js'
import { COPY_FEEDBACK_DURATION } from '@/utils/animations.js'
import AppIcon from '@/components/ui/AppIcon.vue'

/**
 * Documentation component
 * Comprehensive command documentation with search and category filtering
 * Features debounced search for better performance
 */

const TIPS = [
  ['Start with a slash', 'Type / in Discord and pick the command from the menu'],
  ['Permissions', 'Some commands need a specific role or server ownership'],
  ['Where they work', 'In servers, and in direct messages where that makes sense'],
  ['Help while typing', 'Discord shows what each command expects as you type it'],
]

const searchQuery = ref('')
const searchInput = ref(null)
const activeCategory = ref('all')
const copiedCommand = ref(null)

const categories = COMMAND_CATEGORIES
const commands = COMMAND_DOCUMENTATION

const setActiveCategory = categoryId => {
  activeCategory.value = categoryId
}

// Debounce search for better performance
const debouncedSearch = useDebounce(searchQuery, 300)

const filteredCommands = computed(() => {
  let filtered = commands

  // Filter by category
  if (activeCategory.value !== 'all') {
    filtered = filtered.filter(cmd => cmd.category === activeCategory.value)
  }

  // Filter by search query (debounced)
  if (debouncedSearch.value.trim()) {
    const query = debouncedSearch.value.toLowerCase()
    filtered = filtered.filter(
      cmd =>
        cmd.name.toLowerCase().includes(query) ||
        cmd.description.toLowerCase().includes(query) ||
        cmd.category.toLowerCase().includes(query) ||
        cmd.subcategory.toLowerCase().includes(query)
    )
  }

  return filtered
})

const commandGroups = computed(() => {
  const groups = []
  for (const command of filteredCommands.value) {
    if (groups.at(-1)?.name !== command.subcategory) {
      const category = categories.find(({ id }) => id === command.category).name
      groups.push({ name: command.subcategory, category, commands: [] })
    }
    groups.at(-1).commands.push(command)
  }
  return groups
})

const totalCommands = computed(() => commands.length)
const adminCommands = computed(() => commands.filter(cmd => cmd.permissions).length)

const getCategoryCommandCount = categoryId => {
  if (categoryId === 'all') return commands.length
  return commands.filter(cmd => cmd.category === categoryId).length
}

const copyCommand = async command => {
  try {
    await navigator.clipboard.writeText(`/${command}`)
    copiedCommand.value = command
    setTimeout(() => {
      copiedCommand.value = null
    }, COPY_FEEDBACK_DURATION)
  } catch (err) {
    console.error('Failed to copy:', err)
  }
}

// Keyboard shortcut to focus search (/)
const handleKeyPress = event => {
  const target = document.activeElement
  const isInputField =
    target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable
  if (event.key === '/' && !isInputField) {
    event.preventDefault()
    searchInput.value?.focus()
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeyPress)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeyPress)
})
</script>
