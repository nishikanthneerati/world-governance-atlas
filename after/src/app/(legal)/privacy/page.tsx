import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy</h1>
      <p>
        This page describes how the AFTER application handles your data. The operator of this deployment must review it
        with their own legal adviser and add their company details, contact address and lawful bases before launch.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>Account: your email address or phone number, and a password that is stored only as a hash by the sign-in provider.</li>
        <li>Profile: the name, date of birth, gender, city, photos, prompts, interests and intentions you add.</li>
        <li>Activity: likes, passes, matches, messages, personal ads, blocks and reports.</li>
        <li>Approximate location: only if you choose to share it, rounded to roughly 11 km. We never store a precise position.</li>
      </ul>
      <h2>What other people can see</h2>
      <ul>
        <li>Your name, age (not your date of birth), city, photos, prompts, interests and intentions.</li>
        <li>A coarse distance band such as &ldquo;Within 25 km&rdquo;, if you leave that switched on.</li>
        <li>Never your email address, phone number, date of birth or coordinates.</li>
      </ul>
      <h2>Your controls</h2>
      <ul>
        <li>Visible, Incognito or Paused profile.</li>
        <li>Private photos that only a match you approve can open.</li>
        <li>Contact blocking, stored as a one-way fingerprint rather than the contact itself.</li>
        <li>Switches for last-active, distance, read receipts, notifications and analytics.</li>
        <li>Download your data, sign out of all devices, or delete your account in Settings.</li>
      </ul>
      <h2>Photos and messages</h2>
      <p>
        Photos, voice notes and images in chat are stored privately and served through links that expire. Messages are
        visible to you and your match. A moderator can see a single message only when one of you reports it.
      </p>
      <h2>Analytics</h2>
      <p>
        We count product events such as &ldquo;profile completed&rdquo; or &ldquo;match created&rdquo; to understand
        whether AFTER is working. Message text, names, contact details, photos and locations are never included. You can
        switch analytics off in Settings.
      </p>
      <h2>Deleting your account</h2>
      <p>
        Deleting your account removes your profile, photos, likes, matches, messages and ads. Reports you were involved
        in may be kept without your identity where needed to keep others safe.
      </p>
    </>
  );
}
