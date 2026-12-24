// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  // COF Open UI: route all material effects through the approved shared primitives.
  {
    files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}'],
    ignores: ['components/ui/GlassSurface.tsx', 'components/ui/AppleAuthGlass.ios.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [
          { name: 'expo-glass-effect', message: 'Use GlassSurface/LiquidButton; keep native glass centralized.' },
          { name: 'expo-blur', importNames: ['BlurView', 'default'], message: 'Use GlassSurface; BlurTargetView is allowed for blur sampling.' },
          { name: 'expo-linear-gradient', message: 'Use the approved shared gradient primitive; do not add decorative gradients to screens.' },
        ],
        patterns: [{ group: ['expo-glass-effect/*', 'expo-blur/*', 'expo-linear-gradient/*'], message: 'Do not bypass the central optical design policy with deep imports.' }],
      }],
    },
  },
]);
