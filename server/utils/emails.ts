import { query } from '../db/db'

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Where a website's contact form is delivered: the secondary email when the owner
// enabled override_email and has one, otherwise the account email.
export async function getContactRecipientEmail(userId: number): Promise<string | null> {
  const rows = await query<{ user_email: string | null; override_email: boolean | null; secondary_email: string | null }>(
    `SELECT u.email AS user_email, p.override_email, p.secondary_email
     FROM users u LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  )
  const row = rows[0]
  if (!row) return null
  if (row.override_email && row.secondary_email) return row.secondary_email
  return row.user_email
}

// Sent from the Stripe webhook after a successful checkout (was the public
// /api/send-subscription endpoint, which mailed any address it was given).
export async function sendSubscriptionEmail({ userName, userEmail, planName }: { userName: string; userEmail: string; planName: string }) {
  const { sendMail } = useNodeMailer()
  const config = useRuntimeConfig()
  const brandName = config.public.brandName || 'Website'
  const brandUrl = config.public.brandUrl || 'https://hitanshushah.com'
  const name = escapeHtml(userName)
  const plan = escapeHtml(planName)

  return sendMail({
    subject: `${brandName}: ${planName} Subscription Confirmation`,
    text: `Subscription confirmation for ${userName}`,
    to: userEmail,
    html: `
      <h3>New Subscription Confirmation</h3>
      <p><strong>Name:</strong> ${name}</p>
      <p><strong>Email:</strong> ${escapeHtml(userEmail)}</p>
      <p><strong>Plan:</strong> ${plan}</p>
      <p>You can now access your ${plan} plan and start creating your website.</p>
      <p><strong>To manage your subscription, please visist Manage Membership on Pricing plan page.</strong></p>
      <p>You can cancel your subscription at any time and it will be active until the end of the current billing period.</p>
      <p>To get your payment receipt and invoice, please visit manage membership on the Pricing plan page.</p>
      <p><em>This email was sent from the subscription confirmation on your website.</em></p>
      <p><em>Powered by ${brandName} - <a href="${brandUrl}" target="_blank" rel="noopener noreferrer">${brandUrl}</a></em></p>
    `,
  })
}
