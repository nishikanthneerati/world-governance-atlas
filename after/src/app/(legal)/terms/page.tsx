import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of use</h1>
      <p>
        These are plain-language starter terms for the AFTER application. The operator of this deployment must have
        them reviewed and completed by a qualified lawyer for the countries they serve before launch.
      </p>
      <h2>Who can use AFTER</h2>
      <ul>
        <li>You must be at least 18 years old and legally able to agree to these terms.</li>
        <li>You must not have been banned from AFTER before.</li>
        <li>One account per person, with truthful information.</li>
      </ul>
      <h2>Your account</h2>
      <ul>
        <li>Keep your sign-in details to yourself. You are responsible for what happens on your account.</li>
        <li>You can delete your account at any time in Settings.</li>
      </ul>
      <h2>Your content</h2>
      <ul>
        <li>You own what you post. You give AFTER permission to store and show it to other members as the product requires.</li>
        <li>You must have the right to post it, and it must follow the community guidelines.</li>
      </ul>
      <h2>Cost</h2>
      <p>AFTER is free to use. There are no paid features in this version.</p>
      <h2>Safety and conduct</h2>
      <p>
        AFTER does not run criminal background checks and cannot guarantee the identity, age or intentions of any
        member. You are responsible for your own interactions. Follow the safety guide and the community guidelines.
      </p>
      <h2>Moderation</h2>
      <p>We may remove content or restrict, suspend or close accounts that break these terms or put others at risk.</p>
    </>
  );
}
