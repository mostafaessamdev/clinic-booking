# Lumen Dental Studio — booking demo

A working booking flow for a **fictional** dental clinic. Built as a portfolio demo: it shows what a small clinic
actually needs from a website, not just a brochure page.

**This is a demo.** Lumen Dental Studio does not exist. The address, phone number and prices are invented, and no
booking is sent anywhere: everything is stored in the visitor's own browser.

## What works

- **Patient side:** pick a treatment, see the free slots for the next ten days, take one, leave a name and mobile
  number, and get a booking reference.
- **No double booking:** a taken slot is greyed out and disabled for the next visitor, and cancelling a booking
  puts the slot back.
- **Staff side:** the Staff tab lists the chosen day's appointments, lets the front desk mark a patient as arrived
  or cancel the appointment, and keeps counts of booked, arrived, cancelled and free slots.
- **WhatsApp confirmation:** the confirmation screen builds a `wa.me` link with the reference, treatment, date,
  time, name and number pre-filled, so the clinic can send it from its own phone.
- **Phone first:** laid out at 390 px, thumb-sized tap targets, one action per screen.

## How it works

- No framework, no build step, no network calls. `index.html`, `styles.css`, `app.js`.
- State lives in `localStorage` under `lumen-demo-v1`, so bookings survive a refresh and stay in sync between two
  tabs of the same browser (the `storage` event re-renders the open tab).
- Opening hours and slot length are constants at the top of `app.js` (`CLINIC`), so a real clinic's hours are a
  one-line change. Friday is closed; same-day bookings need 45 minutes' notice.
- The staff view is a hash route (`#/staff`) in the same app, which is how a real build would start before the
  front desk view moved behind a login.

## Running it

Open `index.html`, or serve the folder:

```bash
python3 -m http.server 8000
```

## Notes for a real build

What is demo-only and would change for a paying clinic: bookings would live in a database behind an API, the staff
view would sit behind a login, the WhatsApp message would go out through the clinic's own WhatsApp Business number,
and the patient would get an SMS reminder the day before.
