package com.codemastery.modules.auth.infrastructure.email;

import org.springframework.web.util.HtmlUtils;

/** Two fixed Auth presentations; no remote assets, user-authored markup or transport policy. */
record AuthEmailTemplate(String plainText, String html) {
    private static final String REGISTRATION_INTRO =
            "Enter this code to verify your email and create your CodeMastery account.";
    private static final String REGISTRATION_EXPIRY =
            "This code expires 10 minutes after it was issued or when your 30-minute registration window ends, whichever comes first.";
    private static final String REGISTRATION_GUIDANCE =
            "Use this code only in the browser where you requested it. Keep it private.";
    private static final String REGISTRATION_UNSOLICITED =
            "If you didn't request this, you can ignore this email. No account has been created.";
    private static final String RESET_INTRO = "We received a password reset request for your CodeMastery account.";
    private static final String RESET_EXPIRY = "This link expires 30 minutes after it was issued.";
    private static final String RESET_UNSOLICITED = "If you didn't request a password reset, you can ignore this email.";

    static AuthEmailTemplate registration(String code) {
        String plain = "Your CodeMastery registration code is: " + code + "\n\n" + REGISTRATION_INTRO
                + "\n\n" + REGISTRATION_EXPIRY + "\n" + REGISTRATION_GUIDANCE + "\n\n" + REGISTRATION_UNSOLICITED;
        String body = "<p class=\"secondary\" style=\"margin:0 0 32px;color:#50545C;\">" + REGISTRATION_INTRO + "</p>"
                + """
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;">
                  <tr><td class="well" align="center" bgcolor="#E3EEFF" style="padding:24px 8px;border-radius:16px;background-color:#E3EEFF;">
                    <p style="margin:0;"><span class="otp" tabindex="0" role="region" aria-label="Verification code" style="display:block;overflow-x:auto;padding-left:2px;text-align:center;color:#15171C;font-family:'SFMono-Regular',Consolas,'Liberation Mono','Courier New',monospace;font-size:44px;font-weight:600;line-height:56px;letter-spacing:2px;white-space:nowrap;">"""
                + HtmlUtils.htmlEscape(code, "UTF-8") + "</span></p>" + """
                  </td></tr>
                </table>
                """
                + "<p class=\"secondary\" style=\"margin:24px 0 16px;color:#50545C;font-size:14px;line-height:23px;\">" + REGISTRATION_EXPIRY + "</p>"
                + "<p class=\"secondary\" style=\"margin:0;color:#50545C;font-size:14px;line-height:23px;\">" + REGISTRATION_GUIDANCE + "</p>";
        return new AuthEmailTemplate(plain, frame("Verify your email",
                "Your verification code to create a CodeMastery account.", body, REGISTRATION_UNSOLICITED));
    }

    static AuthEmailTemplate reset(String resetLink) {
        String plain = RESET_INTRO
                + "\n\nReset your password using this link:\n\n" + resetLink
                + "\n\n" + RESET_EXPIRY + "\n\n" + RESET_UNSOLICITED;
        String link = HtmlUtils.htmlEscape(resetLink, "UTF-8");
        String body = "<p class=\"secondary\" style=\"margin:0 0 32px;color:#50545C;\">" + RESET_INTRO + "</p>"
                + """
                <table class="cta" role="presentation" cellspacing="0" cellpadding="0" border="0">
                  <tr><td class="button" align="center" bgcolor="#1C1E24" style="border-radius:28px;background-color:#1C1E24;mso-padding-alt:16px 32px;">
                    <a class="button" href="%s" style="display:inline-block;border:1px solid #1C1E24;border-radius:28px;padding:15px 32px;background-color:#1C1E24;color:#FFFFFF;font-size:16px;line-height:24px;font-weight:600;text-decoration:none;mso-padding-alt:0;">Reset password</a>
                  </td></tr>
                </table>
                <p class="secondary" style="margin:20px 0 32px;color:#50545C;font-size:14px;line-height:23px;">%s</p>
                <div class="fallback">
                  <p class="secondary" style="margin:0 0 8px;color:#50545C;font-size:14px;line-height:23px;">Or copy and paste this link into your browser:</p>
                  <p style="margin:0;font-size:13px;line-height:21px;word-break:break-all;overflow-wrap:anywhere;">
                    <a class="link" href="%s" style="color:#0866F2;text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">%s</a>
                  </p>
                </div>
                """.formatted(link, RESET_EXPIRY, link, link);
        return new AuthEmailTemplate(plain, frame("Reset your password",
                "Reset your CodeMastery password. This link expires 30 minutes after issue.", body, RESET_UNSOLICITED));
    }

