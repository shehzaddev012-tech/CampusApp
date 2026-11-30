import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Check, Search } from 'lucide-react-native';

import { Avatar, Button, EmptyState, Input, PressableScale, Text, TopBar } from '../../components/ui';
import type { AppStackParamList } from '../../navigation/types';
import { backend } from '../../services';
import { useToast } from '../../store/toastStore';
import { GUTTER, useTheme } from '../../theme';
import type { ChatSummary, Person } from '../../types/domain';

type Props = NativeStackScreenProps<AppStackParamList, 'ForwardPicker'>;

const MAX_TARGETS = 5;

type Item =
  | { key: string; type: 'heading'; label: string }
  | { key: string; type: 'chat'; chat: ChatSummary }
  | { key: string; type: 'person'; person: Person };

/** Choose up to five chats or people, then the messages are copied to each of them (with "Forwarded from ..."). */
export function ForwardPickerScreen({ navigation, route }: Props) {
  const { fromChatId, messageIds } = route.params;
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const show = useToast(s => s.show);
  const [q, setQ] = useState('');
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    backend.chat
      .list()
      .then(setChats)
      .catch(() => setChats([]));
  }, []);

  useEffect(() => {
    const t = setTimeout(
      () => {
        backend.chat
          .people(q.trim())
          .then(setPeople)
          .catch(() => setPeople([]));
      },
      q.trim().length === 0 ? 0 : 250,
    );
    return () => clearTimeout(t);
  }, [q]);

  const items = useMemo<Item[]>(() => {
    const needle = q.trim().toLowerCase();
    const mine = (chats ?? []).filter(c => needle === '' || c.title.toLowerCase().includes(needle));
    const talkingTo = new Set((chats ?? []).map(c => c.otherUserId).filter((x): x is string => x !== null));
    const others = people.filter(p => !talkingTo.has(p.uid));
    const out: Item[] = [];
    if (mine.length > 0) {
      out.push({ key: 'h-chats', type: 'heading', label: 'Recent chats' });
      mine.forEach(c => out.push({ key: `c:${c.id}`, type: 'chat', chat: c }));
    }
    if (others.length > 0) {
      out.push({ key: 'h-people', type: 'heading', label: 'People' });
      others.forEach(p => out.push({ key: `p:${p.uid}`, type: 'person', person: p }));
    }
    return out;
  }, [chats, people, q]);

  const toggle = (key: string) => {
    setChosen(prev => {
      if (prev.includes(key)) {
        return prev.filter(k => k !== key);
      }
      if (prev.length >= MAX_TARGETS) {
        show({ title: `You can choose up to ${MAX_TARGETS} chats`, tone: 'info' });
        return prev;
      }
      return [...prev, key];
    });
  };

  const send = async () => {
    if (busy || chosen.length === 0) {
      return;
    }
    setBusy(true);
    try {
      // A person I have never written to gets a chat first.
      const targetIds: string[] = [];
      for (const key of chosen) {
        if (key.startsWith('c:')) {
          targetIds.push(key.slice(2));
        } else {
          targetIds.push((await backend.chat.startDm(key.slice(2))).id);
        }
      }
      const r = await backend.chat.forward(fromChatId, messageIds, targetIds);
      if (r.failed.length > 0) {
        show({ title: r.sent.length > 0 ? `Forwarded to ${r.sent.length}, not to ${r.failed.length}` : 'Could not forward', body: 'A chat may have blocked you, or only admins can write there.', tone: 'alert' });
      } else {
        show({ title: `Forwarded to ${r.sent.length} ${r.sent.length === 1 ? 'chat' : 'chats'}`, tone: 'success' });
      }
      if (r.sent.length > 0 || r.failed.length === 0) {
        navigation.goBack();
      }
    } catch (e) {
      show({ title: 'Could not forward', body: e instanceof Error ? e.message : undefined, tone: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  const Tick = ({ on }: { on: boolean }) => (
    <View style={[styles.tick, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : 'transparent' }]}>{on ? <Check size={16} color={colors.onPrimary} /> : null}</View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <TopBar close title={`Forward ${messageIds.length === 1 ? 'message' : `${messageIds.length} messages`}`} onBack={() => navigation.goBack()} />
      <View style={styles.search}>
        <Input placeholder="Search chats and people" value={q} onChangeText={setQ} icon={Search} />
      </View>
      <FlatList
        data={items}
        keyExtractor={i => i.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 110 }]}
        ListEmptyComponent={chats === null ? <View /> : <EmptyState icon={Search} title="No one found" message="Only chats and students at your university can be found." />}
        renderItem={({ item }) => {
          if (item.type === 'heading') {
            return (
              <Text variant="overline" color="textSecondary" style={styles.heading}>
                {item.label}
              </Text>
            );
          }
          const on = chosen.includes(item.key);
          const name = item.type === 'chat' ? item.chat.title : item.person.name;
          const photo = item.type === 'chat' ? item.chat.otherPhotoUrl : item.person.photoUrl;
          const sub = item.type === 'chat' ? (item.chat.kind === 'dm' ? '' : item.chat.kind === 'society' ? 'Society' : item.chat.kind === 'group' ? 'Study group' : 'Group') : item.person.department;
          return (
            <PressableScale onPress={() => toggle(item.key)} scaleTo={0.98} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={name} style={styles.row}>
              <Avatar name={name} uri={photo} size={44} />
              <View style={styles.text}>
                <Text variant="cardTitle" numberOfLines={1}>
                  {name}
                </Text>
                {sub ? (
                  <Text variant="caption" color="textTertiary" numberOfLines={1}>
                    {sub}
                  </Text>
                ) : null}
              </View>
              <Tick on={on} />
            </PressableScale>
          );
        }}
      />
      <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: insets.bottom + 12 }]}>
        <Button title={chosen.length === 0 ? 'Choose who to send to' : `Send to ${chosen.length} ${chosen.length === 1 ? 'chat' : 'chats'}`} disabled={chosen.length === 0} loading={busy} onPress={() => void send()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  search: { paddingHorizontal: GUTTER, paddingTop: 12 },
  list: { paddingHorizontal: GUTTER, paddingTop: 8, flexGrow: 1 },
  heading: { marginTop: 12, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, minHeight: 56 },
  text: { flex: 1 },
  tick: { width: 26, height: 26, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: GUTTER, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
