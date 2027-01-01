import { escapeHtml, getContactRecipientEmail } from '../utils/emails'
export default defineEventHandler(async (event) => {
  try {

    const body = await readBody(event)
    
    // Validate required fields
    if (!body.name || !body.email) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Name and email are required'
      })
    }

    // Recipient is resolved server-side from the website owner's id; the visitor never sees it.
    const userEmail = body.userId ? await getContactRecipientEmail(Number(body.userId)) : null
    if (!userEmail) {
      throw createError({ statusCode: 400, statusMessage: 'Website owner not found' })
    }

    // Use nodemailer to send email
    const { sendMail } = useNodeMailer()
    const config = useRuntimeConfig()
    const brandName = config.public.brandName || 'Website'
    const brandUrl = config.public.brandUrl || 'https://hitanshushah.com'

    const emailSubject = body.subject
      ? `${brandName} Contact Form Submission: ${body.subject}`
      : `${brandName} Contact Form Submission`

    const emailText = body.message || `Contact form submission from ${body.name}`

    const emailHtml = `
      <h3>New Contact Form Submission</h3>
      <p><strong>Name:</strong> ${escapeHtml(body.name)}</p>
      <p><strong>Email:</strong> ${escapeHtml(body.email)}</p>
      ${body.message ? `<p><strong>Message:</strong></p><p>${escapeHtml(body.message)}</p>` : ''}
      <p><em>This email was sent from the contact form on your website.</em></p>
      <p><em>Powered by ${brandName} - <a href="${brandUrl}" target="_blank" rel="noopener noreferrer">${brandUrl}</a></em></p>
    `


    const result = await sendMail({
      subject: emailSubject,
      text: emailText,
      html: emailHtml,
      to: userEmail
    })

    return {
      success: true,
      message: 'Email sent successfully',
      result
    }
  } catch (error) {
    console.error('Failed to send email:', error)
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to send email'
    })
  }
})
