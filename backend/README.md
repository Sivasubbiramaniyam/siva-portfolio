# Portfolio Contact Backend

## Local Express server

1. Copy `backend/.env.example` to `backend/.env`.
2. Enter your SMTP credentials and receiver email.
3. Install dependencies: `npm install --prefix backend`
4. Start: `npm --prefix backend run dev`
5. Serve the website on a local server, such as `python -m http.server 4173`.

The form sends `POST http://localhost:3001/api/contact` whenever the portfolio is opened on `localhost` or `127.0.0.1`.

## Gmail SMTP

1. Enable 2-Step Verification on the Gmail account.
2. Create a Gmail App Password.
3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER` to the Gmail address, and `SMTP_PASS` to the App Password.
4. Set `RECEIVER_EMAIL` to the address that should receive messages.
5. Never put an App Password or regular SMTP password in frontend code.

For another provider, change `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and optionally `SMTP_FROM`.

## Netlify deployment

1. Install root dependencies: `npm install`
2. Deploy with Netlify, or run `npm run dev` for the Netlify local environment.
3. In Netlify: **Site configuration > Environment variables**, add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `RECEIVER_EMAIL`, and `CONTACT_ALLOWED_ORIGIN`.
4. Set `CONTACT_ALLOWED_ORIGIN` to the deployed origin, for example `https://your-site.netlify.app`.
5. Redeploy after changing environment variables.

The frontend posts to `/api/contact`; `netlify.toml` redirects it to `/.netlify/functions/contact`.
