# My Expense Tracker

A personal finance web app for recording income and expenses, reviewing monthly summaries, and understanding spending patterns.

## Features

- **Google sign-in** to access a personal dashboard.
- **Income and expense tracking** with amount, category, date, and description.
- **Transaction management** with search and filters.
- **Monthly summaries** for income, expenses, savings, and spending categories.
- **Charts and visual summaries** powered by Chart.js.
- **PDF transaction reports** using jsPDF and jsPDF-AutoTable.
- **Cloud data synchronization** with Firebase Realtime Database.
- **Progressive Web App metadata** through a web app manifest.
- **Responsive interface** for desktop and mobile screens.

## Technology

| Area | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Authentication | Google Identity Services and Firebase Authentication |
| Cloud database | Firebase Realtime Database |
| Charts | Chart.js |
| PDF export | jsPDF and jsPDF-AutoTable |
| Deployment/API | Vercel serverless function |

The frontend uses browser-loaded libraries, so there is no npm build step required for the current static application.

## Run locally

1. Clone the repository:

   ```bash
   git clone https://github.com/JILLELLARAGHUNATH/MyExpenseTracker.git
   cd MyExpenseTracker
   ```

2. Open the project through a local development server. For example, with the VS Code **Live Server** extension, open `index.html` and choose **Open with Live Server**.

3. Configure the Google OAuth client and Firebase project for your own deployment. The browser configuration is defined near the top of `app.js` in `GOOGLE_CLIENT_ID` and `FIREBASE_CONFIG`.

4. In the Google Cloud Console, configure the OAuth consent screen and add the local development host and production domain to the OAuth client's authorized JavaScript origins.

5. Configure Firebase Authentication and Realtime Database. Review and deploy database security rules that restrict each signed-in user to their own data before using real financial information.

6. Configure the Vercel project for the API endpoint in `api/verify-google.js`. Set the `EXPENSE_SESSION_SECRET` environment variable to a strong, private value. Never commit this secret to the repository.

> **Important:** The values in a Firebase browser configuration and a Google OAuth client ID identify the web app; they are not substitutes for security rules. Do not publish private service-account credentials, signing secrets, or other server-side secrets. Use your own cloud project and credentials when deploying a separate instance.

## Deploy to Vercel

1. Import this repository into Vercel.
2. Keep the repository's root directory as the project root.
3. Add the required environment variable `EXPENSE_SESSION_SECRET` in the Vercel project settings.
4. Configure the Google OAuth authorized origins and Firebase authorized domains for the deployed domain.
5. Verify Firebase Authentication and Realtime Database security rules before adding real user data.
6. Deploy the project.

The `api/verify-google.js` file is a Vercel serverless endpoint used to verify Google sign-in credentials and issue an HTTP-only session cookie.

## Project structure

```text
MyExpenseTracker/
├── api/
│   └── verify-google.js
├── css/
│   ├── style.css
│   └── responsive.css
├── index.html
├── app.js
├── responsive-nav.js
├── manifest.json
├── robots.txt
└── sitemap.xml
```

## Privacy and security notes

- Treat transaction records as sensitive personal information.
- Configure Firebase Realtime Database rules to enforce per-user access.
- Keep `EXPENSE_SESSION_SECRET` only in the server-side environment.
- Restrict Google OAuth origins and Firebase authorized domains to the environments you use.
- Test sign-in, data isolation, synchronization, and backup/restore behavior before production use.

## License

No license file is currently provided. Unless a license is added, the repository's contents are not granted an open-source reuse license.
