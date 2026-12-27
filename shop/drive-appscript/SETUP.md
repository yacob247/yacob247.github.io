# Yacob Digital — Google Drive temporary uploads

This Apps Script service replaces Firebase Storage for Yacob Digital file uploads. Firestore remains the database for orders, messages, products and file metadata. Files are saved in a dedicated folder in the Google Drive account that owns the Apps Script deployment.

## What it does

- Customers upload order files and message attachments through the shop.
- Apps Script verifies the Firebase ID token and checks order ownership.
- Administrators can upload design proofs and product 3D models.
- Files are stored in **Yacob Digital — Temporary Customer Uploads**.
- Files are shared only with the relevant order customer and authorised admin accounts.
- Deleting an order as an administrator permanently deletes its original uploads, message attachments and design proofs.
- Product model files are permanently deleted when their product is deleted.

## Install once

1. Open https://script.google.com/ while signed in to the Google account whose Drive should hold the uploads.
2. Create a new standalone Apps Script project named **Yacob Digital Drive Uploads**.
3. Replace the default Code.gs with the complete Code.gs from this folder.
4. In Project Settings, enable **Show appsscript.json manifest file in editor**, then replace the manifest with the supplied appsscript.json.
5. Select **setupYacobDrive** and click Run. Approve Google Drive and external-request permissions. This creates the dedicated upload folder.
6. Select **Deploy → New deployment → Web app**.
   - Execute as: **Me**.
   - Who has access: **Anyone** (or **Anyone with Google account** if that is the widest option shown).
7. Deploy and copy the web app URL ending in /exec.

## Connect the website

In shop/home.html, replace DRIVE_WEB_APP_URL with the /exec URL from your deployment, then commit and publish that file.

## Deletion behaviour

The admin order delete action calls Apps Script first. The script verifies the administrator, reads the order and its message attachments using the signed-in Firebase token, confirms every Drive file is inside the dedicated Yacob Digital folder, and permanently deletes those files. If Drive deletion fails, the website keeps the order so cleanup can be retried.

## Important

- The Apps Script deployment owner is the Drive owner for these uploads. This is one temporary holding folder in your Drive, not each customer's personal Drive.
- Customers do not receive access to the rest of your Drive. The script shares only files attached to their own order.
- The current Firestore rules must allow the file metadata fields saved by the website. Do not replace your live rules with an archived copy without checking them.
- The Apps Script service is not deployed by a GitHub commit. It needs the one-time setup above.
