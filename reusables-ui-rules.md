# React Native Reusables UI & Design Standards

Reference documentation: [React Native Reusables](https://reactnativereusables.com/)

## Core Rule: Reusables First
Every UI screen, layout, form, modal, dialog, navigation element, data display, and interactive control **must** be built using **React Native Reusables** components (`@rn-primitives/*` and local reusable components under `components/ui/`).

- **Do not** hand-roll raw `Modal`, custom `Pressable` buttons, custom checkboxes/switches/tabs/dialogs/sheets, or one-off UI primitives when a React Native Reusables component exists.
- **Check `components/ui/` first** before creating any new UI element.
- If a component is missing from `components/ui/`, add it via the React Native Reusables CLI (`npx @react-native-reusables/cli@latest add <component>`) rather than writing a custom replacement.

## Component Usage Guidelines
1. **Forms & Inputs:** Use Reusables `Input`, `Textarea`, `Label`, `Checkbox`, `RadioGroup`, `Switch`, `Select`, and form wrappers instead of raw `TextInput` or custom toggles.
2. **Actions & Feedback:** Use Reusables `Button`, `Badge`, `Alert`, `AlertDialog`, `Dialog`, `Toast` / notifications, `Progress`, and `Skeleton` for loading states.
3. **Layout & Surfaces:** Use Reusables `Card` (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`), `Separator`, `Accordion`, `Tabs`, `Table`, and `Avatar` for structured views.
4. **Overlays & Menus:** Use Reusables `DropdownMenu`, `ContextMenu`, `Popover`, and `Tooltip` instead of custom floating menus.

## Styling & Architecture Rules
- **Styling:** Style components using utility classes (`className`) consistent with the project's Tailwind / NativeWind setup and theme tokens defined in `global.css`.
- **Composition:** Compose screens by combining small, clean React Native Reusables building blocks instead of duplicating layout markup across screens.
- **Variants:** Use `class-variance-authority` (`cva`) and the shared `cn()` utility (`lib/utils.ts`) when extending a reusable component with project-specific variants.
- **Accessibility & States:** Preserve disabled, loading, focused, and pressed states from the underlying primitives—never strip accessibility props or state handlers.

## Workflow for New Screens & Features
1. Break down the UI into reusable blocks and map each element to a React Native Reusables component.
2. Install missing components via `@react-native-reusables/cli` before implementing the screen.
3. Keep domain/business logic separate from presentational components under `components/ui/`.
4. Verify TypeScript (`npm run typecheck`) and layout responsiveness across screen sizes.
