import { ActionButton, type ActionButtonProps } from '@/components/ui/ActionButton'

/** Existing callers retain the same auth API and test identifier. */
export function AuthButton(props: Omit<ActionButtonProps, 'testID' | 'accessibilityLabel'>) {
  return <ActionButton {...props} testID="cof-auth-solid-button" />
}
