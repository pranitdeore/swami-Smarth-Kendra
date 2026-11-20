# Google Play submission checklist

App package: `org.swamisamarth.manmad.seva`
App name: **स्वामी सेवा मनमाड** (alternative: `Swami Seva Manmad`)

## Store listing copy

### Marathi (short)

> श्री स्वामी समर्थ सेवा केंद्र, मनमाड — पहारे सेवा, पारायण व आरती मान नोंदणी.
> मराठी व इंग्रजी भाषेत, सोप्या पद्धतीने, लॉगिनशिवाय सेवा नोंदवा.

### Marathi (full)

> श्री स्वामी समर्थ सेवा केंद्र, मनमाड येथील अधिकृत सेवा ॲप.
>
> • २४ तासांच्या पहारे सेवेसाठी उपलब्ध वेळ निवडून नोंदणी करा
> • स्वामी चरित्र, दत्त व नवनाथ पारायणाची नोंदणी करा
> • आरती मानासाठी नोंदणी करा
> • आपली नोंदणी संदर्भ क्रमांकाने पहा
> • मराठी आणि इंग्रजी भाषा
>
> सामान्य भक्तांना लॉगिन आवश्यक नाही. सेवा केंद्राच्या अधिकृत व्यवस्थापनासाठी
> स्वतंत्र सुरक्षित प्रवेश आहे. आपली वैयक्तिक माहिती फक्त सेवा केंद्राच्या
> अधिकृत व्यवस्थापनास दिसते.

### English (full)

> The official seva app of Shri Swami Samarth Seva Kendra, Manmad.
>
> • Register for 24-hour Pahare seva slots
> • Register for Swami Charitra, Datta and Navnath Parayan
> • Register for daily Aarti honors
> • Check your registration by reference number
> • Marathi and English interface
>
> Devotees do not need an account. A separate protected login is provided for
> authorized kendra management. Personal details are visible only to that
> management.

Category: **Lifestyle** (alternative: Events). Tags: seva, temple, devotion.

## Assets

- [x] App icon 512×512 PNG (`apps/web/public/assets/branding/icon-512.png` can be
      exported from the official logo assets; Play requires a 32-bit PNG with
      transparency optional)
- [x] Adaptive icon + splash configured in `apps/mobile/app.json`
- [ ] Feature graphic 1024×500 (create from ivory background + official logo,
      no alterations to the logo)
- [ ] Phone screenshots (min 2): Home, Pahare slots, confirmation, Aarti
- [ ] 7" and 10" tablet screenshots if targeting tablets
- [x] Privacy policy content: [PRIVACY-POLICY.md](PRIVACY-POLICY.md) — host it at
      a public URL and use that URL in Play Console

## Play Console steps

1. Create the app; package name `org.swamisamarth.manmad.seva`.
2. App content:
   - Privacy policy URL.
   - **Data safety**: collects name, phone number, village/address and optional
     age/gender for event registration; data is transmitted encrypted; users can
     request deletion by contacting the kendra; no data sold; no ads.
   - Content rating questionnaire (no sensitive content).
   - Target audience: 18+ recommended (or all ages; no child-directed design).
   - Government app: no. Financial features: no. Health: no.
3. Store listing: name, short/full description (above), graphics, contact email
   and phone of the kendra.
4. Release:
   - Internal testing → closed testing → production.
   - Upload the `.aab` from `eas build --profile production`.
   - Use Play App Signing (let EAS generate and store the keystore, then keep a
     secure backup of `credentials.json`).
5. Review the pre-launch report (crashes, accessibility) before production.

## Before you submit

- [ ] `EXPO_PUBLIC_API_URL` points to the production API
- [ ] Production API health check green; migrations applied
- [ ] A real booking created and verified in the dashboard
- [ ] Privacy policy URL live and matching the text in this repository
- [ ] App version and versionCode correct
- [ ] Keystore backed up securely
- [ ] Store listing in Marathi (primary) and English
