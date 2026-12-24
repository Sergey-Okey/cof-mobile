import { Redirect } from 'expo-router';

// Корень веб-адреса «/»: без этого экрана expo-router резолвит «/» через
// unstable_settings.anchor('(tabs)') в TabLayout, который при загрузке сессии
// (loading) возвращает null — на web Metro-режиме редирект из-под null не
// срабатывает и корень остаётся пустым (#121212). Отдельный экран «/» без
// session-гейта отправляет в таб-стек сразу после монтирования.
// Anchor в app/_layout.tsx оставлен для native-входов (deep link).
export default function IndexRedirect() {
  return <Redirect href="/(tabs)/board" />;
}
