<template>
  <header class="border-b border-line bg-deep">
    <div class="mx-auto flex h-14 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
      <RouterLink to="/" class="font-semibold">DestroyerBot</RouterLink>
    </div>
  </header>

  <main
    class="mx-auto max-w-3xl px-4 py-16 text-soft sm:px-6 [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-12 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:text-ink [&_li]:mt-2 [&_p]:mt-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5"
  >
    <h1 class="section-title text-ink">Terms of service</h1>
    <p>Effective <time datetime="2026-12-31">December 31, 2026</time></p>

    <p>
      These terms cover the DestroyerBot Discord bot and this website, including the dashboard.
      Together they are "the service". "We" means the maintainers of DestroyerBot. By adding the bot
      to a server, using its commands or logging in to the dashboard, you agree to these terms. If
      you do not agree, do not use the service.
    </p>

    <h2>Who can use the service</h2>
    <p>
      You need a Discord account, and you must meet Discord's minimum age for your country. You must
      also follow Discord's
      <a href="https://discord.com/terms" target="_blank" rel="noopener noreferrer"
        >Terms of Service</a
      >
      and
      <a href="https://discord.com/guidelines" target="_blank" rel="noopener noreferrer"
        >Community Guidelines</a
      >. We are not affiliated with or endorsed by Discord.
    </p>

    <h2>If you manage a server</h2>
    <p>
      The dashboard lets you change settings for servers where you have the Manage Server or
      Administrator permission. You are responsible for:
    </p>
    <ul>
      <li>The settings you choose and the roles you allow to use commands.</li>
      <li>
        Telling your members when message logging is on. The bot can copy new, edited and deleted
        messages, with their authors, to the log channel you pick.
      </li>
      <li>Who can read that log channel, and how long its messages stay there.</li>
    </ul>

    <h2>What you must not do</h2>
    <ul>
      <li>Use the service to break the law, harass people or collect their personal data.</li>
      <li>Try to reach servers, settings or accounts you have no permission to manage.</li>
      <li>Overload or disrupt the service, or get around its limits.</li>
      <li>Present the service as your own or as an official Discord product.</li>
    </ul>

    <h2>Data the service uses</h2>
    <ul>
      <li>
        When you log in, Discord gives us your user ID, username, avatar, email address and server
        list. Your profile and login token are kept in cookies in your browser for up to 7 days.
        Your server list is cached in our database for about 10 minutes.
      </li>
      <li>
        We store the settings of each server that uses the bot. They stay in our database after the
        bot is removed.
      </li>
      <li>
        If you save Archidekt decks with the bot, we store them with your Discord user ID. If a
        server turns on role restore, we store the roles of members who leave for up to 90 days.
      </li>
      <li>
        The bot's technical logs include server, channel, message and user IDs, and some usernames.
        The website uses Vercel Analytics to count visits.
      </li>
    </ul>
    <p>To ask for your data to be deleted, use the contact details below.</p>

    <h2>Other services</h2>
    <p>
      Some commands send what you type to other services to get an answer. Examples are Raider.IO,
      Archidekt, Blizzard, TCGdex, Pirate Weather and OpenStreetMap. We do not control those
      services or check that their answers are correct. Their own terms apply to them.
    </p>

    <h2>Source code</h2>
    <p>
      The bot's source code is available under the
      <a
        href="https://github.com/destroyerdust/DestroyerBot/blob/main/LICENSE"
        target="_blank"
        rel="noopener noreferrer"
        >MIT License</a
      >. That license covers copies of the code. These terms cover the service we run, and do not
      apply to a copy of the bot that someone else runs.
    </p>

    <h2>Changes and ending use</h2>
    <p>
      You can stop using the service at any time by removing the bot from your server and logging
      out of the dashboard. We may change, pause or shut down any part of the service. We may also
      block a user or server that breaks these terms.
    </p>

    <h2>No warranty</h2>
    <p>
      The service is provided "as is" and "as available", without warranties of any kind. We do not
      promise that it will always be online, that it will log every message or that its answers will
      be correct. Do not rely on it as your only moderation tool or your only record of events.
    </p>

    <h2>Limit of liability</h2>
    <p>
      To the extent the law allows, we are not liable for indirect or consequential losses, or for
      lost data, that result from using the service or being unable to use it. Nothing in these
      terms removes rights that the law does not let you give up.
    </p>

    <h2>Changes to these terms</h2>
    <p>
      We may update these terms. When we do, we will change the date at the top of this page. If you
      keep using the service after that date, the new terms apply to you.
    </p>

    <h2>Contact</h2>
    <p>
      Open an issue in the
      <a
        href="https://github.com/destroyerdust/DestroyerBot-web/issues"
        target="_blank"
        rel="noopener noreferrer"
        >website repository</a
      >. Issues are public, so do not include private information.
    </p>
  </main>

  <Footer />
</template>

<script setup>
import Footer from '@/components/home/Footer.vue'
</script>
