import type { EmailMessage } from "./send";

// Minimal, client-safe HTML emails in the EverMore palette. All dynamic text is escaped.

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.6">${escapeHtml(p)}</p>`).join("");
  const button = cta
    ? `<p style="margin:28px 0"><a href="${escapeHtml(cta.url)}" style="background:#101C35;color:#FAF7F0;padding:14px 26px;border-radius:999px;text-decoration:none;display:inline-block">${escapeHtml(cta.label)}</a></p>
       <p style="margin:0;font-size:12px;color:#747783">Or paste this link into your browser:<br>${escapeHtml(cta.url)}</p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#FAF7F0;font-family:Helvetica,Arial,sans-serif;color:#101C35">
  <div style="max-width:520px;margin:0 auto;padding:40px 24px">
    <p style="font-family:Georgia,serif;font-size:22px;letter-spacing:.04em;margin:0 0 32px">Ever<span style="color:#C69A4A">More</span></p>
    <h1 style="font-family:Georgia,serif;font-weight:normal;font-size:28px;margin:0 0 20px">${escapeHtml(title)}</h1>
    ${body}${button}
    <p style="margin:40px 0 0;font-size:12px;color:#747783">Your Story. Forever Connected.</p>
  </div></body></html>`;
}

function message(to: string, subject: string, title: string, paragraphs: string[], cta?: { label: string; url: string }): EmailMessage {
  const text = [title, "", ...paragraphs, ...(cta ? ["", `${cta.label}: ${cta.url}`] : [])].join("\n");
  return { to, subject, html: layout(title, paragraphs, cta), text };
}

