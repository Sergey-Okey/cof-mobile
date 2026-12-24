import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { BackHandler, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native'
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as WebBrowser from 'expo-web-browser'
import Mail from 'lucide-react-native/icons/mail'

import { AuthButton } from './AuthButton'
import { AuthCheckbox } from './AuthCheckbox'
import { AuthPressable } from './AuthPressable'
import type { AuthDirection } from './AuthContentMotion'
import { AuthScaffold } from './AuthScaffold'
import { AuthTextField } from './AuthTextField'
import { AuthTurnstile } from './AuthTurnstile'
import { GoogleIcon } from './GoogleIcon'
import { radius, space, type, weight } from '@/constants/theme'
import { LOCAL_DEV_ENABLED } from '@/lib/devMode'
import { API_URL, ApiError } from '@/lib/api'
import {
  captchaErrorMessage, confirmPasswordReset, formatCodeInput, formatEmailInput,
  formatNameInput, formatPasswordInput, register, requestPasswordReset, resendVerificationCode,
  validateEmail, validateName, validatePassword, validatePasswordConfirm,
  validateVerificationCode, verifyEmail,
} from '@/lib/auth'
import {
  MOBILE_OAUTH_REDIRECT, authorizationUrl, completeOAuthRedirect, fetchAuthProviders,
  oauthErrorMessage, type OAuthProvider,
} from '@/lib/oauth'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'

type Mode = 'welcome' | 'login' | 'register'
type Stage = 'methods' | 'email' | 'verify' | 'resetRequest' | 'resetConfirm'
type Method = OAuthProvider | 'email'
type Field = 'email' | 'name' | 'password' | 'confirm' | 'terms' | 'code'
type Errors = Partial<Record<Field, string>>
type Input = ComponentRef<typeof TextInput>
type Operation = (token: string) => Promise<void>
const METHOD_KEY = 'cof-last-login-method'

export function AuthPanel({ initialMode }: { initialMode: Mode }) {
  const router = useRouter()
  const { user, devMode, loading, startDev, signIn, applyAuth } = useSession()
  const { palette, resolved } = useTheme()
  const { resetToken } = useLocalSearchParams<{ resetToken?: string }>()
  const [mode, setMode] = useState(initialMode)
  const [direction, setDirection] = useState<AuthDirection>('open')
  const isWelcome = mode === 'welcome'
  const isRegister = mode === 'register'
  const [stage, setStage] = useState<Stage>(resetToken ? 'resetConfirm' : 'methods')
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', terms: false })
  const [pendingEmail, setPendingEmail] = useState('')
  const [code, setCode] = useState('')
  const [resetEmail, setResetEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newConfirm, setNewConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<Method | 'resend' | null>(null)
  const [lastMethod, setLastMethod] = useState<string | null>(null)
  const [providers, setProviders] = useState<Awaited<ReturnType<typeof fetchAuthProviders>>>()
  const [challenge, setChallenge] = useState(false)
  const resume = useRef<((token: string) => void) | null>(null)
  const emailRef = useRef<Input>(null)
  const passwordRef = useRef<Input>(null)
  const confirmRef = useRef<Input>(null)

  useEffect(() => {
    let active = true
    AsyncStorage.getItem(METHOD_KEY).then((value) => {
      if (active) setLastMethod(value)
    }).catch(() => undefined)
    fetchAuthProviders().then((config) => {
      if (active) setProviders(config)
    }).catch(() => undefined)
    return () => {
      active = false
      resume.current = null
    }
  }, [])

  const moveTo = useCallback((next: Stage, motion: AuthDirection = 'forward') => {
    setDirection(motion)
    Keyboard.dismiss()
    resume.current = null
    setChallenge(false)
    setErrors({})
    setMessage('')
    setError('')
    setStage(next)
  }, [])

  const switchMode = useCallback((next: Mode) => {
    moveTo('methods', next === 'welcome' ? 'back' : 'forward')
    setForm((previous) => ({ name: '', email: previous.email, password: '', confirm: '', terms: false }))
    setPendingEmail('')
    setCode('')
    setResetEmail('')
    setNewPassword('')
    setNewConfirm('')
    setMode(next)
  }, [moveTo])

  const goBack = useCallback(() => {
    if (busy) return
    if (challenge) {
      moveTo(stage, 'back')
    } else if (stage === 'methods') {
      switchMode('welcome')
    } else {
      moveTo(stage === 'email' ? 'methods' : 'email', 'back')
    }
  }, [busy, challenge, moveTo, stage, switchMode])

  useFocusEffect(useCallback(() => {
    if (isWelcome) return
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack()
      return true
    })
    return () => listener.remove()
  }, [goBack, isWelcome]))

  const onToken = useCallback((token: string) => {
    if (!token || !resume.current) return
    const action = resume.current
    resume.current = null
    setChallenge(false)
    action(token)
  }, [])
  const onChallengeError = useCallback(() => setError('Проверка не загрузилась. Попробуйте ещё раз.'), [])

  if (devMode) return <Redirect href="/(tabs)/board" />
  if (user) return <Redirect href="/(tabs)" />

  const locked = Boolean(busy || challenge)
  const emailUnavailable = providers?.emailAvailable === false
  const clearError = (field: Field) => {
    setErrors((previous) => ({ ...previous, [field]: '' }))
    setError('')
    setMessage('')
  }

  const validate = (next: Errors) => {
    setErrors(next)
    setError('')
    setMessage('')
    return !Object.values(next).some(Boolean)
  }

  function finish(method: Method) {
    void AsyncStorage.setItem(METHOD_KEY, method).catch(() => undefined)
    router.replace('/(tabs)')
  }

  // Запрашиваем Turnstile только после проверки заполненных полей.
  function run(action: Operation, failure: (cause: unknown) => string, method: Method | 'resend' = 'email', check = true) {
    if (locked) return
    Keyboard.dismiss()
    setMessage('')
    setError('')
    const perform = (token: string) => {
      setBusy(method)
      setError('')
      void action(token)
        .catch((cause) => setError(captchaErrorMessage(cause) || failure(cause)))
        .finally(() => setBusy(null))
    }
    if (check && providers?.turnstileSiteKey) {
      resume.current = perform
      setChallenge(true)
    } else {
      perform('')
    }
  }

  function openVerification(email: string) {
    setPendingEmail(email)
    setCode('')
    moveTo('verify')
  }

  function submit() {
    const email = form.email.trim()
    if (!validate({
      name: isRegister ? validateName(form.name) : '',
      email: validateEmail(email),
      password: validatePassword(form.password, { strict: isRegister }),
      confirm: isRegister ? validatePasswordConfirm(form.password, form.confirm) : '',
      terms: isRegister && !form.terms ? 'Примите условия и политику конфиденциальности.' : '',
    })) return

    run(async (token) => {
      if (isRegister) {
        const result = await register(email, form.password, form.name.trim(), form.terms, token)
        openVerification(result.email || email)
        if (!result.sent) setError('Письмо не отправлено. Запросите код ещё раз.')
      } else {
        try {
          await signIn(email, form.password, token)
          finish('email')
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 403 && /Email verification is required/i.test(cause.message)) {
            openVerification(email)
          } else throw cause
        }
      }
    }, isRegister ? registerErrorText : loginErrorText)
  }

  function startOAuth(provider: OAuthProvider) {
    if (isRegister && !form.terms) {
      setErrors({ terms: 'Примите условия и политику конфиденциальности.' })
      return
    }
    run(async () => {
      const result = await WebBrowser.openAuthSessionAsync(authorizationUrl(provider, isRegister, form.terms), MOBILE_OAUTH_REDIRECT)
      if (result.type === 'cancel' || result.type === 'dismiss') return
      if (result.type !== 'success' || !result.url) throw new Error()
      const outcome = await completeOAuthRedirect(result.url)
      if (outcome.status === 'error') {
        setError(oauthErrorMessage(outcome.reason))
        return
      }
      await applyAuth(outcome.session, outcome.user)
      finish(provider)
    }, () => oauthErrorMessage('failed'), provider, false)
  }

  function confirmCode() {
    if (!validate({ code: validateVerificationCode(code) })) return
    run(async () => {
      const data = await verifyEmail(pendingEmail, code)
      await applyAuth(data.session, data.user)
      finish('email')
    }, verifyErrorText, 'email', false)
  }

  function resend() {
    run(async (token) => {
      const result = await resendVerificationCode(pendingEmail, token)
      if (result.sent) {
        setCode('')
        setErrors({})
        setMessage('Новый код отправлен. Проверьте почту.')
      } else setError('Письмо не отправлено. Попробуйте позже или напишите в поддержку.')
    }, () => 'Не удалось отправить новый код. Попробуйте позже.', 'resend')
  }

  function requestReset() {
    if (!validate({ email: validateEmail(resetEmail) })) return
    run(async (token) => {
      const result = await requestPasswordReset(resetEmail, token)
      setMessage(result.sent
        ? 'Если профиль найден, письмо для восстановления уже отправлено.'
        : 'Если письмо не придёт в течение нескольких минут, напишите в поддержку.')
    }, () => 'Не удалось отправить письмо. Проверьте почту и попробуйте ещё раз.')
  }

  function savePassword() {
    if (!resetToken || !validate({
      password: validatePassword(newPassword),
      confirm: validatePasswordConfirm(newPassword, newConfirm),
    })) return
    run(async () => {
      await confirmPasswordReset(resetToken, newPassword)
      setNewPassword('')
      setNewConfirm('')
      moveTo('email', 'back')
      setMessage('Пароль обновлён. Теперь можно войти.')
    }, () => 'Ссылка устарела или уже использована', 'email', false)
  }

  const titles = {
    methods: isRegister ? 'Регистрация' : 'Вход',
    email: isRegister ? 'Регистрация по почте' : 'Вход по почте',
    verify: 'Проверьте почту',
    resetRequest: 'Сброс пароля',
    resetConfirm: 'Новый пароль',
  }
  const descriptions = {
    resetRequest: 'Пришлём ссылку для смены пароля.',
    resetConfirm: 'Придумайте новый пароль.',
  }
  const primary = stage === 'email' || stage === 'methods'
  const reset = stage === 'resetConfirm'
  const confirm = reset || (isRegister && stage === 'email')
  const password = reset ? newPassword : form.password
  const submitPassword = reset ? savePassword : submit
  const submitLabels = {
    email: isRegister ? 'Создать аккаунт' : 'Войти',
    verify: 'Подтвердить почту',
    resetRequest: 'Отправить письмо',
    resetConfirm: 'Сохранить новый пароль',
  }
  const actions = { email: submit, verify: confirmCode, resetRequest: requestReset, resetConfirm: savePassword }
  const openLegal = (path: string) => void WebBrowser.openBrowserAsync(`${API_URL}${path}`)

  return (
    <AuthScaffold
      title={isWelcome ? 'Умная система планирования' : titles[stage]}
      description={!isWelcome && (stage === 'resetRequest' || reset) ? descriptions[stage] : undefined}
      contentKey={isWelcome ? 'welcome' : mode + ':' + stage}
      direction={direction}
      compact={!isWelcome && (stage === 'email' || reset || challenge)}
      onBack={isWelcome ? undefined : goBack}
    >
      {isWelcome ? (
        <>
          <AuthButton label="Создать аккаунт" onPress={() => switchMode('register')} />
          <AuthButton label="Войти" variant="secondary" onPress={() => switchMode('login')} />
          {LOCAL_DEV_ENABLED && !loading && (
            <AuthPressable subtle style={styles.link} accessibilityRole="button" testID="cof-dev-entry" onPress={startDev}>
              <Text style={[styles.center, styles.emphasis, { color: palette.textSecondary }]}>Dev</Text>
            </AuthPressable>
          )}
        </>
      ) : (
        <>
          {emailUnavailable && primary && (
            <Text style={[styles.center, { color: palette.textSecondary }]}>Вход по почте сейчас недоступен.</Text>
          )}
          {stage === 'methods' && (
            <>
              <AuthMethodButton label={isRegister ? 'Продолжить с Google' : 'Войти через Google'}
                icon={<GoogleIcon />} last={lastMethod === 'google'} loading={busy === 'google'}
                disabled={locked || providers?.google === false} onPress={() => startOAuth('google')} />
              <AuthMethodButton label={isRegister ? 'Продолжить с Яндексом' : 'Войти через Яндекс'}
                icon={<View style={styles.yandex}><Text style={styles.ya}>Я</Text></View>}
                last={lastMethod === 'yandex'} loading={busy === 'yandex'}
                disabled={locked || providers?.yandex === false} onPress={() => startOAuth('yandex')} />
              <AuthMethodButton label={isRegister ? 'Зарегистрироваться по почте' : 'Войти по почте'}
                icon={<Mail size={20} color={palette.background} />} last={lastMethod === 'email'}
                loading={busy === 'email'} disabled={locked || emailUnavailable}
                primary onPress={() => moveTo('email')} />
              {!isRegister && LOCAL_DEV_ENABLED && !loading && <AuthPressable subtle style={styles.link} accessibilityRole="button" testID="cof-dev-entry" onPress={startDev}><Text style={[styles.center, styles.emphasis, { color: palette.textSecondary }]}>Dev</Text></AuthPressable>}
            </>
          )}

          {stage === 'email' && isRegister && (
            <AuthTextField
              label="Ваше имя" value={form.name} autoCapitalize="words" autoComplete="name" maxLength={40}
              error={errors.name} autoFocus editable={!locked}
              onChangeText={(name) => {
                setForm({ ...form, name: formatNameInput(name) })
                clearError('name')
              }}
              returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => emailRef.current?.focus()}
            />
          )}
          {(stage === 'email' || stage === 'resetRequest') && (
            <AuthTextField
              key={stage} ref={emailRef} label="Электронная почта"
              value={stage === 'email' ? form.email : resetEmail}
              keyboardType="email-address" autoComplete="email" maxLength={254}
              error={errors.email} autoFocus={!isRegister} editable={!locked}
              onChangeText={(value) => {
                const email = formatEmailInput(value)
                if (stage === 'email') setForm({ ...form, email })
                else setResetEmail(email)
                clearError('email')
              }}
              returnKeyType={stage === 'email' ? 'next' : 'send'}
              submitBehavior={stage === 'email' ? 'submit' : 'blurAndSubmit'}
              onSubmitEditing={stage === 'email' ? () => passwordRef.current?.focus() : requestReset}
            />
          )}
          {(stage === 'email' || reset) && (
            <AuthTextField
              key={reset ? 'new' : 'password'} ref={passwordRef}
              label={reset ? 'Введите новый пароль' : 'Пароль'} value={password}
              secret autoComplete={confirm ? 'new-password' : 'current-password'} maxLength={128}
              error={errors.password} editable={!locked} autoFocus={reset}
              hint={reset ? 'Минимум 8 символов' : isRegister ? 'От 8 символов, включая цифру и спецсимвол' : undefined}
              onChangeText={(value) => {
                const next = formatPasswordInput(value)
                if (reset) setNewPassword(next)
                else setForm({ ...form, password: next })
                clearError('password')
                clearError('confirm')
              }}
              returnKeyType={confirm ? 'next' : 'go'}
              submitBehavior={confirm ? 'submit' : 'blurAndSubmit'}
              onSubmitEditing={confirm ? () => confirmRef.current?.focus() : submitPassword}
            />
          )}
          {confirm && (
            <AuthTextField
              ref={confirmRef} label={reset ? 'Повторите новый пароль' : 'Повторите пароль'}
              value={reset ? newConfirm : form.confirm} secret autoComplete="new-password" maxLength={128}
              error={errors.confirm} editable={!locked}
              onChangeText={(value) => {
                const next = formatPasswordInput(value)
                if (reset) setNewConfirm(next)
                else setForm({ ...form, confirm: next })
                clearError('confirm')
              }}
              returnKeyType="done" onSubmitEditing={submitPassword}
            />
          )}

          {stage === 'verify' && (
            <>
              <View style={styles.group}>
                <Text style={[styles.center, { color: palette.textSecondary }]}>
                  Код отправлен на <Text style={[styles.emphasis, { color: palette.text }]}>{pendingEmail}</Text>
                </Text>
                <Text style={[styles.center, { color: palette.textSecondary }]}>
                  Введите шестизначный код. Он действует 15 минут.
                </Text>
              </View>
              <AuthTextField
                label="Код подтверждения" placeholder="000000" value={code}
                onChangeText={(value) => {
                  setCode(formatCodeInput(value))
                  clearError('code')
                }}
                keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
                maxLength={6} error={errors.code} editable={!locked} autoFocus onSubmitEditing={confirmCode}
              />
            </>
          )}

          {isRegister && primary && (
            <View style={styles.group}>
              <AuthCheckbox
                value={form.terms} invalid={Boolean(errors.terms)} disabled={locked}
                onChange={(terms) => {
                  if (locked) return
                  setForm({ ...form, terms })
                  clearError('terms')
                }}
              >
                Принимаю{' '}
                <Text accessibilityRole="link" style={{ color: palette.text }} onPress={() => openLegal('/terms')}>
                  Условия использования
                </Text>{' '}и{' '}
                <Text accessibilityRole="link" style={{ color: palette.text }} onPress={() => openLegal('/privacy')}>
                  Политику конфиденциальности
                </Text>.
              </AuthCheckbox>
              {!!errors.terms && <Text accessibilityRole="alert" style={[styles.body, { color: palette.danger }]}>{errors.terms}</Text>}
            </View>
          )}

          {!!message && <Text accessibilityLiveRegion="polite" style={[styles.body, { color: palette.success }]}>{message}</Text>}
          {!!error && <Text accessibilityRole="alert" style={[styles.body, { color: palette.danger }]}>{error}</Text>}
          {challenge && providers?.turnstileSiteKey ? (
            <AuthTurnstile siteKey={providers.turnstileSiteKey} theme={resolved} onToken={onToken} onError={onChallengeError} />
          ) : null}

          {stage !== 'methods' && (
            <View style={styles.actionRow}>
              <View style={styles.grow}>
                <AuthButton
                  label={busy === 'email' ? 'Подождите…' : submitLabels[stage]}
                  disabled={locked || (stage === 'email' && emailUnavailable)}
                  loading={busy === 'email'}
                  onPress={actions[stage]}
                />
              </View>
              {stage === 'email' && !isRegister && (
                <AuthPressable subtle
                  accessibilityRole="button" accessibilityLabel="Забыли пароль?" disabled={locked}
                  style={styles.forgot}
                  onPress={() => {
                    setResetEmail(form.email)
                    moveTo('resetRequest')
                  }}
                >
                  <Text style={[styles.center, styles.emphasis, { color: palette.text }]}>Забыли пароль?</Text>
                </AuthPressable>
              )}
            </View>
          )}

          {primary ? (
            <View style={styles.switchRow}>
              <Text style={[styles.body, { color: palette.textSecondary }]}>{isRegister ? 'Уже есть аккаунт?' : 'Нет аккаунта?'}</Text>
              <AuthPressable subtle
                onPress={() => switchMode(isRegister ? 'login' : 'register')}
                accessibilityRole="link" disabled={locked} style={styles.link}
              >
                <Text style={[styles.body, styles.emphasis, { color: palette.text }]}>
                  {isRegister ? 'Войти' : 'Зарегистрироваться'}
                </Text>
              </AuthPressable>
            </View>
          ) : stage === 'verify' || stage === 'resetRequest' ? (
            <AuthPressable subtle onPress={stage === 'verify' ? resend : goBack} disabled={locked} style={styles.link} accessibilityRole="button">
              <Text style={[styles.center, styles.emphasis, { color: palette.text }]}>
                {stage === 'resetRequest' ? 'Вернуться ко входу' : busy === 'resend' ? 'Отправляем…' : 'Отправить код ещё раз'}
              </Text>
            </AuthPressable>
          ) : null}
        </>
      )}
    </AuthScaffold>
  )
}

