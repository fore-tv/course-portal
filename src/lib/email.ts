import "server-only";
import { Resend } from "resend";

/**
 * Transactional email through Resend. RESEND_API_KEY and RESEND_FROM_EMAIL are
 * required in production. Do not fall back to onboarding@resend.dev: it only
 * delivers to the Resend account owner and caused a production outage before.
 *
 * In development with no API key, the message is logged instead of sent, so
 * invites can be tested locally by copying the link from the server log.
 */

type Mail = { to: string; subject: string; heading: string; body: string; button: string; url: string; footer: string };

/** "sent" or "logged" (development without Resend). Throws if it can't send. */
export async function sendMail(mail: Mail): Promise<"sent" | "logged"> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email is not configured (RESEND_API_KEY, RESEND_FROM_EMAIL)");
    }
    console.info(`[email not configured; would send to ${mail.to}] ${mail.subject}\n  ${mail.url}`);
    return "logged";
  }

  const { error } = await new Resend(apiKey).emails.send({
    from,
    to: mail.to,
    subject: mail.subject,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #16a34a;">${escape(mail.heading)}</h2>
        <p>${escape(mail.body)}</p>
        <a href="${escape(mail.url)}"
           style="display: inline-block; background: #16a34a; color: #fff; padding: 12px 24px;
                  border-radius: 6px; text-decoration: none; font-weight: 600; margin: 16px 0;">
          ${escape(mail.button)}
        </a>
        <p style="color: #6b7280; font-size: 14px;">
          Or copy and paste this link into your browser:<br/>
          <a href="${escape(mail.url)}" style="color: #16a34a; word-break: break-all;">${escape(mail.url)}</a>
        </p>
        <p style="color: #9ca3af; font-size: 12px;">${escape(mail.footer)}</p>
      </div>
    `,
  });
  if (error) throw new Error(`Resend: ${error.message}`);
  return "sent";
}

export function sendInviteEmail(to: string, courseName: string, url: string) {
  return sendMail({
    to,
    subject: `You're invited to ${courseName} on Fore.tv`,
    heading: `Welcome to Fore.tv`,
    body: `You've been added to ${courseName}. Set a password to watch your stream and manage its graphics.`,
    button: "Set your password",
    url,
    footer: "This link works once and expires in 7 days. If you weren't expecting it, you can ignore this email.",
  });
}

export function sendPasswordResetEmail(to: string, url: string) {
  return sendMail({
    to,
    subject: "Reset your Fore.tv password",
    heading: "Reset your password",
    body: "Someone asked to reset the password for this Fore.tv account. Choose a new one below.",
    button: "Choose a new password",
    url,
    footer: "This link works once and expires in 1 hour. If you didn't ask for it, you can ignore this email.",
  });
}

function escape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
