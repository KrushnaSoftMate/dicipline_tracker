# Discipline Tracker
    npm install
    npx expo start                              # try it in the APK; the home screen widget does not work in Expo Go
    npm install -g eas-cli && eas login
    eas build -p android --profile preview      # installable APK

- Tap a day to mark it. Long-press to unmark a mistake.
- Progress stays after closing or restarting. Uninstalling or clearing app data erases it.
- Install updates over the old app, keeping the same package name.
- Reminders repeat daily. Test them in the APK build rather than Expo Go.
