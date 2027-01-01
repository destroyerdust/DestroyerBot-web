<template>
  <div class="min-h-screen">
    <AppHeader :logging-out="loggingOut" @logout="handleLogout" />

    <main class="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
      <GuildHeader :guild-id="guildId" :guild="loading || error ? null : guild" />

      <!-- Loading State -->
      <p v-if="loading" role="status" class="py-12 text-sm text-soft">Loading server settings</p>

      <!-- Error State -->
      <div v-else-if="error" class="py-12" role="alert">
        <h1 class="flex items-center gap-3 text-xl font-medium">
          <AppIcon name="warning" class="size-5 text-negative" />
          {{ error }}
        </h1>
        <RouterLink to="/dashboard" class="btn btn-secondary mt-6">Back to servers</RouterLink>
      </div>

      <!-- Guild Settings Content -->
      <form v-else @submit.prevent="saveSettings">
        <SettingCard
          coming-soon
          title="Command prefix"
          description="The character that goes before a command"
        >
          <input
            v-model="settings.prefix"
            type="text"
            placeholder="!"
            aria-label="Command prefix (coming soon)"
            disabled
            class="field w-24 font-mono"
            maxlength="5"
          />
        </SettingCard>

        <SettingCard title="Welcome messages" description="Greet new members in a channel you pick">
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Send a welcome message</span>
            <ToggleSwitch v-model="settings.welcome.enabled" aria-label="Send a welcome message" />
          </div>
          <ChannelSelector
            v-model="settings.welcome.channelId"
            :channels="channels"
            label="Channel"
            :disabled="!settings.welcome.enabled"
          />
          <div class="space-y-2">
            <label for="welcome-message" class="block text-sm text-soft">Message</label>
            <textarea
              id="welcome-message"
              v-model="settings.welcome.message"
              :disabled="!settings.welcome.enabled"
              placeholder="Welcome {user} to {guild}"
              class="field"
              rows="3"
            ></textarea>
            <p class="text-xs text-faint">
              Fills in <code v-pre class="font-mono text-soft">{user}</code>,
              <code v-pre class="font-mono text-soft">{username}</code> and
              <code v-pre class="font-mono text-soft">{guild}</code>
            </p>
          </div>
        </SettingCard>

        <SettingCard title="Autorole" description="Give new members and bots roles when they join">
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Give roles automatically</span>
            <ToggleSwitch
              v-model="settings.autorole.enabled"
              aria-label="Give roles automatically"
            />
          </div>
          <p v-if="roleWarning" class="flex items-start gap-2 text-sm text-accent">
            <AppIcon name="warning" class="mt-0.5" />
            {{ roleWarning }}
          </p>
          <RoleSelector
            v-model="settings.autorole.roleIds"
            :roles="roles"
            label="Roles for new members"
          />
          <RoleSelector
            v-model="settings.autorole.botRoleIds"
            :roles="roles"
            label="Roles for new bots"
          />
          <div class="space-y-2">
            <label for="autorole-delay" class="block text-sm text-soft">Delay in minutes</label>
            <input
              id="autorole-delay"
              v-model.number="settings.autorole.delayMinutes"
              type="number"
              min="0"
              max="10080"
              step="1"
              required
              class="field w-32"
              aria-describedby="autorole-delay-help"
            />
            <p id="autorole-delay-help" class="text-xs text-faint">
              0 gives roles right away, 10080 is 7 days. Bots never wait
            </p>
          </div>
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Give returning members their old roles</span>
            <ToggleSwitch
              v-model="settings.autorole.restoreEnabled"
              aria-label="Give returning members their old roles"
            />
          </div>
          <p class="text-xs text-faint">
            Admin and moderation roles are never given back. Turning this off deletes the saved
            roles
          </p>
        </SettingCard>

        <SettingCard
          title="Leveling"
          description="Let members earn XP, levels and roles by chatting"
        >
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Give XP for messages</span>
            <ToggleSwitch v-model="settings.leveling.enabled" aria-label="Give XP for messages" />
          </div>
          <div class="grid gap-4 sm:grid-cols-3">
            <div class="space-y-2">
              <label for="leveling-xp-min" class="block text-sm text-soft">Minimum XP</label>
              <input
                id="leveling-xp-min"
                v-model.number="settings.leveling.xpMin"
                type="number"
                min="1"
                max="1000"
                step="1"
                required
                class="field"
                aria-describedby="leveling-xp-help"
              />
            </div>
            <div class="space-y-2">
              <label for="leveling-xp-max" class="block text-sm text-soft">Maximum XP</label>
              <input
                id="leveling-xp-max"
                v-model.number="settings.leveling.xpMax"
                type="number"
                min="1"
                max="1000"
                step="1"
                required
                class="field"
                aria-describedby="leveling-xp-help"
              />
            </div>
            <div class="space-y-2">
              <label for="leveling-cooldown" class="block text-sm text-soft"
                >Cooldown in seconds</label
              >
              <input
                id="leveling-cooldown"
                v-model.number="settings.leveling.cooldownSeconds"
                type="number"
                min="0"
                max="3600"
                step="1"
                required
                class="field"
                aria-describedby="leveling-xp-help"
              />
            </div>
          </div>
          <p id="leveling-xp-help" class="text-xs text-faint">
            A message gives a random amount from the minimum to the maximum. After that, the member
            earns nothing until the cooldown ends
          </p>
          <div class="space-y-2">
            <label for="leveling-announce-mode" class="block text-sm text-soft"
              >Level-up messages</label
            >
            <select
              id="leveling-announce-mode"
              v-model="settings.leveling.announceMode"
              class="field"
            >
              <option value="current">In the channel where the member is chatting</option>
              <option value="fixed">In one channel you pick</option>
              <option value="off">Off</option>
            </select>
          </div>
          <ChannelSelector
            v-if="settings.leveling.announceMode === 'fixed'"
            v-model="settings.leveling.announceChannelId"
            :channels="channels"
            label="Channel for level-up messages"
          />
          <div class="space-y-2">
            <label for="leveling-message" class="block text-sm text-soft">Level-up text</label>
            <textarea
              id="leveling-message"
              v-model="settings.leveling.message"
              placeholder="{user} reached level {level}!"
              maxlength="2000"
              required
              class="field"
              rows="3"
              aria-describedby="leveling-message-help"
            ></textarea>
            <p id="leveling-message-help" class="text-xs text-faint">
              Fills in <code v-pre class="font-mono text-soft">{user}</code>,
              <code v-pre class="font-mono text-soft">{username}</code>,
              <code v-pre class="font-mono text-soft">{guild}</code> and
              <code v-pre class="font-mono text-soft">{level}</code>
            </p>
          </div>
          <p
            v-for="warning in [channelWarning, roleWarning].filter(Boolean)"
            :key="warning"
            class="flex items-start gap-2 text-sm text-accent"
          >
            <AppIcon name="warning" class="mt-0.5" />
            {{ warning }}
          </p>
          <RoleSelector
            v-model="settings.leveling.excludedChannelIds"
            :roles="channels"
            any
            noun="channel"
            :max="25"
            label="Channels that earn no XP"
          />
          <RoleSelector
            v-model="settings.leveling.excludedRoleIds"
            :roles="roles"
            any
            :max="25"
            label="Roles that earn no XP"
          />
          <RewardSelector v-model="settings.leveling.rewards" :roles="roles" />
          <div class="space-y-2">
            <label for="leveling-reward-mode" class="block text-sm text-soft"
              >When a member earns a new reward role</label
            >
            <select id="leveling-reward-mode" v-model="settings.leveling.rewardMode" class="field">
              <option value="keepAll">Keep the earlier ones</option>
              <option value="highestOnly">Keep only the highest one</option>
            </select>
          </div>
          <div class="space-y-2">
            <label for="leveling-max-level" class="block text-sm text-soft"
              >Highest level managers can give</label
            >
            <input
              id="leveling-max-level"
              v-model.number="settings.leveling.maxLevel"
              type="number"
              min="1"
              max="838"
              step="1"
              required
              class="field sm:w-40"
              aria-describedby="leveling-max-level-help"
            />
            <p id="leveling-max-level-help" class="text-xs text-faint">
              Limits level changes on the Leaderboard page and with
              <code class="font-mono text-soft">/xp</code>. Members can pass it by earning XP
            </p>
          </div>
        </SettingCard>

        <SettingCard title="Birthdays" description="Congratulate members on their birthday">
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Post birthdays</span>
            <ToggleSwitch v-model="settings.birthday.enabled" aria-label="Post birthdays" />
          </div>
          <p class="text-xs text-faint">
            Members save their own date with
            <code class="font-mono text-soft">/birthday set</code> in Discord
          </p>
          <ChannelSelector
            v-model="settings.birthday.channelId"
            :channels="channels"
            label="Channel for birthday posts"
            :warning="channelWarning"
          />
          <div class="space-y-2">
            <label for="birthday-message" class="block text-sm text-soft">Birthday message</label>
            <textarea
              id="birthday-message"
              v-model="settings.birthday.message"
              placeholder="Happy birthday {users}!"
              maxlength="1000"
              required
              class="field"
              rows="3"
              aria-describedby="birthday-message-help"
            ></textarea>
            <p id="birthday-message-help" class="text-xs text-faint">
              Fills in <code v-pre class="font-mono text-soft">{users}</code> and
              <code v-pre class="font-mono text-soft">{guild}</code>. Birthdays on the same day
              share one post
            </p>
          </div>
          <div class="space-y-2">
            <p id="birthday-preview" class="text-sm text-soft">Preview</p>
            <p
              role="group"
              aria-labelledby="birthday-preview"
              class="rounded-lg border border-line bg-card p-4 text-sm wrap-anywhere whitespace-pre-wrap"
            >
              {{ previewBirthday(settings.birthday, guild.name) }}
            </p>
          </div>
          <div class="grid gap-4 sm:grid-cols-[8rem_1fr]">
            <div class="space-y-2">
              <label for="birthday-hour" class="block text-sm text-soft">Time</label>
              <select
                id="birthday-hour"
                v-model="settings.birthday.hour"
                class="field"
                aria-describedby="birthday-time-help"
              >
                <option v-for="(_, hour) in 24" :key="hour" :value="hour">
                  {{ String(hour).padStart(2, '0') }}:00
                </option>
              </select>
            </div>
            <div class="space-y-2">
              <label for="birthday-timezone" class="block text-sm text-soft">Timezone</label>
              <select
                id="birthday-timezone"
                v-model="settings.birthday.timezone"
                class="field"
                aria-describedby="birthday-time-help"
              >
                <option v-for="name in timezones" :key="name" :value="name">{{ name }}</option>
              </select>
            </div>
          </div>
          <p id="birthday-time-help" class="text-xs text-faint">
            If this time has already passed when you turn birthdays on, today's birthdays are posted
            right away
          </p>
          <p v-if="roleWarning" class="flex items-start gap-2 text-sm text-accent">
            <AppIcon name="warning" class="mt-0.5" />
            {{ roleWarning }}
          </p>
          <RoleSelector
            :model-value="settings.birthday.roleId ? [settings.birthday.roleId] : []"
            :roles="roles"
            :max="1"
            label="Role for 24 hours"
            @update:model-value="([roleId = null]) => (settings.birthday.roleId = roleId)"
          />
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Show the age of members who allow it</span>
            <ToggleSwitch
              v-model="settings.birthday.showAge"
              aria-label="Show the age of members who allow it"
            />
          </div>
        </SettingCard>

        <SettingCard title="Giveaway settings" description="Who can run giveaways in Discord">
          <p v-if="roleWarning" class="flex items-start gap-2 text-sm text-accent">
            <AppIcon name="warning" class="mt-0.5" />
            {{ roleWarning }}
          </p>
          <RoleSelector
            v-model="settings.giveaway.hostRoleIds"
            :roles="roles"
            any
            :max="25"
            label="Roles that can run giveaways"
          />
          <p class="text-xs text-faint">
            These roles can use <code class="font-mono text-soft">/giveaway</code> in Discord, but
            not this page. Members with Manage Server can use both
          </p>
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Also send winners a direct message</span>
            <ToggleSwitch
              v-model="settings.giveaway.dmWinners"
              aria-label="Also send winners a direct message"
            />
          </div>
        </SettingCard>

        <SettingCard
          title="Live alerts"
          description="Tell members when a streamer goes live on Twitch, Kick or YouTube"
        >
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Post live alerts</span>
            <ToggleSwitch v-model="settings.live.enabled" aria-label="Post live alerts" />
          </div>
          <ChannelSelector
            v-model="settings.live.channelId"
            :channels="channels"
            label="Channel for live alerts"
            :warning="channelWarning"
          />
          <div class="space-y-2">
            <label for="live-message" class="block text-sm text-soft">Alert message</label>
            <textarea
              id="live-message"
              v-model="settings.live.message"
              placeholder="{streamer} is live on {platform}!"
              maxlength="1000"
              required
              class="field"
              rows="3"
              aria-describedby="live-message-help"
            ></textarea>
            <p id="live-message-help" class="text-xs text-faint">
              Fills in <code v-pre class="font-mono text-soft">{streamer}</code>,
              <code v-pre class="font-mono text-soft">{title}</code>,
              <code v-pre class="font-mono text-soft">{game}</code>,
              <code v-pre class="font-mono text-soft">{platform}</code> and
              <code v-pre class="font-mono text-soft">{url}</code>
            </p>
          </div>
          <!-- The other role warnings are about giving out roles, and the bot only pings this one -->
          <p
            v-if="roleWarning && roles.length === 0"
            class="flex items-start gap-2 text-sm text-accent"
          >
            <AppIcon name="warning" class="mt-0.5" />
            {{ roleWarning }}
          </p>
          <RoleSelector
            :model-value="settings.live.roleId ? [settings.live.roleId] : []"
            :roles="roles"
            any
            :max="1"
            label="Role to ping"
            @update:model-value="([roleId = null]) => (settings.live.roleId = roleId)"
          />
          <div class="space-y-2">
            <label for="live-on-end" class="block text-sm text-soft">When the stream ends</label>
            <select id="live-on-end" v-model="settings.live.onEnd" class="field">
              <option value="edit">Change the alert to say it ended</option>
              <option value="delete">Delete the alert</option>
            </select>
          </div>
          <LiveStreamers
            ref="liveStreamers"
            v-model="settings.live.streamers"
            :guild-id="guildId"
            :roles="roles"
            :channels="channels"
          />
        </SettingCard>

        <SettingCard
          title="Tickets"
          description="Members open a private ticket, and staff answer it in Discord or on the Tickets page"
        >
          <!-- The other role warnings are about giving out roles -->
          <p
            v-if="roleWarning && roles.length === 0"
            class="flex items-start gap-2 text-sm text-accent"
          >
            <AppIcon name="warning" class="mt-0.5" />
            {{ roleWarning }}
          </p>
          <TicketTypes v-model="settings.tickets.types" :roles="roles" />
          <ChannelSelector
            v-model="settings.tickets.panelChannelId"
            :channels="channels"
            label="Channel for the panel"
            :warning="channelWarning"
          />
          <p class="text-xs text-faint">
            The panel is the message members click to open a ticket. Tickets become private threads
            in this channel. Anyone who can manage threads there can also see every ticket, so check
            who can
          </p>
          <div class="space-y-2">
            <label for="ticket-panel-title" class="block text-sm text-soft">Panel title</label>
            <input
              id="ticket-panel-title"
              v-model="settings.tickets.panelTitle"
              type="text"
              maxlength="100"
              required
              class="field"
            />
          </div>
          <div class="space-y-2">
            <label for="ticket-panel-description" class="block text-sm text-soft">Panel text</label>
            <textarea
              id="ticket-panel-description"
              v-model="settings.tickets.panelDescription"
              maxlength="2000"
              rows="3"
              class="field"
            ></textarea>
          </div>
          <TicketPanel
            ref="ticketPanel"
            :guild-id="guildId"
            :channels="channels"
            :unsaved="hasUnsavedTickets"
          />
          <ChannelSelector
            v-model="settings.tickets.transcriptChannelId"
            :channels="channels"
            label="Channel for transcripts"
            :warning="channelWarning"
          />
          <p class="text-xs text-faint">
            The bot saves every message of a closed ticket there, so pick a private staff channel.
            Without a channel, nothing is saved
          </p>
          <div class="space-y-2">
            <label for="ticket-limit" class="block text-sm text-soft"
              >Open tickets per member</label
            >
            <input
              id="ticket-limit"
              v-model.number="settings.tickets.maxOpenPerMember"
              type="number"
              min="1"
              max="5"
              step="1"
              required
              class="field w-32"
            />
          </div>
          <div class="space-y-2">
            <label for="ticket-auto-close" class="block text-sm text-soft"
              >Close after days without a message</label
            >
            <input
              id="ticket-auto-close"
              v-model.number="settings.tickets.autoCloseDays"
              type="number"
              min="0"
              max="30"
              step="1"
              required
              class="field w-32"
              aria-describedby="ticket-auto-close-help"
            />
            <p id="ticket-auto-close-help" class="text-xs text-faint">
              0 keeps tickets open. The member gets a warning 24 hours before, or 12 hours if you
              pick 1 day
            </p>
          </div>
        </SettingCard>

        <!-- The bot ignores these, so they show as off whatever is stored -->
        <SettingCard coming-soon title="Auto-moderation" description="What to filter out of chat">
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm text-soft">Profanity</span>
            <ToggleSwitch
              :model-value="false"
              disabled
              aria-label="Filter profanity (coming soon)"
            />
          </div>
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm text-soft">Spam</span>
            <ToggleSwitch :model-value="false" disabled aria-label="Filter spam (coming soon)" />
          </div>
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm text-soft">Links</span>
            <ToggleSwitch :model-value="false" disabled aria-label="Filter links (coming soon)" />
          </div>
        </SettingCard>

        <SettingCard title="Logging" description="Keep a record of activity in one channel">
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Log activity</span>
            <ToggleSwitch v-model="settings.logs.enabled" aria-label="Log activity" />
          </div>
          <p
            v-if="!settings.logs.enabled && settings.logs.channelId"
            class="text-sm text-soft"
            role="status"
          >
            Saving will clear the channel, which stops the bot from logging
          </p>
          <ChannelSelector
            v-model="settings.logs.channelId"
            :channels="channels"
            label="Channel"
            :disabled="!settings.logs.enabled"
            :warning="channelWarning"
          />
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">New messages</span>
            <ToggleSwitch
              v-model="settings.logs.messageCreate"
              :disabled="!settings.logs.enabled"
              aria-label="Log new messages"
            />
          </div>
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm">Deleted messages</span>
            <ToggleSwitch
              v-model="settings.logs.messageDelete"
              :disabled="!settings.logs.enabled"
              aria-label="Log deleted messages"
            />
          </div>
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm text-soft"
              >Members joining and leaving
              <span class="ml-2 text-xs text-faint">Coming soon</span></span
            >
            <ToggleSwitch
              v-model="settings.logMembers"
              :disabled="true"
              aria-label="Log members joining and leaving (coming soon)"
            />
          </div>
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm text-soft"
              >Moderation actions <span class="ml-2 text-xs text-faint">Coming soon</span></span
            >
            <ToggleSwitch
              v-model="settings.logModeration"
              :disabled="true"
              aria-label="Log moderation actions (coming soon)"
            />
          </div>
        </SettingCard>

        <div class="sticky bottom-0 flex items-center gap-4 border-t border-line bg-page py-4">
          <button type="submit" class="btn btn-primary">Save settings</button>
          <p class="text-sm text-faint">Saves every section above</p>
        </div>
      </form>

      <RoleMenus
        v-if="!loading && !error"
        ref="roleMenus"
        :guild-id="guildId"
        :roles="roles"
        :channels="channels"
        :role-warning="roleWarning"
        :channel-warning="channelWarning"
      />

      <Giveaways
        v-if="!loading && !error"
        ref="giveaways"
        :guild-id="guildId"
        :roles="roles"
        :channels="allChannels"
        :role-warning="roleWarning"
        :channel-warning="channelWarning"
      />
    </main>
  </div>
