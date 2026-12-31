# Site Expenses

A phone web app for construction site accounts. It works with no internet and syncs to your own Google Sheet and Google Drive.

- `index.html`, `app.js`, `sw.js`: the app. No build step.
- `config.js`: optional place for your Google web app link
- `setup/Code.gs`: the script that runs in your Google account

## 1. Put the app on GitHub Pages
1. On github.com create a new repository, for example `site-expenses`. On the free plan it must be **Public**.
2. Press **Add file > Upload files** and drop in everything from this folder, including the `setup` folder. Commit.
3. Open **Settings > Pages**. Choose **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
4. After a few minutes the app is at `https://YOUR-NAME.github.io/site-expenses/`.

Until you do step 2 below, the app runs as a trial with sample data and the logins
`owner / owner123` and `engineer / engineer123`. You can send that link to your client as a demo.
Each person's trial entries stay on their own phone.

## 2. Set up Google Sheets and Drive
Use the Google account that should own the data. A separate account for the business is best.
1. Open script.google.com with that account and press **New project**.
2. Delete what is there, paste all of `setup/Code.gs`, and save.
3. Choose the function **setup** at the top and press **Run**. Google asks for permission to use your Sheets and Drive.
   Because this is your own script, Google may show "Google hasn't verified this app": choose **Advanced**, then continue.
   It creates a Sheet called `Site Expenses data` and a Drive folder called `Site Expenses`.
4. Press **Deploy > New deployment**, type **Web app**. Set *Execute as* to **Me** and *Who has access* to **Anyone**. Deploy.
5. Copy the web app link. It ends with `/exec`.
6. **Straight away**, open the app, press **Connect Google Sheet**, paste the link, and log in with `owner` / `owner123`.
   The app makes you choose your own password before anything else.

To save people typing the link, you can paste it into `config.js` on GitHub **after** you have changed the owner password.

## 3. Add your team
Open **More > Team > Add person**. Give each person a username and a starting password. They choose their own at first login.
On each phone, open the link and choose **Add to Home screen**. iPhones may clear saved data of websites that are not on the Home screen.

## How it works
- Every entry is saved on the phone first. It goes to Google by itself when there is internet, or when you press **Sync**.
- The Sheet has a tab for each kind of entry: Sites, Purchases, Payments, Customer funds and so on.
  **Make changes in the app, not in the Sheet.** Typing in the Sheet does not reach the phones.
- Every site gets a Drive folder: Material bills, Site plans, Site photos, Customer images, Other documents, Owner documents. You can add more.
- If two people change the same entry, the app shows both and asks which one to keep.

| | Owner | Site engineer |
|---|---|---|
| Purchases | Add, edit, approve | Add; edit own until approved |
| Materials, vendors, deliveries, files | Everything | See and add |
| Contracts | Everything | See |
| Customer funds, payments, budget, Owner documents, team | Everything | Cannot see |

The script in your Google account enforces these rules, not only the screens.

## Good to know
- Do not log out or clear the browser while entries still say "to send".
- One phone keeps entries readable to whoever can unlock it. Log out before giving a phone away.
- Forgot the owner password? In Apps Script, run **resetOwnerPassword**, then log in with `owner123` and change it at once.
- If you change `Code.gs` later: **Deploy > Manage deployments > Edit > New version**. This keeps the same link.

## Website enquiries

The LPK website sends its enquiry form to the same Google link (`SAVE_TO` in `js/main.js` of the website). It can only add an enquiry, at most 60 an hour and 5 a day from one number. Only owners see enquiries in the app.
