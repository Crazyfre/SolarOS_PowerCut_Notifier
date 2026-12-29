# UI and navigation fixes

The first-launch swipe bug came from reading the parent stack's `MainTabs` route before its nested tab state existed. Swiping now runs inside each tab's content and reads that tab navigator directly. It works independently of whether another tab icon has been pressed.

Implemented changes:

- Dashboard, History, and Analytics support page swipes from their content, with synchronized icon navigation and no wrapping past the first/last page.
- Page swipes leave headers, tab buttons, both screen edges, and the bottom system navigation area outside the recognizer. Vertical scrolling, cancelled gestures, and unfocused pages do not trigger page changes. RTL swipe direction is supported.
- Android Back actions follow visited tab history; Settings and About retain stack Back handling. Native modal Back closes the station picker.
- Tab-bar height and padding react to safe-area insets for Android gesture navigation and three-button navigation, including larger system fonts. The station picker, Login, and About also respect relevant system insets.
- Android predictive Back is enabled in `app.json`. This requires a rebuilt native app; an existing APK does not receive manifest changes through a JavaScript reload. The installed Expo config plugin's manifest output is tested. This does not establish that every predictive animation is available in the JavaScript stack navigator.
- Completed History records now have a working, accessible Details/Collapse button. The expanded information remains outside that button so its text can be read independently.
- Settings handles keyboard-covered inputs on iOS, allows Save/control taps while the keyboard is open, and uses wrapping alarm-tone choices instead of truncating four long labels into one row.
- Station-picker keys use station IDs, avoiding collisions between identically named stations. Explicit input placeholder colors are honored, header text can shrink within available width, and report download remains disabled until telemetry exists.

Verification: `npm run typecheck`, all **67 tests** (including **14 new UI/navigation tests**), `git diff --check`, and Android production JavaScript export. Navigation tests exercise the installed React Navigation routers; gesture callbacks and native UI boundaries are substituted. They are not device rendering or end-to-end gesture tests.

Before release, check a rebuilt Android app in both system navigation modes: cold launch then swipe to History; swipe to Analytics and back; alternate swipes and icon taps; vertically scroll/pull to refresh; use edge Back and button Back from About/Settings; close the station picker with Back; verify Cancel/tab buttons above the system bar; and save a focused Settings input with the keyboard visible. Repeat with larger fonts. Physical-device/emulator verification and a full native APK build were not performed in this UI task.

The inset handling follows [React Navigation safe-area guidance](https://reactnavigation.org/docs/handling-safe-area/). Predictive Back configuration follows [Expo's Android configuration](https://docs.expo.dev/versions/latest/config/app/#predictivebackgestureenabled). Android explains how [edge-to-edge layouts differ around system bars](https://developer.android.com/develop/ui/views/layout/edge-to-edge).
