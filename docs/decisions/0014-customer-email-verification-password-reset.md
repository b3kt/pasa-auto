# ADR-0014: Customer Email Verification and Password Reset by Emailed Link

## Status
**Accepted** - 2026-10-18

## Context
Customer portal accounts (ADR-0009, ADR-0012) register with an email, a phone number, or both. Two gaps followed:

1. Nothing proves that a registered email belongs to the customer. ADR-0012 already notes that the login email is a
   credential and that changing it "needs its own verified flow".
2. A customer who forgets their password has no way back in. Staff can reset staff users, but there is no
   customer-administration screen for passwords, and customers shouldn't depend on the workshop for it.

The application had no outgoing mail at all.

### Options Considered
- **Verification required to sign in**: rejected for now. Mail delivery (spam folders, a slow or misconfigured
  relay) would lock out customers who just registered, and phone-only accounts can't verify anything.
- **Verification required for bookings/linking**: rejected; it puts friction on exactly the actions the portal
  exists for, before mail delivery has proven itself in production.
- **Soft verification (chosen)**: the portal asks for verification and offers a resend button; nothing is
  gated on it yet. The flag is stored, so a later decision can enforce it without a migration.
- **Reset by security questions / SMS OTP**: rejected. Security questions are weak; SMS needs a paid gateway.

## Decision

### Tokens
- `tb_customer_account_tokens` holds one-time tokens for `VERIFY_EMAIL` and `RESET_PASSWORD`. A token is 256
  random bits (base64url); only its SHA-256 hash is stored, so a database read doesn't give usable links.
- Each token records the address it was sent to and is void once the account's email differs.
- Issuing a token voids the outstanding ones of the same purpose; a token is spent on first use (row lock, so
  two clicks can't both use it). If the follow-up step fails (e.g. a password the policy rejects), the
  transaction rolls back and the token stays usable.
- Lifetimes: verification 48 hours, reset 60 minutes (`app.customer.email-verification.token-hours`,
  `app.customer.password-reset.token-minutes`).
- Throttling is per account and purpose, in the database so it holds across instances: at least 60 seconds
  between links and at most 5 per hour (`app.customer.account-mail.*`).

### Verification
- `tb_customer_accounts.email_verified_at` (null = unverified). Existing accounts start unverified.
- Registration with an email mails a verification link. A signed-in customer can request another
  (`POST /api/customer/auth/resend-verification`, 429 within the cooldown; answers `alreadyVerified` when there is
  nothing to do).
- `POST /api/customer/auth/verify-email` takes the token and needs no session: the link is often opened on
  another device.
- The portal shows a banner with a resend button on the dashboard and profile while the email is unverified.

### Password reset
- `POST /api/customer/auth/forgot-password` takes an email and always answers 200 with the same message, whether
  or not an active account uses it, and whether or not a mail was actually sent (throttled), so it can't be used
  to find out who is registered. Mail is sent after commit, in the background, so timing doesn't reveal it either.
- `POST /api/customer/auth/reset-password` takes the token and the new password (same `PasswordPolicy` as
  registration), revokes every refresh token of the account, clears the login lockout of its identifiers, and
  marks the email verified - receiving the link proves the address.
- Phone-only accounts can't receive a link; the portal tells them to contact the workshop.

### Links and mail
- Links point at the portal's hash routes: `<app.customer.portal-url>#/verify-email?token=...` and
  `#/reset-password?token=...`. The token sits in the URL fragment, which browsers never send to a server or put
  in a `Referer`; the pages remove it from the address bar once read.
- An unusable link is answered with **410 Gone**, so the portal can tell it apart from a 400 about the request.
- Mail goes through `quarkus-mailer` (SMTP, `MAIL_*` variables). Services fire an event inside their transaction;
  `CustomerAccountMailer` observes it `AFTER_SUCCESS` and sends asynchronously, so a rolled-back token is never
  mailed and a failing SMTP server neither delays nor breaks the request. The bilingual (Indonesian/English)
  bodies are Qute templates under `templates/mail/`.
- Dev and test profiles use the mock mailer, which only logs.

### Migration
`V39__customer_email_verification_and_password_reset.sql` adds `email_verified_at` and the token table. Additive
only: the previous build keeps working against the migrated schema.

## Consequences
- **Positive**: Customers can recover their account without staff; the token design leaks neither tokens (hashed
  storage, fragment URLs, masked logs) nor which emails are registered.
- **Positive**: A verified-email flag exists for a future decision to gate features or allow email changes.
- **Negative**: A new operational dependency: without a working SMTP relay, verification and reset silently do
  nothing for the customer (failures are only logged).
- **Negative**: Phone-only accounts still have no self-service recovery.
- **Trade-off**: Access tokens issued before a reset stay valid until they expire (30 minutes); only refresh
  tokens are revoked, as with a password change.
