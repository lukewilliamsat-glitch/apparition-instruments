# Apparition Instruments account emails

The source for the 13 hosted Auth emails is `messages.json` plus `render.py`. Rebuild with `python3 runtime/account-mail/render.py` from the repository root. Review the exact subjects in `subjects.json` and HTML in `templates/`.

The first two messages support the shop’s existing registration, resend and recovery screens. The remaining templates cover other account actions and security notifications. They do not add features or turn on notifications.

## Review and installation

1. Check the layout and isolated delivery jobs in the account mail workflow. Review mobile and desktop captures, including the images-off case. This workflow has no production credentials and cannot install templates or send live mail.
2. Use Authentication → Emails → Templates in the Apparition Instruments Webstore project. Retain a private copy of the prior subjects and templates before editing. For each template, replace only its subject and HTML with the corresponding reviewed files. Leave the provider, authentication methods, redirect URLs, notification switches and security options unchanged. If a notification template is locked while disabled, leave it disabled.
3. Keep the single provider confirmation URL intact. The code template uses the verification code in the body only. There are no email tracking links. The static logo and violinist are the existing hosted order email assets.
4. Reopen each saved template and compare with the reviewed version. For recovery, restore just the affected prior subject and body. A website release does not publish or revert these hosted templates.

The provider job uses a disposable database, an isolated Auth instance, local template hosting and an in-memory test inbox. It checks that both sign-up and password recovery reach the proper account callback and complete the code exchange. The layout job checks narrow screens, blocked images, accessible action text and placeholder preservation. Inbox-specific rendering can differ.

Order fulfilment, dispatch, aftercare, refunds, newsletter, stock, payment and campaign settings are outside this change.
