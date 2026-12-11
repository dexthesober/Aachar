function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapBrandEmail(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#FAF9F6;font-family:Georgia,serif;color:#0B0A0F;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;background:#FAF9F6;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:560px;background:#FFFFFF;border:1px solid #D8C7FA;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#0B0A0F;padding:24px 28px;color:#FAF9F6;">
              <div style="font-size:22px;font-weight:bold;letter-spacing:0.4px;">Rana Aachar</div>
              <div style="font-family:Arial,sans-serif;font-size:11px;color:#B896FA;text-transform:uppercase;letter-spacing:1.5px;margin-top:4px;">Ghar Jaisa Swaad · Jaipur Kitchen</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#252130;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#F4F1EB;padding:16px 28px;font-family:Arial,sans-serif;font-size:11px;color:#4A435C;border-top:1px solid #D8C7FA;">
              Rana Aachar Homemade Pickles Pvt. Ltd. · B-42, C-Scheme, Jaipur 302001 · FSSAI 12224027000814
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderVerificationEmail(params: {
  name: string;
  verifyUrl: string;
}): { subject: string; html: string } {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.verifyUrl);
  return {
    subject: 'Verify your Rana Aachar email address',
    html: wrapBrandEmail(
      'Verify your Rana Aachar email address',
      `<h2 style="font-family:Georgia,serif;color:#0B0A0F;margin:0 0 12px;">Namaste ${safeName},</h2>
       <p>Welcome to the Rana Aachar family pantry. Confirm your email address to activate verified buyer badges, instant order updates, and saved jar wishlists.</p>
       <p style="margin:24px 0;">
         <a href="${safeUrl}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Verify Email Address</a>
       </p>
       <p style="font-size:12px;color:#4A435C;">This one-time link expires in 24 hours. If you did not create this account, you can safely ignore this email.</p>`
    ),
  };
}

export function renderWelcomeEmail(params: {
  name: string;
  shopUrl: string;
}): { subject: string; html: string } {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.shopUrl);
  return {
    subject: 'Welcome to Rana Aachar — Ghar Jaisa Swaad',
    html: wrapBrandEmail(
      'Welcome to Rana Aachar',
      `<h2 style="font-family:Georgia,serif;color:#0B0A0F;margin:0 0 12px;">Welcome home, ${safeName}!</h2>
       <p>Your email is verified. Every jar of Rana Aachar is sun-cured in small Jaipur batches using cold-pressed mustard oil and zero synthetic preservatives.</p>
       <p>Enjoy <strong>10% off</strong> your first pantry order above ₹399 with code <strong style="font-family:monospace;color:#6C42B8;">WELCOME10</strong>.</p>
       <p style="margin:24px 0;">
         <a href="${safeUrl}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Browse Fresh Pickles</a>
       </p>`
    ),
  };
}

export function renderPasswordResetEmail(params: {
  name: string;
  resetUrl: string;
}): { subject: string; html: string } {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.resetUrl);
  return {
    subject: 'Reset your Rana Aachar password',
    html: wrapBrandEmail(
      'Reset your Rana Aachar password',
      `<h2 style="font-family:Georgia,serif;color:#0B0A0F;margin:0 0 12px;">Password Reset Request</h2>
       <p>Namaste ${safeName}, we received a request to reset the password for your Rana Aachar account.</p>
       <p style="margin:24px 0;">
         <a href="${safeUrl}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Choose a New Password</a>
       </p>
       <p style="font-size:12px;color:#4A435C;">This secure link expires in 30 minutes and can only be used once. If you did not request a reset, your password has not changed.</p>`
    ),
  };
}

export function renderPasswordChangedEmail(params: {
  name: string;
  changedAt: string;
  supportEmail: string;
}): { subject: string; html: string } {
  const safeName = escapeHtml(params.name);
  const safeDate = escapeHtml(params.changedAt);
  const safeSupport = escapeHtml(params.supportEmail);
  return {
    subject: 'Your Rana Aachar password was changed',
    html: wrapBrandEmail(
      'Password Changed Security Notice',
      `<h2 style="font-family:Georgia,serif;color:#0B0A0F;margin:0 0 12px;">Password Updated</h2>
       <p>Namaste ${safeName}, your Rana Aachar account password was successfully updated on <strong>${safeDate}</strong>, and previous sessions have been signed out.</p>
       <p style="font-size:12px;color:#4A435C;">If you did not perform this change, please contact us immediately at <a href="mailto:${safeSupport}" style="color:#6C42B8;">${safeSupport}</a>.</p>`
    ),
  };
}

export function renderEmailChangeVerificationEmail(params: {
  name: string;
  newEmail: string;
  verifyUrl: string;
}): { subject: string; html: string } {
  const safeName = escapeHtml(params.name);
  const safeNewEmail = escapeHtml(params.newEmail);
  const safeUrl = escapeHtml(params.verifyUrl);
  return {
    subject: 'Confirm your new email address for Rana Aachar',
    html: wrapBrandEmail(
      'Confirm Email Change',
      `<h2 style="font-family:Georgia,serif;color:#0B0A0F;margin:0 0 12px;">Confirm Email Change</h2>
       <p>Namaste ${safeName}, confirm changing your Rana Aachar account email to <strong>${safeNewEmail}</strong>.</p>
       <p style="margin:24px 0;">
         <a href="${safeUrl}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Confirm New Email</a>
       </p>
       <p style="font-size:12px;color:#4A435C;">This confirmation link expires in 24 hours.</p>`
    ),
  };
}
