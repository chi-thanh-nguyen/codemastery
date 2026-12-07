package com.codemastery.modules.auth.infrastructure.email;

import org.springframework.web.util.HtmlUtils;

/** Two fixed Auth presentations; no remote assets, user-authored markup or transport policy. */
record AuthEmailTemplate(String plainText, String html) {
    private static final String REGISTRATION_INTRO =
            "Use this code to verify your email and create your CodeMastery account.";
    private static final String REGISTRATION_EXPIRY =
            "This code expires 10 minutes after it was issued, or when your 30-minute registration window ends, whichever comes first.";
    private static final String REGISTRATION_GUIDANCE =
            "Enter it only in the browser where you requested it. Keep this code private.";
    private static final String REGISTRATION_UNSOLICITED =
            "If you did not request this, ignore this email. No account has been created.";
    private static final String RESET_INTRO = "A password reset was requested for your CodeMastery account.";
    private static final String RESET_EXPIRY = "This link expires 30 minutes after it was issued.";
    private static final String RESET_UNSOLICITED = "If you did not request this, you can ignore this email.";

    static AuthEmailTemplate registration(String code) {
        String plain = "Your CodeMastery registration code is: " + code + "\n\n" + REGISTRATION_INTRO
                + "\n\n" + REGISTRATION_EXPIRY + "\n" + REGISTRATION_GUIDANCE + "\n\n" + REGISTRATION_UNSOLICITED;
        String body = "<p style=\"margin:0 0 28px;\">" + REGISTRATION_INTRO + "</p>"
                + """
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr><td class="well" align="center" bgcolor="#F6F6F7" style="padding:24px 8px;border-radius:12px;background-color:#F6F6F7;">
                    <p class="secondary" style="margin:0 0 8px;color:#50545C;font-size:14px;line-height:20px;">Verification code</p>
                    <p class="otp" style="margin:0;color:#0866F2;font-family:'Courier New',Courier,monospace;font-size:40px;line-height:52px;font-weight:700;letter-spacing:8px;">"""
                + HtmlUtils.htmlEscape(code, "UTF-8") + "</p></td></tr></table>"
                + "<p class=\"secondary\" style=\"margin:24px 0 16px;color:#50545C;\">" + REGISTRATION_EXPIRY + "</p>"
                + "<p class=\"secondary\" style=\"margin:0;color:#50545C;\">" + REGISTRATION_GUIDANCE + "</p>";
        return new AuthEmailTemplate(plain, frame("Verify your email",
                "Your verification code for creating a CodeMastery account.", body, REGISTRATION_UNSOLICITED));
    }

    static AuthEmailTemplate reset(String resetLink) {
        String plain = RESET_INTRO
                + "\n\nIf you requested this, use the link below. It expires 30 minutes after it was issued:\n\n"
                + resetLink + "\n\n" + RESET_UNSOLICITED;
        String link = HtmlUtils.htmlEscape(resetLink, "UTF-8");
        String body = "<p style=\"margin:0 0 28px;\">" + RESET_INTRO + "</p>"
                + """
                <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                  <tr><td class="button" align="center" bgcolor="#1C1E24" style="border-radius:28px;background-color:#1C1E24;mso-padding-alt:16px 28px;">
                    <a class="button" href="%s" style="display:inline-block;border:1px solid #1C1E24;border-radius:28px;padding:15px 28px;background-color:#1C1E24;color:#FFFFFF;font-size:16px;line-height:24px;font-weight:700;text-decoration:none;mso-padding-alt:0;">Reset password</a>
                  </td></tr>
                </table>
                <p class="secondary" style="margin:24px 0;color:#50545C;">%s</p>
                <p class="secondary" style="margin:0 0 8px;color:#50545C;font-size:14px;line-height:22px;">Or copy this link into your browser:</p>
                <p style="margin:0;font-size:14px;line-height:22px;word-break:break-all;overflow-wrap:anywhere;">
                  <a class="link" href="%s" style="color:#0866F2;text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">%s</a>
                </p>
                """.formatted(link, RESET_EXPIRY, link, link);
        return new AuthEmailTemplate(plain, frame("Reset your password",
                "Use this link to reset your CodeMastery password. It expires in 30 minutes.", body, RESET_UNSOLICITED));
    }

    private static String frame(String title, String preheader, String body, String security) {
        // Inline styles and fluid tables are the baseline. Media queries only enhance it;
        // the email client's scheme is independent of the website's stored preference.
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
                    @media screen and (max-width:480px) {
                      .outer { padding:20px 12px !important; }
                      .header { padding:24px !important; }
                      .content { padding:28px 24px !important; }
                      h1 { font-size:28px !important; line-height:34px !important; }
                      .otp { font-size:36px !important; letter-spacing:6px !important; }
                    }
                    @media (prefers-color-scheme:dark) {
                      body, .outer { background-color:#15171C !important; }
                      .content { background-color:#23262D !important; color:#ECEDEF !important; }
                      h1 { color:#ECEDEF !important; }
                      .secondary { color:#B4B8C0 !important; }
                      .well { background-color:#1D2025 !important; }
                      .otp, .link { color:#6AA8FF !important; }
                      .button { background-color:#ECEDEF !important; color:#15171C !important; border-color:#ECEDEF !important; }
                      .security { border-color:#363A43 !important; }
                      a:focus-visible { outline-color:#7DB7FF; }
                    }
                  </style>
                </head>
                <body style="margin:0;padding:0;width:100%%;background-color:#F6F6F7;-webkit-text-size-adjust:100%%;">
                  <div aria-hidden="true" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">%s</div>
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F6F6F7" style="background-color:#F6F6F7;">
                    <tr><td class="outer" align="center" style="padding:40px 16px;">
                      <!--[if mso]><table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
                      <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="width:100%%;max-width:560px;table-layout:fixed;font-family:Arial,Helvetica,sans-serif;">
                        <tr><td class="header" bgcolor="#0A0B0F" style="padding:28px 40px;border-radius:24px 24px 0 0;background-color:#0A0B0F;color:#FFFFFF;">
                          <p style="margin:0;font-size:22px;line-height:28px;font-weight:800;letter-spacing:-0.7px;color:#FFFFFF;">CodeMastery</p>
                        </td></tr>
                        <tr><td class="content" bgcolor="#FFFFFF" style="padding:36px 40px 32px;border-radius:0 0 24px 24px;background-color:#FFFFFF;color:#15171C;font-size:16px;line-height:26px;">
                          <h1 style="margin:0 0 16px;color:#15171C;font-size:30px;line-height:36px;font-weight:600;letter-spacing:-0.6px;">%s</h1>
                          %s
                          <div class="security secondary" style="margin-top:28px;padding-top:24px;border-top:1px solid #E4E4E7;color:#50545C;font-size:14px;line-height:22px;">
                            <p style="margin:0;">%s</p>
                          </div>
                        </td></tr>
                      </table>
                      <!--[if mso]></td></tr></table><![endif]-->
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
