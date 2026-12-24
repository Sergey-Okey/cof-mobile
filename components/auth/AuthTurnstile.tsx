// Капча Cloudflare Turnstile внутри WebView.
//
// Важно: Turnstile проверяет hostname страницы, на которой нарисован виджет.
// Если грузить HTML через source={{ html }} без baseUrl, документ живёт на
// origin "null" и Cloudflare отклоняет виджет — вход становится невозможным.
// Поэтому baseUrl = API_URL: документ получает законный origin домена,
// который зарегистрирован в Turnstile-ключе.
//
// Размеры: size: 'flexible' тянется по ширине формы (фиксированные 300px
// на узких экранах вылезали за поля).

import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { API_URL } from '@/lib/api';
import { radius, space, type, weight } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

type TurnstileApi = {
  render: (
    target: HTMLElement,
    options: Record<string, unknown>,
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
};

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SCRIPT_ID = 'cf-turnstile-script';

type AuthTurnstileProps = {
  siteKey: string;
  theme: 'dark' | 'light';
  onToken: (token: string) => void;
  onError: () => void;
};

function buildHtml(siteKey: string, theme: 'dark' | 'light') {
  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <style>
      html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
      body { display: flex; align-items: center; justify-content: center; min-height: 64px; }
      #widget { width: 100%; display: flex; justify-content: center; }
    </style>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
  </head>
  <body>
    <div id="widget"></div>
    <script>
      function post(payload) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      const bootDeadline = Date.now() + 12000;
      function boot() {
        if (!window.turnstile) {
          if (Date.now() >= bootDeadline) {
            post({ type: 'error' });
            return;
          }
          setTimeout(boot, 100);
          return;
        }
        try {
          window.turnstile.render('#widget', {
            sitekey: ${JSON.stringify(siteKey)},
            theme: ${JSON.stringify(theme)},
            language: 'ru',
            size: 'flexible',
            appearance: 'interaction-only',
            retry: 'auto',
            'refresh-expired': 'auto',
            callback: function (token) { post({ type: 'token', token: token }); },
            'expired-callback': function () { post({ type: 'expired' }); },
            'error-callback': function () { post({ type: 'error' }); }
          });
        } catch (error) {
          post({ type: 'error' });
        }
      }
      boot();
    </script>
  </body>
</html>`;
}

export function AuthTurnstile(props: AuthTurnstileProps) {
  if (Platform.OS === 'web') return <WebTurnstile {...props} />;
  return <NativeTurnstile {...props} />;
}

// Web-ветка: тот же скрипт Turnstile рисует виджет прямо в DOM превью.
function WebTurnstile({ siteKey, theme, onToken, onError }: AuthTurnstileProps) {
  const hostRef = useRef<ComponentRef<typeof View> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let widgetId = '';
    let cancelled = false;
    let failedToLoad = false;
    let poll: ReturnType<typeof setTimeout> | undefined;
    let script: HTMLScriptElement | null = null;
    const node = hostRef.current as unknown as HTMLElement | null;

    const fail = () => {
      if (cancelled || failedToLoad) return;
      failedToLoad = true;
      if (poll) clearTimeout(poll);
      setFailed(true);
      onError();
    };
    const timeout = setTimeout(fail, 12000);

    const render = () => {
      if (cancelled || !node || widgetId || failedToLoad) return;
      if (poll) clearTimeout(poll);
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (!api) {
        poll = setTimeout(render, 150);
        return;
      }
      clearTimeout(timeout);
      try {
        widgetId = api.render(node, {
          sitekey: siteKey,
          theme,
          language: 'ru',
          size: 'flexible',
          appearance: 'interaction-only',
          callback: (token: string) => {
            setFailed(false);
            onToken(token);
          },
          'expired-callback': () => onToken(''),
          'error-callback': () => {
            setFailed(true);
            onError();
          },
        });
      } catch {
        setFailed(true);
        onError();
      }
    };

    const loadScript = () => {
      if ((window as unknown as { turnstile?: TurnstileApi }).turnstile) {
        render();
        return;
      }
      script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        script.addEventListener('load', render, { once: true });
        script.addEventListener('error', fail, { once: true });
        document.head.appendChild(script);
      } else {
        script.addEventListener('load', render, { once: true });
        script.addEventListener('error', fail, { once: true });
        render();
      }
    };

    loadScript();

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      if (poll) clearTimeout(poll);
      script?.removeEventListener('load', render);
      script?.removeEventListener('error', fail);
      // A load failure must not retain an inert script for the next retry.
      if (failedToLoad && !(window as unknown as { turnstile?: TurnstileApi }).turnstile) script?.remove();
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (widgetId && api) {
        try {
          api.remove(widgetId);
        } catch {}
      }
    };
  }, [siteKey, theme, onToken, onError, attempt]);

  return (
    <View style={styles.host}>
      <View ref={hostRef} style={styles.webHost} />
      {failed ? (
        <RetryHint
          onRetry={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      ) : <ChallengeStatus />}
    </View>
  );
}

function NativeTurnstile({ siteKey, theme, onToken, onError }: AuthTurnstileProps) {
  const html = useMemo(() => buildHtml(siteKey, theme), [siteKey, theme]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  return (
    <View style={styles.host}>
      <WebView
        key={`turnstile-${attempt}`}
        source={{ html, baseUrl: API_URL }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        style={styles.web}
        containerStyle={styles.web}
        onError={() => {
          setFailed(true);
          onError();
        }}
        onHttpError={() => {
          setFailed(true);
          onError();
        }}
        onMessage={(event) => {
          let payload: { type?: string; token?: string } = {};
          try {
            payload = JSON.parse(event.nativeEvent.data) as { type?: string; token?: string };
          } catch {
            return;
          }
          if (payload.type === 'token') {
            setFailed(false);
            onToken(payload.token || '');
          } else if (payload.type === 'expired') {
            onToken('');
          } else if (payload.type === 'error') {
            setFailed(true);
            onError();
          }
        }} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
      />
      {failed ? (
        <RetryHint
          onRetry={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      ) : <ChallengeStatus />}
    </View>
  );
}

function ChallengeStatus() {
  const { palette } = useTheme();
  return <Text accessibilityLiveRegion="polite" style={[styles.status, { color: palette.textSecondary }]}>Проверяем безопасность…</Text>;
}

function RetryHint({ onRetry }: { onRetry: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable
      onPress={onRetry}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.retry,
        { borderColor: palette.uiBorder },
        pressed ? styles.retryPressed : null,
      ]}
    >
      <Text style={[styles.retryText, { color: palette.text }]}>Повторить проверку</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: {
    alignItems: 'stretch',
    gap: space[2],
  },
  web: {
    height: 72,
    backgroundColor: 'transparent',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  webHost: {
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { fontSize: type.xs, textAlign: 'center' },
  retry: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[4],
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryPressed: {
    opacity: 0.6,
  },
  retryText: {
    fontSize: type.sm,
    fontWeight: weight.medium,
  },
});