function AuthMethodButton({ label, icon, last, loading, disabled, primary, onPress }: {
  label: string; icon: React.ReactNode; last: boolean; loading: boolean;
  disabled: boolean; primary?: boolean; onPress: () => void;
}) {
  const { palette } = useTheme()
  return (
    <View style={styles.group}>
      {last && <Text style={[styles.center, { color: palette.textSecondary }]}>Последний вход</Text>}
      <AuthButton label={label} icon={icon} loading={loading} disabled={disabled}
        variant={primary ? 'primary' : 'secondary'} onPress={onPress} />
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: space[1] },
  body: { fontSize: type.sm, lineHeight: 21 },
  center: { fontSize: type.sm, lineHeight: 21, textAlign: 'center' },
  emphasis: { fontWeight: weight.semibold },
  yandex: { width: 20, height: 20, borderRadius: radius.pill, backgroundColor: '#fc3f1d', alignItems: 'center', justifyContent: 'center' },
  ya: { fontSize: type.xs, fontWeight: weight.bold, color: '#fff' },
  grow: { width: '100%' },
  actionRow: { gap: space[2] },
  forgot: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  switchRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: space[1] },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})

function loginErrorText(cause: unknown): string {
  const status = cause instanceof ApiError ? cause.status : 0
  if (status === 401) return 'Неверная почта или пароль'
  if (status === 403) return 'Не удалось выполнить вход. Проверьте данные аккаунта.'
  if (status === 402) return 'Подписка для этой почты не найдена или истекла'
  if (status && status !== 503) return 'Не удалось выполнить вход'
  return 'Сервис временно недоступен. Попробуйте позже'
}

function registerErrorText(cause: unknown): string {
  const status = cause instanceof ApiError ? cause.status : 0
  if (status === 409) return 'Эта почта уже зарегистрирована'
  if (status === 402) return 'Подписка для этой почты не найдена или истекла'
  if (status === 400) return 'Проверьте имя, почту, пароль и согласие с условиями'
  if (status && status !== 503) return 'Не удалось создать аккаунт'
  return 'Регистрация временно недоступна. Попробуйте позже'
}

function verifyErrorText(cause: unknown): string {
  const status = cause instanceof ApiError ? cause.status : 0
  if (status === 400) return 'Неверный или устаревший код'
  if (status === 429) return 'Слишком много попыток. Запросите новый код'
  if (status === 402) return 'Для входа нужна активная подписка'
  return 'Не удалось подтвердить почту'
}