</template>

<script setup>
/**
 * GuildSettings component
 * Comprehensive guild configuration interface for DestroyerBot
 * Manages welcome messages, logging, and other per-guild settings
 */
import { computed, ref, onBeforeUnmount, onMounted } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { useAuth } from '@/composables/useAuth.js'
import { useNotification } from '@/composables/useNotification.js'
import { previewBirthday } from '@/utils/birthdayPreview.js'
import { changedFields } from '@/utils/changedFields.js'
import AppHeader from '@/components/ui/AppHeader.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import GuildHeader from '@/components/ui/GuildHeader.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import ChannelSelector from '@/components/ui/ChannelSelector.vue'
import RoleSelector from '@/components/ui/RoleSelector.vue'
import RewardSelector from '@/components/ui/RewardSelector.vue'
import Giveaways from '@/components/ui/Giveaways.vue'
import LiveStreamers from '@/components/ui/LiveStreamers.vue'
import RoleMenus from '@/components/ui/RoleMenus.vue'
import SettingCard from '@/components/ui/SettingCard.vue'
import TicketPanel from '@/components/ui/TicketPanel.vue'
import TicketTypes from '@/components/ui/TicketTypes.vue'

const route = useRoute()

// Use auth composable for logout
const { logout } = useAuth()

// Use notification composable
const { showNotification } = useNotification()

