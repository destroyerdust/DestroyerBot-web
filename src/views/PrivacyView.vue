<template>
  <LegalPage title="Privacy policy">
    <p>Effective <time datetime="2027-01-01">January 1, 2027</time></p>

    <p>
      This policy explains what the DestroyerBot Discord bot and this website do with your data.
      "We" means the maintainers of DestroyerBot. It does not cover copies of the bot that other
      people run. Our <RouterLink to="/terms">terms of service</RouterLink> also apply.
    </p>

    <h2>When you log in to the website</h2>
    <ul>
      <li>
        Discord gives us your user ID, username, avatar, email address and the list of servers you
        are in.
      </li>
      <li>
        Your profile, including your email address, and your Discord login token are kept in cookies
        in your browser. They last 7 days or until you log out. We do not save your email address in
        our database.
      </li>
      <li>
        We keep your server list in our database for about 10 minutes, so pages load faster. When
        you open a server's settings, we keep its channel list for the same time.
      </li>
      <li>
        We use cookies only to log you in. Vercel Analytics counts visits to the website, and our
        hosting logs record requests and errors.
      </li>
    </ul>

    <h2>When the bot is in your server</h2>
    <ul>
      <li>
        <strong>Messages.</strong> The bot can read messages in channels it has access to. If a
        server manager turns on message logging, the bot copies new, edited and deleted messages,
        with their authors, to a log channel in that server. We do not save message text in our
        database.
      </li>
      <li>
        <strong>Invites.</strong> The bot can post created and deleted invites to the same log
        channel, with the name of the person who made them.
      </li>
      <li>
        <strong>Server settings.</strong> We store each server's ID and its settings, such as
        channels, roles, command permissions and the welcome message.
      </li>
      <li>
        <strong>Roles.</strong> If a server gives roles automatically after a delay, we store the
        new member's user ID until the role is given. If it turns on role restore, we store the user
        ID and roles of members who leave.
      </li>
      <li>
        <strong>Leveling.</strong> If a server turns on leveling, we store each active member's user
        ID, XP, the time they last earned XP and the time they joined the server. When a manager
        changes a member's XP on this website, we also store their user ID until the bot has updated
        their roles. We do not store the text of their messages.
      </li>
      <li>
        <strong>Role menus.</strong> If a server uses menus where members pick their own roles, we
        store each menu with the user ID of the admin who created it. We do not save who picks a
        role in our database.
      </li>
      <li>
        <strong>Birthdays.</strong> If you save your birthday, or a server manager saves it for you,
        we store it with your user ID and your privacy choices, separately for each server. The
        birth year is optional. The bot posts your birthday in the server, and shows your age only
        if you turn that on. Other members can look up the date with <code>/birthday show</code> and
        <code>/birthday upcoming</code>, unless you hide it with <code>/birthday privacy</code>. If
        the server gives a birthday role, we store your user ID until the role is removed.
      </li>
      <li>
        <strong>Giveaways.</strong> If a server runs a giveaway, we store it with the user ID of its
        host. If you enter, we store your user ID and when you entered, until you leave the giveaway
        or it is deleted. If you win, we also store your user ID with the giveaway. The bot names
        the winners in the server, and can send them a direct message. The number of entries is
        public, but we do not show who entered.
      </li>
      <li>
        <strong>Live alerts.</strong> If a server follows streamers on Twitch, Kick or YouTube, we
        store the streamer's public name and account ID, and the title, category, preview image and
        times of their latest stream. The bot posts these in the server when the stream starts. We
        do not store who follows a streamer there or who watches.
      </li>
      <li>
        <strong>Tickets.</strong> If you open a ticket, we store its subject, its type, your user ID
        and your name. We also store who claimed, closed or reopened it, who was added or removed,
        and the reason for closing. The details you write and the messages stay in Discord. Staff of
        that server can read them there and on this website, which loads them from Discord and does
        not save them. If the server saves transcripts, the bot posts a file with all messages,
        their authors and links to attachments in a channel that the server's managers pick. When
        staff answer on this website, we count their replies with their user ID for a few minutes.
      </li>
      <li><strong>Archidekt decks.</strong> If you link decks, we store them with your user ID.</li>
      <li>
        <strong>Technical logs.</strong> To find and fix problems, the bot records events with user
        IDs or usernames. These include members joining and leaving servers, people joining, moving
        between and leaving voice channels, invites, and commands with some of the text typed into
        them, such as a weather location. Changes to online status can also be recorded while we
        look into a problem.
      </li>
    </ul>

    <h2>How long we keep it</h2>
    <ul>
      <li>
        Saved roles are deleted when the member gets them back, when the bot leaves the server, or
        after 90 days.
      </li>
      <li>
        XP is kept when a member leaves a server, so it is there if they return. It is deleted 30
        days after the bot leaves the server. A server manager can delete it at any time with
        <code>/xp reset</code> or on the Leaderboard page of the dashboard.
      </li>
      <li>
        Role menus are deleted when an admin deletes them, or 30 days after the bot leaves the
        server.
      </li>
      <li>
        Birthdays are deleted when you use <code>/birthday remove</code>, when a server manager
        removes them, or 30 days after you or the bot leave the server.
      </li>
      <li>
        Giveaways, their entries and their winners are deleted 30 days after the giveaway ends.
      </li>
      <li>
        What we store about a streamer is deleted when no server follows them any more. A server's
        live alert settings are deleted 30 days after the bot leaves. The record of each alert is
        deleted 7 days after the stream ends.
      </li>
      <li>
        What we store about a ticket is deleted 90 days after it closes, or 30 days after the bot
        leaves the server.
      </li>
      <li>Linked decks stay until you remove them with <code>/archidekt unlink</code>.</li>
      <li>
        Server settings stay after the bot leaves, so they are still there if it is added again.
        They are deleted if a server manager asks us.
      </li>
      <li>Technical logs have no fixed deletion date.</li>
      <li>
        Messages in a log channel, tickets and ticket transcripts are stored by Discord. The
        server's managers decide how long they stay.
      </li>
    </ul>

    <h2>Who else receives data</h2>
    <p>We do not sell your data or use it for advertising. These services receive some of it:</p>
    <ul>
      <li>Discord, which runs the platform the bot works on and handles your login.</li>
      <li>Vercel, which hosts this website and its analytics.</li>
      <li>
        Google Fonts and Discord's image servers. Your browser loads fonts, avatars, server icons
        and emoji from them, so they can see your IP address.
      </li>
      <li>
        Raider.IO, Archidekt, Blizzard, TCGdex, Pirate Weather and OpenStreetMap. When you use a
        lookup command, the bot sends them what you searched for. It does not send your Discord name
        or user ID.
      </li>
      <li>
        Twitch, Kick and YouTube. The bot sends them the names or account IDs of the streamers that
        servers follow, to see who is live. It sends nothing about servers or their members. For
        YouTube the bot uses YouTube API Services, and the
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer"
          >Google Privacy Policy</a
        >
        applies.
      </li>
    </ul>

    <h2>Your choices</h2>
    <ul>
      <li>Log out to delete the website's login cookies from your browser.</li>
      <li>
        Remove DestroyerBot under Authorized Apps in your Discord settings to end the website's
        access to your account.
      </li>
      <li>
        Ask your server's managers to turn off message logging or role restore. We cannot delete
        messages from their log channel for you.
      </li>
      <li>
        Ask us for a copy of your data, or to correct or delete it. The law where you live may give
        you other rights too.
      </li>
    </ul>

    <h2>Age limit</h2>
    <p>
      The bot and website are for people who meet Discord's minimum age for their country. If you
      think a younger child has used them, contact us and we will delete their data.
    </p>

    <h2>Changes to this policy</h2>
    <p>We may update this policy. When we do, we will change the date at the top of this page.</p>

    <h2>Contact</h2>
    <p>
      Open an issue in the
      <a
        href="https://github.com/destroyerdust/DestroyerBot-web/issues"
        target="_blank"
        rel="noopener noreferrer"
        >website repository</a
      >. Issues are public, so give only your Discord user ID or server ID and what you want us to
      do.
    </p>
  </LegalPage>
</template>

<script setup>
import LegalPage from '@/components/ui/LegalPage.vue'
</script>
