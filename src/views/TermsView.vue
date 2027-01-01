<template>
  <LegalPage title="Terms of service">
    <p>Effective <time datetime="2027-01-01">January 1, 2027</time></p>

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
      <li>Who answers and can read tickets, and who can read the channel for their transcripts.</li>
    </ul>

    <h2>What you must not do</h2>
    <ul>
      <li>Use the service to break the law, harass people or collect their personal data.</li>
      <li>Try to reach servers, settings or accounts you have no permission to manage.</li>
      <li>Overload or disrupt the service, or get around its limits.</li>
      <li>Present the service as your own or as an official Discord product.</li>
    </ul>

    <h2>Your data</h2>
    <p>
      Our <RouterLink to="/privacy">privacy policy</RouterLink> explains what data the service uses,
      how long we keep it and how to ask for it to be deleted.
    </p>

    <h2>Other services</h2>
    <p>
      Some commands send what you type to other services to get an answer. Examples are Raider.IO,
      Archidekt, Blizzard, TCGdex, Pirate Weather and OpenStreetMap. We do not control those
      services or check that their answers are correct. Their own terms apply to them.
    </p>
    <p>
      Live alerts get their information from Twitch, Kick and YouTube. The service uses YouTube API
      Services for this, so by using it you also agree to the
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer"
        >YouTube Terms of Service</a
      >.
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
  </LegalPage>
</template>

<script setup>
import LegalPage from '@/components/ui/LegalPage.vue'
</script>
