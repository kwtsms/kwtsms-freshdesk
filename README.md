<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme-header-dark.png">
  <img alt="kwtSMS for Freshdesk" src=".github/assets/readme-header-light.png">
</picture>

# kwtSMS for Freshdesk

[![Version](https://img.shields.io/badge/version-1.1.0-blue.svg)](https://github.com/kwtsms/kwtsms-freshdesk/releases/tag/v1.1.0)
[![Platform](https://img.shields.io/badge/platform-Freshdesk-green.svg)](https://www.freshworks.com/apps/)
[![FDK](https://img.shields.io/badge/platform-v3.0-orange.svg)](https://developers.freshworks.com/docs/app-sdk/v3.0/)
[![License](https://img.shields.io/badge/license-MIT-brightgreen.svg)](LICENSE)
[![kwtSMS](https://img.shields.io/badge/SMS%20Gateway-kwtSMS-0066cc.svg)](https://www.kwtsms.com)

kwtSMS for Freshdesk integrates the [kwtSMS](https://www.kwtsms.com) SMS gateway with Freshdesk. Send automatic SMS notifications to customers and admins on ticket events, and let agents send manual SMS directly from the ticket sidebar.

All kwtSMS integrations: [kwtsms.com/integrations](https://www.kwtsms.com/integrations/)

## Features

- **Automatic SMS notifications** for customers on ticket creation, status changes, and agent replies
- **Admin SMS notifications** on new tickets, high-priority tickets, and priority escalations
- **Ticket sidebar** for agents to send manual SMS directly from any ticket
- **English and Arabic support** with RTL layout and bilingual SMS templates
- **Smart send pipeline** with phone normalization, validation, coverage check, deduplication, and batch sending
- **Customizable templates** with dynamic placeholders (ticket ID, subject, status, agent name, company name)
- **Dashboard** with real-time balance, message stats, gateway status, and recent activity
- **Notification controls** to toggle each customer and admin notification independently
- **SMS logs** with instant filtering by event type and status
- **Gateway test** to verify your connection with a test SMS before going live
- **Daily auto-sync** for balance, sender IDs, and country coverage
- **Test mode** to queue SMS without delivery during setup

## Requirements

- A [kwtSMS](https://www.kwtsms.com) account with API access
- SMS credits in your kwtSMS account
- A registered sender ID (KWT-SMS is for testing only)

## Installation

The app is in review for the Freshworks Marketplace. Until it is listed, install it as a custom app in your own Freshdesk account. Custom apps are private to your account and need no Freshworks review.

1. Download `kwtsms_freshdesk.zip` from the [latest release](https://github.com/kwtsms/kwtsms-freshdesk/releases/latest).
2. In Freshdesk, go to **Admin > Support operations > Apps**. Under **Build your own apps**, click **Build it yourself**.
3. On the **Custom App** tab, click **+ Create New App**, choose **Custom App**, and select your Freshdesk account.
4. Under **Upload Zip file**, click **Upload App file** and select `kwtsms_freshdesk.zip`. Name the app and click **Save and Continue**.
5. Click **Save and Test**, then **Promote to Live**. The app shows under **Manage Apps > Custom Apps**. Install it from there.

Freshworks steps: [Publish a custom app](https://developers.freshworks.com/docs/app-sdk/v3.0/common/app-submission-process/custom-apps/).

Then set it up:

1. Enter your kwtSMS API username and password (only 2 fields)
2. Open the app, go to Settings, and configure sender ID, company name, and country code
3. Go to Notifications and toggle which SMS notifications to enable
4. Enable the SMS gateway in Settings

## Support

- Website: [www.kwtsms.com](https://www.kwtsms.com)
- Support: [www.kwtsms.com/support.html](https://www.kwtsms.com/support.html)

## Privacy and Terms

- [Privacy Policy](https://www.kwtsms.com/privacy.html)
- [Usage Policy](https://www.kwtsms.com/policy.html)

## Version

0.8.0

## License

MIT
