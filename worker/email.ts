import type { Env } from "./util";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends one plain-text email through Resend. Never throws: a mail problem must not fail the
 * request that triggered it. Without RESEND_API_KEY (local dev) the email is logged instead.
 */
export async function sendEmail(env: Env, mail: Mail): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    console.log(
      `[email not sent: RESEND_API_KEY/EMAIL_FROM unset] to=${mail.to}\n${mail.subject}\n${mail.text}`,
    );
    return;
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
      }),
    });
    if (!r.ok) console.error("email failed", r.status, await r.text());
  } catch (e) {
    console.error("email failed", e);
  }
}

const sign = "\nVolition Workspaces";

export interface BookingInfo {
  title: string;
  room: string;
  date: string;
  start: string;
  end: string;
}

const when = (b: BookingInfo) => `${b.room}, ${b.date}, ${b.start} to ${b.end}`;

export const mails = {
  reset: (name: string, link: string) => ({
    subject: "Reset your Volition Workspaces password",
    text: `Hi ${name},\n\nUse this link to choose a new password. It works once and expires in one hour:\n\n${link}\n\nIf you did not ask for this, you can ignore this email. Your password has not changed.\n${sign}`,
  }),
  approved: (name: string, loginUrl: string) => ({
    subject: "Your membership is approved",
    text: `Hi ${name},\n\nYour Volition Workspaces membership has been approved. You can now log in to book rooms and join events:\n\n${loginUrl}\n${sign}`,
  }),
  rejected: (name: string) => ({
    subject: "Your membership request",
    text: `Hi ${name},\n\nThanks for your interest. We were not able to approve your membership request. If you think this is a mistake, just reply to this email.\n${sign}`,
  }),
  booked: (name: string, b: BookingInfo) => ({
    subject: `Booking confirmed: ${b.title}`,
    text: `Hi ${name},\n\nYour booking is confirmed.\n\n${b.title}\n${when(b)}\n\nYou can cancel it any time from the Members page.\n${sign}`,
  }),
  cancelled: (name: string, b: BookingInfo) => ({
    subject: `Booking cancelled: ${b.title}`,
    text: `Hi ${name},\n\nYour booking has been cancelled.\n\n${b.title}\n${when(b)}\n${sign}`,
  }),
  newMember: (name: string, email: string, adminUrl: string) => ({
    subject: "New membership request",
    text: `${name} (${email}) has asked to become a member.\n\nReview it here: ${adminUrl}\n`,
  }),
};