// Guild state
const guildId = route.params.id
const guild = ref({})
const loading = ref(true)
const error = ref(null)
const loggingOut = ref(false)

/**
 * Guild settings object structure
 * @typedef {Object} GuildSettings
 * @property {string} prefix - Command prefix for this guild (not yet used by the bot)
 * @property {boolean} welcomeEnabled - @deprecated Use welcome.enabled instead
 * @property {string} welcomeMessage - @deprecated Use welcome.message instead
 * @property {Object} welcome - Welcome message configuration
 * @property {boolean} welcome.enabled - Whether welcome messages are enabled
 * @property {string|null} welcome.channelId - Discord channel ID for welcome messages
 * @property {string} welcome.message - Welcome message template (supports {user}, {username} and {guild} placeholders)
 * @property {boolean} filterProfanity - Enable automatic profanity filtering (not yet implemented)
 * @property {boolean} antiSpam - Enable anti-spam protection (not yet implemented)
 * @property {boolean} linkFilter - Enable link filtering (not yet implemented)
 * @property {boolean} logDeletes - @deprecated Use logs.messageDelete instead
 * @property {boolean} logMembers - Whether to log member joins/leaves (not yet implemented)
 * @property {boolean} logModeration - Whether to log moderation actions (not yet implemented)
 * @property {Object} logs - Logging configuration
 * @property {boolean} logs.enabled - Whether a log channel is set. Saving false clears it
 * @property {string|null} logs.channelId - Discord channel ID for logs
 * @property {boolean} logs.messageCreate - Whether to log message creation events
 * @property {boolean} logs.messageDelete - Whether to log message deletion events
 * @property {Object} autorole - Roles given out when someone joins
 * @property {boolean} autorole.enabled - Whether roles are given out
 * @property {string[]} autorole.roleIds - Roles for new members, up to 5
 * @property {string[]} autorole.botRoleIds - Roles for new bots, up to 5
 * @property {number} autorole.delayMinutes - Minutes before members get their roles
 * @property {boolean} autorole.restoreEnabled - Whether returning members get their old roles
 * @property {Object} leveling - XP, levels and reward roles. models/GuildSettings.js describes each field
 * @property {Object} birthday - Birthday posts and role. models/GuildSettings.js describes each field
 * @property {Object} giveaway - Who runs giveaways and how winners hear. models/GuildSettings.js describes each field
 * @property {Object} live - Alerts for streamers that go live. models/GuildSettings.js describes each field
 * @property {Object} tickets - How members open tickets and who answers. models/GuildSettings.js describes each field
 */

