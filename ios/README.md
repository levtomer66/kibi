# Kibi for iPhone

A native app in Swift and SwiftUI. It uses the website's API (`https://kibi.hatom.im/api/…`), so nothing on the server
is special for it. It needs iOS 18, and Xcode 27 to build. The only package is MapLibre Native.

## Run it

Open `Kibi.xcodeproj` and press Run, or:

    scripts/build.sh <simulator id>       # builds the app and its tests, prints only problems

The address of the server is `KibiAPI` in `Info.plist`, and nowhere else.

## Put it on your own iPhone

Checked on Apple's pages on 1 January 2027. Signing in to Xcode is for the owner to do.

| Way | Cost | What it means |
| --- | --- | --- |
| Free Apple account | $0 | Stops after 7 days, then install again from this Mac. Up to 3 phones. |
| Developer Program, TestFlight | $99 a year | Each build lasts 90 days. The family installs it with a link. |
| Developer Program, App Store | $99 a year | Apple reviews it. The Hebrew name may be refused as rude; "Kibi" is safer. |

For the free way, connect the iPhone and run `scripts/phone.sh`. Run it again after 7 days. Do not choose a team in the
project itself: that would tie `im.hatom.kibi` to the free account.

## Tests

    npm run build                                        # once, in the folder above
    scripts/servers.sh                                   # the mock, the website and a proxy, on ports 4111, 3211 and 3311
    scripts/build.sh <id>
    xcodebuild test-without-building -project Kibi.xcodeproj -scheme Kibi -derivedDataPath build \
      -destination "id=<id>" -parallel-testing-enabled NO -only-testing:KibiTests
    scripts/uitest.sh <id>                               # two simulators at a time, pictures in build/shots

- Unit tests read the real responses in `../tests/fixtures` and compare with the TypeScript code through
  `KibiTests/Golden`. After a change in `lib/`, run `npx tsx ios/scripts/golden.ts` in the folder above.
- `scripts/proxy.mjs` changes the mock's answers by the first word of the address: `live`, `later`, `prices`, `two`, `soon`.
- In debug builds these environment variables help: `KIBI_API`, `KIBI_MAP_STYLE`, `KIBI_RESET`, `KIBI_SAVED`, `KIBI_RIDES`, `KIBI_OFFLINE`.

## Where things are

- `Kibi/Logic`: the same rules as `lib/` of the website. **Change both together**: prices, estimates, wording.
- `Kibi/App`: state (`AppModel`), what is kept on the phone (`Store`), location, reminders, colours.
- `Kibi/Views`: one file per screen.

## Choices

- **MapLibre, not Apple Maps**: the same map, colours and Hebrew names as the website, free, and the credits stay true.
- **The phone's own Hebrew font**, so that text follows the size chosen in the phone's settings.
- **Reminders are made by the phone itself.** No server and no push address. They follow the timetable.
- **"Get off soon" works only while the app is open.** Working with the phone locked needs background location: ask the owner first.
- **Shared trips** are links to the website. iPhone opens them in Safari, because opening them in the app needs the paid program.
  `kibi://trip#…` opens the app, and the tests use it.