export const emails = {
  /** To the EverMore owner: a new account was created. */
  ownerNewHost: (to: string, host: { name: string; email: string; phone: string }, url: string) =>
    message(to, `New EverMore host: ${host.name}`, "A new host just signed up", [
      `Name: ${host.name}`,
      `Phone: ${host.phone || "not added yet (they signed up with Google and will be asked for it next)"}`,
      `Email: ${host.email}`,
      "Their details are on the Users page of your admin area, with buttons to call or WhatsApp them.",
    ], { label: "Open Users", url }),

  /** To the EverMore owner: a host who had no number on file just added one. */
  ownerHostPhone: (to: string, host: { name: string; email: string; phone: string }, url: string) =>
    message(to, `${host.name} added a phone number`, "A host added their phone number", [
      `Name: ${host.name}`,
      `Phone: ${host.phone}`,
      `Email: ${host.email}`,
    ], { label: "Open Users", url }),

  welcome: (to: string, name: string, url: string) =>
    message(to, "Your EverMore page is a few minutes away", `Welcome to EverMore, ${name}`, [
      "Your celebration page takes about ten minutes to set up. Pick what you are celebrating, add the names, dates, programme and venues, then choose a design you love.",
      "Building and previewing is free. You only pay GHS 69 once, when you are ready to publish and share your link.",
      "When it is live, guests can reply to your invitation, find the venue, send gifts and share their photos, all from one link.",
    ], { label: "Start your page", url }),

  verifyEmail: (to: string, name: string, url: string) =>
    message(to, "Confirm your email for EverMore", `Welcome, ${name}`, [
      "Please confirm your email address to finish creating your EverMore account.",
      "This link expires in 24 hours. If you didn't sign up, you can ignore this email.",
    ], { label: "Confirm my email", url }),

  resetPassword: (to: string, name: string, url: string) =>
    message(to, "Reset your EverMore password", "Reset your password", [
      `Hi ${name}, we received a request to reset your password.`,
      "This link expires in 1 hour. If you didn't ask for this, you can ignore this email and your password stays the same.",
    ], { label: "Choose a new password", url }),

  memberInvite: (to: string, inviterName: string, title: string, role: "cohost" | "planner", url: string) =>
    message(to, `${inviterName} invited you to help with ${title} on EverMore`, `Help manage ${title}`, [
      `${inviterName} has invited you to help manage the page for ${title} as ${role === "planner" ? "a planner" : "a co-host"}.`,
      role === "planner"
        ? "You'll be able to manage guests, see RSVPs and approve messages and photos. This link expires in 7 days."
        : "You'll be able to edit the page, manage guests, see RSVPs and add memories. This link expires in 7 days.",
    ], { label: "Accept invitation", url }),

  anniversaryReminder: (to: string, couple: string, years: number, daysBefore: number, url: string) =>
    message(
      to,
      daysBefore === 0 ? `Happy ${ordinal(years)} anniversary, ${couple}` : `Your ${ordinal(years)} anniversary is in ${daysBefore} days`,
      daysBefore === 0 ? `Happy anniversary` : `${daysBefore} days to go`,
      [
        daysBefore === 0
          ? `Today marks ${years} ${years === 1 ? "year" : "years"} of marriage. Congratulations!`
          : `Your ${ordinal(years)} celebration anniversary is coming up in ${daysBefore} days.`,
        "Why not add a memory from this year to your EverMore page?",
      ],
      { label: "Add a memory", url },
    ),

  memorialReminder: (to: string, name: string, years: number, daysBefore: number, url: string) =>
    message(
      to,
      daysBefore === 0 ? `Remembering ${name} today` : `${years} ${years === 1 ? "year" : "years"} since ${name} passed, in ${daysBefore} days`,
      daysBefore === 0 ? `Remembering ${name}` : `${daysBefore} days to go`,
      [
        daysBefore === 0
          ? `Today marks ${years} ${years === 1 ? "year" : "years"} since ${name} was called home. We're thinking of you and your family.`
          : `In ${daysBefore} days it will be ${years} ${years === 1 ? "year" : "years"} since ${name} passed.`,
        "If you'd like, add a memory or a photo to their page so family and friends can remember together.",
      ],
      { label: "Add a memory", url },
    ),

  birthdayReminder: (to: string, name: string, age: number, daysBefore: number, url: string) =>
    message(
      to,
      daysBefore === 0 ? `Happy birthday, ${name}!` : `${name} turns ${age} in ${daysBefore} days`,
      daysBefore === 0 ? `Happy ${ordinal(age)} birthday` : `${daysBefore} days to go`,
      [
        daysBefore === 0 ? `${name} is ${age} today. Happy birthday!` : `${name}'s ${ordinal(age)} birthday is coming up in ${daysBefore} days.`,
        "Add a memory from this year to their EverMore page.",
      ],
      { label: "Add a memory", url },
    ),
  /** Tells a guest an event is 3 days away, or today. */
  guestEventReminder: (
    to: string,
    d: { guestName: string; title: string; eventName: string; when: string; venue: string; dressCode: string; daysBefore: 0 | 3; remembrance: boolean },
    url: string,
    directionsUrl: string,
  ) => {
    const first = d.guestName.split(/\s+/)[0] || "there";
    const today = d.daysBefore === 0;
    const subject = today ? `Today: ${d.eventName} for ${d.title}` : `In 3 days: ${d.eventName} for ${d.title}`;
    const intro = d.remembrance
      ? today
        ? `Dear ${first}, today is ${d.eventName} for ${d.title}. We hope you can be with the family.`
        : `Dear ${first}, ${d.eventName} for ${d.title} is in 3 days. We hope you can be with the family.`
      : today
        ? `Hello ${first}, today is the day. ${d.eventName} for ${d.title} is happening today.`
        : `Hello ${first}, a reminder that ${d.eventName} for ${d.title} is in 3 days.`;
    return message(
      to,
      subject,
      today ? "Today is the day" : "3 days to go",
      [intro, `When: ${d.when}`, d.venue ? `Where: ${d.venue}` : "", d.dressCode ? `Dress code: ${d.dressCode}` : "", `Directions: ${directionsUrl}`].filter(Boolean),
      { label: "Open the programme", url },
    );
  },
  /** The host's briefing on the morning of the event. */
  hostDayOf: (
    to: string,
    d: { name: string; title: string; eventName: string; when: string; venue: string; invited: number; coming: number; declined: number; waiting: number; remembrance: boolean },
    url: string,
  ) => {
    const first = d.name.split(/\s+/)[0] || "there";
    return message(
      to,
      d.remembrance ? `Today: ${d.eventName} for ${d.title}` : `Today is the day: ${d.eventName}`,
      d.remembrance ? "Today" : "Today is the day",
      [
        d.remembrance ? `Dear ${first}, we are thinking of you and your family today.` : `Hi ${first}, today is ${d.eventName} for ${d.title}. We hope it is a beautiful day.`,
        `When: ${d.when}`,
        d.venue ? `Where: ${d.venue}` : "",
        `Replies so far: ${d.coming} people coming, ${d.declined} invitations declined, ${d.waiting} invitations without a reply, out of ${d.invited} invitations.`,
        "Open the check-in page on your phone to welcome guests at the door and find their tables.",
      ].filter(Boolean),
      { label: "Open check-in", url },
    );
  },
  /** Sent to a guest the morning after the last event. */
  guestThankYou: (
    to: string,
    d: { guestName: string; title: string; hostMessage: string; remembrance: boolean; canGive: boolean },
    url: string,
  ) => {
    const first = d.guestName.split(/\s+/)[0] || "there";
    return message(
      to,
      d.remembrance ? `Thank you for being with us: ${d.title}` : `Thank you for celebrating with us: ${d.title}`,
      "Thank you",
      [
        d.remembrance ? `Dear ${first}, thank you for standing with the family during ${d.title}.` : `Hi ${first}, thank you for being part of ${d.title}.`,
        d.hostMessage,
        d.remembrance ? "You can read the tributes and share a memory or photo on the page." : "You can see the photos, read the guestbook and add your own pictures and wishes on the page.",
        d.canGive && !d.remembrance ? "If you would still like to give a gift, the page shows how." : "",
      ].filter(Boolean),
      { label: "Open the page", url },
    );
  },
  /** Nudges a host who started a page but has not published it. Stage 1, 2 or 3; the last one says it is the last. */
  unfinishedPage: (
    to: string,
    d: { stage: 1 | 2 | 3; name: string; title: string; kind: string; stepsDone: number; nextStep: string; readyToPublish: boolean; aiTip: boolean },
    url: string,
  ) => {
    const gentle = d.kind === "funeral";
    const first = d.name.split(/\s+/)[0] || "there";
    const left = d.readyToPublish
      ? `Your page for ${d.title} is built and only needs publishing. Building and previewing was free, and publishing is GHS 69, paid once.`
      : `You are ${d.stepsDone} of 6 steps in. Next up: ${d.nextStep}. Most people finish in about ten minutes.`;
    const tip = d.aiTip && !d.readyToPublish ? "Short on time? Type one sentence about your event on the details step and we will draft the rest for you to review." : "";
    const what = gentle
      ? "Family and friends will find the order of service, the venue and directions, and a place to leave tributes, all from one link."
      : "Guests will find the programme, the venue and directions, and can reply, send gifts and share photos, all from one link.";
    const subject =
      d.stage === 1 ? (gentle ? `The page for ${d.title} is waiting for you` : `Your page for ${d.title} is waiting for you`)
      : d.stage === 2 ? (d.readyToPublish ? `${d.title} is ready to publish` : `Pick up where you left off on ${d.title}`)
      : `A last note about your page for ${d.title}`;
    const intro = d.stage === 3 ? `Hi ${first}, this is the last time we will email you about this page.` : `Hi ${first}, you started a page for ${d.title} on EverMore.`;
    return message(
      to,
      subject,
      d.stage === 3 ? "Your page is still saved" : "Your page is waiting",
      [intro, left, what, tip].filter(Boolean),
      { label: d.readyToPublish ? "Review and publish" : "Continue my page", url },
    );
  },
};

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
