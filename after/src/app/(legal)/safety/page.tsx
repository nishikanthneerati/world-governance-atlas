import type { Metadata } from "next";

export const metadata: Metadata = { title: "Safety" };

export default function SafetyPage() {
  return (
    <>
      <h1>Staying safe</h1>
      <p>
        Most people here are who they say they are. Some are not. AFTER checks what it can, but a verified badge only
        means a moderator compared a selfie with profile photos. It is not a background check and it does not prove
        anyone&apos;s age, identity or intentions.
      </p>
      <h2>Before you meet</h2>
      <ul>
        <li>Meet somewhere public and busy for the first few times.</li>
        <li>Tell a friend who you are meeting, where and when. Share your live location with them if you can.</li>
        <li>Arrange your own way there and back. Do not rely on your date for a lift.</li>
        <li>Keep your drink and your phone with you.</li>
        <li>Leave whenever you want to. You do not owe anyone an explanation.</li>
      </ul>
      <h2>While you chat</h2>
      <ul>
        <li>Keep the conversation in AFTER until you trust the person. We can only act on what happens here.</li>
        <li>Do not send money, gift cards, crypto or financial details to anyone you have met online, whatever the reason.</li>
        <li>Be careful with photos. A browser cannot stop screenshots, so only share what you are comfortable with someone keeping.</li>
        <li>Do not share your home address, workplace or daily routine early on.</li>
      </ul>
      <h2>If something is wrong</h2>
      <ul>
        <li>Use Report on any profile, photo, ad or conversation. A moderator reads every report, and the person is not told who sent it.</li>
        <li>Use Block to disappear from each other immediately.</li>
        <li>If someone threatens you or asks for money to keep something private, stop replying, report them, and contact the police.</li>
        <li>If you are in immediate danger, call your local emergency number.</li>
      </ul>
      <h2>Age</h2>
      <p>
        AFTER is strictly for adults aged 18 and over. If you believe someone is under 18, report them with the
        &ldquo;Underage user&rdquo; reason. The account is put on hold while a moderator reviews it.
      </p>
    </>
  );
}
