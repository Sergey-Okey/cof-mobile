import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Screen } from '@/components/ui/Screen';
import { colors, radius, space, type, weight } from '@/constants/theme';

type Message = {
  id: string;
  role: 'agent' | 'user';
  text: string;
};

const suggestions = ['План на день', 'Что просрочено?', 'Напомни в 18:00'];

export default function TimiScreen() {
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'agent',
      text: 'Я рядом. Скажите, что сделать: собрать план, показать напоминания или разобрать входящие.',
    },
  ]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, role: 'user', text },
      {
        id: `agent-${Date.now()}`,
        role: 'agent',
        text: 'Понял. Здесь будет настоящий ответ Тими — подключим, как только перенесём вход и данные.',
      },
    ]);
  };

  return (
    <Screen>
      <View style={styles.head}>
        <View style={styles.orb}>
          <SymbolView
            name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' } as never}
            tintColor={colors.textInverse}
            size={22}
          />
        </View>
        <View style={styles.headCopy}>
          <Text style={styles.title}>Тими</Text>
          <Text style={styles.subtitle}>Работает на DeepSeek</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.feed}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((message) => (
          <View
            key={message.id}
            style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.agentBubble]}
          >
            <Text style={styles.bubbleText}>{message.text}</Text>
          </View>
        ))}

        <View style={styles.chips}>
          {suggestions.map((chip) => (
            <Pressable key={chip} onPress={() => setDraft(chip)} style={styles.chip}>
              <Text style={styles.chipText}>{chip}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Спросите Тими…"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          multiline
        />
        <Pressable onPress={send} style={styles.send}>
          <SymbolView
            name={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' } as never}
            tintColor={colors.textInverse}
            size={18}
          />
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingTop: space[3],
    paddingBottom: space[4],
  },
  orb: {
    width: space[11],
    height: space[11],
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headCopy: {
    gap: space[1],
  },
  title: {
    color: colors.text,
    fontSize: type['2xl'],
    fontWeight: weight.bold,
    letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: type.sm,
  },
  feed: {
    gap: space[2],
    paddingBottom: space[4],
  },
  bubble: {
    maxWidth: '86%',
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
  },
  agentBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.surface2,
  },
  bubbleText: {
    color: colors.text,
    fontSize: type.md,
    lineHeight: type.md * 1.4,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    marginTop: space[1],
  },
  chip: {
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    backgroundColor: colors.surface,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: type.sm,
    fontWeight: weight.semibold,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[2],
    paddingBottom: space[2],
  },
  input: {
    flex: 1,
    maxHeight: space[10] * 3,
    minHeight: space[12],
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[3],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: type.md,
  },
  send: {
    width: space[11],
    height: space[11],
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