// Guild settings state
const settings = ref({
  prefix: '!',
  welcomeEnabled: false,
  welcomeMessage: '',
  welcome: {
    enabled: false,
    channelId: null,
    message: 'Welcome to the server!',
  },
  filterProfanity: false,
  antiSpam: false,
  linkFilter: false,
  logDeletes: false,
  logMembers: false,
  logModeration: false,
  logs: {
    enabled: false,
    channelId: null,
    messageCreate: true,
    messageDelete: true,
  },
  autorole: {
    enabled: false,
    roleIds: [],
    botRoleIds: [],
    delayMinutes: 0,
    restoreEnabled: false,
  },
  leveling: {
    enabled: false,
    xpMin: 15,
    xpMax: 25,
    cooldownSeconds: 60,
    announceMode: 'current',
    announceChannelId: null,
    message: '',
    excludedChannelIds: [],
    excludedRoleIds: [],
    rewards: [],
    rewardMode: 'keepAll',
    maxLevel: 500,
  },
  birthday: {
    enabled: false,
    channelId: null,
    message: '',
    hour: 9,
    timezone: 'America/New_York',
    roleId: null,
    showAge: true,
  },
  giveaway: {
    hostRoleIds: [],
    dmWinners: false,
  },
  live: {
    enabled: false,
    channelId: null,
    message: '',
    roleId: null,
    onEnd: 'edit',
    streamers: [],
  },
  tickets: {
    types: [],
    panelChannelId: null,
    panelTitle: '',
    panelDescription: '',
    transcriptChannelId: null,
    maxOpenPerMember: 1,
    autoCloseDays: 7,
  },
})