    private static String frame(String title, String preheader, String body, String security) {
        // Inline styles and fluid tables are the baseline. Media queries only enhance it;
        // the email client's scheme is independent of the website's stored preference.
        // A same-colour background image keeps Gmail iOS forced recolouring from
        // separating the ink frame from the unchanged, ink-backed CID brand image.
        return """
                <!doctype html>
                <html lang="en">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <meta name="color-scheme" content="light dark">
                  <meta name="supported-color-schemes" content="light dark">
                  <title>%s</title>
                  <style>
                    :root { color-scheme:light dark; supported-color-schemes:light dark; }
                    a:focus-visible { outline:2px solid #0866F2; outline-offset:4px; }
                    .otp:focus-visible { outline:2px solid #0866F2; outline-offset:4px; }
                    ::selection { background:#E3EEFF; color:#15171C; }
                    @media screen and (min-width:481px) {
                      .well { padding:28px 8px !important; }
                      .otp { font-size:56px !important; line-height:68px !important; letter-spacing:5px !important; padding-left:5px !important; }
                    }
                    @media screen and (max-width:480px) {
                      .outer { padding:12px 8px !important; }
                      .header { padding:32px 32px 28px !important; }
                      .content { padding:36px 28px !important; }
                      .cta { width:100%% !important; }
                      .cta a { display:block !important; }
                      h1 { font-size:28px !important; line-height:35px !important; }
                      .otp { font-size:48px !important; line-height:60px !important; }
                    }
                    @media (prefers-color-scheme:dark) {
                      body, .email-background, .outer { background-color:#23262D !important; }
                      .content { background-color:#23262D !important; color:#ECEDEF !important; }
                      h1 { color:#ECEDEF !important; }
                      .secondary { color:#B4B8C0 !important; }
                      .well { background-color:#1B2E4D !important; }
                      .otp { color:#ECEDEF !important; }
                      .link { color:#6AA8FF !important; }
                      .button { background-color:#ECEDEF !important; color:#15171C !important; border-color:#ECEDEF !important; }
                      .security { border-color:#363A43 !important; color:#B4B8C0 !important; }
                      a:focus-visible { outline-color:#7DB7FF; }
                      .otp:focus-visible { outline-color:#7DB7FF; }
                      ::selection { background:#2A4A7F; color:#ECEDEF; }
                    }
                  </style>
                </head>
                <body style="margin:0;padding:0;width:100%%;background-color:#FFFFFF;-webkit-text-size-adjust:100%%;">
                  <div aria-hidden="true" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">%s</div>
                  <table class="email-background" role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
                    <tr><td class="outer" align="center" style="padding:16px 8px;">
                      <table class="email-canvas" role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="width:100%%;table-layout:fixed;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,Helvetica,sans-serif;">
                        <tr><td class="brand-frame" bgcolor="#0A0B0F" style="background:linear-gradient(#0A0B0F,#0A0B0F);background-color:#0A0B0F;border-radius:28px;">
                          <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;">
                            <tr><td class="header" style="padding:40px 52px 32px;color:#FFFFFF;">
                              <img src="cid:codemastery-brand" alt="CodeMastery" width="218" height="40" style="display:block;width:218px;max-width:100%%;height:auto;border:0;color:#0866F2;font-size:22px;font-weight:700;">
                            </td></tr>
                            <tr><td style="padding:0 4px 4px;">
                              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;">
                                <tr><td class="content" bgcolor="#FFFFFF" style="padding:48px;border-radius:24px;background-color:#FFFFFF;color:#15171C;font-size:16px;line-height:26px;">
                                  <h1 style="margin:0 0 16px;color:#15171C;font-size:32px;line-height:39px;font-weight:600;letter-spacing:-0.8px;">%s</h1>
                                  %s
                                  <div class="security" style="margin-top:32px;padding-top:24px;border-top:1px solid #E4E4E7;color:#50545C;font-size:13px;line-height:22px;">
                                    <p style="margin:0;">%s</p>
                                  </div>
                                </td></tr>
                              </table>
                            </td></tr>
                          </table>
                        </td></tr>
                      </table>
                    </td></tr>
                  </table>
                </body>
                </html>
                """.formatted(title, preheader, title, body, security);
    }

    @Override
    public String toString() {
        return "AuthEmailTemplate[redacted]";
    }
}
