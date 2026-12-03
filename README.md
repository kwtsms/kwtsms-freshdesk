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
2. In Freshdesk, open **Admin > Apps**, then **Manage Apps**, and click **Go to Developer Portal**. The first time, accept the developer terms and fill in the short publisher form.
3. Open **Custom Apps**, click **Create New App**, and choose **Custom App**.
4. Upload `kwtsms_freshdesk.zip`, name the app, and click **Save and Continue**.
5. Add an overview and a short description, then click **Save and Continue**.
6. Add a support email and click **Save and Publish**. The app is ready for your account at once.
7. Back in Freshdesk, open **Admin > Apps > Manage Apps**, choose **Custom**, and click **Install** next to kwtSMS.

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

1.1.0

## License

MIT