// Browsers name some timezones differently, so the stored name can be missing from their list
const timezones = ref([])

// A copy of the settings from when they were last loaded or saved, or null before that
let savedSettings = null

const applySettings = loaded => {
  settings.value = { ...settings.value, ...loaded }
  // structuredClone does not accept Vue's reactive objects
  savedSettings = JSON.parse(JSON.stringify(settings.value))
  const { timezone } = savedSettings.birthday
  timezones.value = [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', timezone])].sort()
}

const roleMenus = ref(null)
const giveaways = ref(null)
const liveStreamers = ref(null)
const ticketPanel = ref(null)

const hasUnsavedChanges = () =>
  Boolean(roleMenus.value?.isDirty || giveaways.value?.isDirty) ||
  (savedSettings !== null && Object.keys(changedFields(savedSettings, settings.value)).length > 0)

// savedSettings is not reactive, but it only changes together with settings
const hasUnsavedTickets = computed(
  () => Object.keys(changedFields(savedSettings.tickets, settings.value.tickets)).length > 0
)

onBeforeRouteLeave(() => !hasUnsavedChanges() || confirm('Discard your unsaved changes?'))

// Covers what the router doesn't see: reloading, closing the tab and logging out
const warnBeforeUnload = event => {
  if (hasUnsavedChanges()) event.preventDefault()
}

// Channel selection state
const allChannels = ref([])
// The bot uses announcement channels only for giveaways
const channels = computed(() => allChannels.value.filter(channel => !channel.isAnnouncement))
const channelWarning = ref('')

// Role selection state
const roles = ref([])
const roleWarning = ref('')

const fetchGuildSettings = async () => {
  loading.value = true
  error.value = null

  try {
    const response = await fetch(`/api/guilds/${guildId}`, {
      credentials: 'include',
    })

    if (response.ok) {
      const data = await response.json()
      guild.value = data.guild
      applySettings(data.settings)
    } else {
      error.value = 'Could not load the settings for this server'
    }
  } catch (err) {
    console.error('Error fetching guild settings:', err)
    error.value = 'Could not load the settings for this server'
  } finally {
    loading.value = false
  }
}

const fetchGuildChannels = async () => {
  try {
    const response = await fetch(`/api/guilds/${guildId}/channels`, {
      credentials: 'include',
    })

    if (response.ok) {
      const data = await response.json()
      allChannels.value = data.channels
      if (data.warning) {
        channelWarning.value = data.warning
        console.warn('Channel fetch warning:', data.warning)
      }
    } else if (response.status === 429) {
      console.warn('Rate limited by Discord API')
      channelWarning.value = 'Rate limited by Discord. Please wait a moment and refresh the page.'
    } else {
      console.error('Failed to fetch channels')
      channelWarning.value = 'Failed to fetch channels'
    }
  } catch (err) {
    console.error('Error fetching guild channels:', err)
    channelWarning.value = 'An error occurred while fetching channels'
  }
}

const fetchGuildRoles = async () => {
  try {
    const response = await fetch(`/api/guilds/${guildId}/roles`, {
      credentials: 'include',
    })
    if (!response.ok) throw new Error(`Status ${response.status}`)

    const data = await response.json()
    roles.value = data.roles
    roleWarning.value = data.warning ?? ''
  } catch (err) {
    console.error('Error fetching guild roles:', err)
    roleWarning.value = 'Could not load the roles'
  }
}

const saveSettings = async () => {
  const autorole = { ...settings.value.autorole }
  // Sending false deletes the saved roles, so an old tab must not send a value nobody changed in it
  if (autorole.restoreEnabled === savedSettings.autorole.restoreEnabled)
    delete autorole.restoreEnabled
  const leveling = changedFields(savedSettings.leveling, settings.value.leveling)
  const birthday = changedFields(savedSettings.birthday, settings.value.birthday)
  const giveaway = changedFields(savedSettings.giveaway, settings.value.giveaway)
  const live = changedFields(savedSettings.live, settings.value.live)
  const tickets = changedFields(savedSettings.tickets, settings.value.tickets)
  // The server refuses the types if they changed in Discord after this page loaded them
  if (tickets.types) tickets.savedTypes = savedSettings.tickets.types

  try {
    const response = await fetch(`/api/guilds/${guildId}/settings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        ...settings.value,
        autorole,
        leveling,
        birthday,
        giveaway,
        live,
        tickets,
      }),
    })

    if (response.ok) {
      const data = await response.json()
      applySettings(data.settings)
      showNotification('Settings saved', 'success')
      liveStreamers.value?.load()
      ticketPanel.value?.load()
    } else {
      // These explain what to change. Other errors are not meant for users
      const explained = [400, 409, 502].includes(response.status)
      const { error: reason } = explained ? await response.json().catch(() => ({})) : {}
      showNotification(reason ?? 'Could not save settings', 'error')
    }
  } catch (err) {
    console.error('Error saving settings:', err)
    showNotification('An error occurred while saving settings', 'error')
  }
}

/**
 * Handle logout with proper error handling
 * Disables UI while logout is in progress and only redirects on success
 */
const handleLogout = async () => {
  loggingOut.value = true

  try {
    await logout()
    // Only redirect on successful logout
    // The logout function should handle the redirect, but we can add a fallback
  } catch (err) {
    console.error('Logout failed:', err)
    showNotification(err?.message || 'Failed to logout. Please try again.', 'error')
  } finally {
    loggingOut.value = false
  }
}

onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))

onMounted(async () => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  await fetchGuildSettings()
  await Promise.all([fetchGuildChannels(), fetchGuildRoles()])
})
</script>
