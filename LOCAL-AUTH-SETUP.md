# Local authentication

Use http://localhost:5180 with the API running on port 5000.

The local authentication review initially found a placeholder Google OAuth client ID and empty email/SMS provider keys. On 17 October 2026, the real Learnda Google client ID and an explicitly approved additional client secret were saved in the ignored local files. The API was restarted, and Google accepted the localhost callback and displayed its account chooser. Completing account selection and consent remains a separate sign-in step. Email/SMS provider keys are still required for delivery.

Configure these ignored local files; do not commit secrets:

| File | Required values |
| --- | --- |
| `backend/.env.development.local` | Real `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `ARKESEL_API_KEY` |
| `frontend/.env.development.local` | `VITE_GOOGLE_CLIENT_ID` matching the backend public client ID |

For Google, use a Web application OAuth client. Register `http://localhost:5180` as an authorized JavaScript origin and `http://localhost:5180/auth/google/callback` as an authorized redirect URI. Add any other local origin explicitly if you use it. Configure the consent screen and test users as required by your Google project.

For email, set `EMAIL_FROM` to a sender verified with Resend. For SMS, configure an active Arkesel account and its approved `ARKESEL_SENDER_ID`.

Keep `DISABLE_REGISTRATION_OTP_VERIFICATION=false` so registration verifies contact ownership. No verification bypass or fixed development code is needed.

Restart the API after changing its environment. Start the API with `npm --prefix backend start` and the frontend with `npm run dev`. Existing accounts can sign in with email/phone and password independently of delivery providers; new registration and password recovery require the corresponding provider.

Verified after the code fixes: a temporary parent account logged in through the API, received a token, and loaded its authenticated profile with guardian identity, learner name and class intact. The fixture transaction was rolled back. Automated coverage includes phone password recovery, missing-provider errors, placeholder Google client rejection and successful login while analytics is pending. Provider-backed verification remains pending real credentials.
