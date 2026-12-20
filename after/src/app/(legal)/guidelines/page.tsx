import type { Metadata } from "next";

export const metadata: Metadata = { title: "Community guidelines" };

export default function GuidelinesPage() {
  return (
    <>
      <h1>Community guidelines</h1>
      <p>AFTER works when people are honest and kind. These rules apply to profiles, photos, personal ads and messages.</p>
      <h2>Be yourself</h2>
      <ul>
        <li>Use your own recent photos. No photos of other people, celebrities or children.</li>
        <li>One account per person. Do not pretend to be someone else.</li>
        <li>Be truthful about your age. You must be 18 or over.</li>
      </ul>
      <h2>Be respectful</h2>
      <ul>
        <li>No harassment, hate speech, threats or pressure. No means no, and silence is not a yes.</li>
        <li>Do not send sexual content to someone who has not asked for it.</li>
        <li>Do not share anyone&apos;s private information, photos or messages without their consent.</li>
      </ul>
      <h2>Not allowed</h2>
      <ul>
        <li>Selling or buying sexual services, or any paid arrangement.</li>
        <li>Advertising, spam, scams, or asking for money.</li>
        <li>Anything illegal, including content involving minors, drugs or violence.</li>
        <li>Nudity or explicit sexual content in public profile photos or personal ads.</li>
        <li>Contact details or links in personal ads.</li>
      </ul>
      <h2>What happens when rules are broken</h2>
      <p>
        Moderators can remove photos and ads, restrict an account while it is reviewed, suspend it, or ban it. Serious
        cases may be reported to the authorities. If you think we made a mistake, reply to the notice in the app or
        contact support and a different moderator will look at it.
      </p>
    </>
  );
}
