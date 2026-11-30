# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## React Native Reusables

This project uses [React Native Reusables](https://reactnativereusables.com/docs/installation/manual)
with NativeWind 5 (`5.0.0-rc.2`), its matching `react-native-css` engine
(`4.0.0-rc.1`), and Tailwind CSS 4. Metro, PostCSS, Babel, TypeScript,
light/dark themes, and the portal host are configured for Expo SDK 58.

The Button and Text components live in `src/components/ui/`. Use the provided
Text component inside Button so its text inherits the button variant's colors:

```tsx
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

<Button onPress={() => console.log('Pressed')}>
  <Text>Continue</Text>
</Button>;
```

The home screen includes a working Button example. Button supports `default`,
`secondary`, `outline`, `destructive`, `ghost`, and `link` variants.

Add more components with:

```bash
npx @react-native-reusables/cli@latest add input
```

The CLI uses `components.json` and the existing `@/*` alias to place components
under `src/components/ui/`. Theme variables and Tailwind's `@theme inline`
utility mappings are in `global.css`, with matching navigation colors in
`src/lib/theme.ts`. Themes follow the system appearance on native and web.

Tailwind 4 uses CSS configuration; there is no `tailwind.config.js`. The stylesheet
imports Tailwind's theme, preflight, and utilities separately so utilities take
precedence over React Native Web defaults. Animations use `tw-animate-css`.
Metro retains `inlineRem: 16`; v5 discovers the stylesheet from the root layout
import and does not use v4's `input` option or Babel/JSX configuration.
Expo Metro's Lightning CSS is pinned to `1.30.1` through an npm override because
the v5 RC's native compiler fails with the AST produced by `1.33.0`. Tailwind's
separate Lightning CSS dependency keeps its required version.

After changing Babel or Metro configuration, restart with a cleared cache:

```bash
npx expo start --clear
```

Validate changes with:

```bash
npm run lint
npm run typecheck
```

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
# pms-mobile-app
