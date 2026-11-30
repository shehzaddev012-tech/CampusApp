import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Star } from 'lucide-react-native';

import { Avatar, EmptyState, PressableScale, Skeleton, Text, TopBar } from '../../components/ui';
import type { AppStackParamList } from '../../navigation/types';
import { backend } from '../../services';
import { useToast } from '../../store/toastStore';
import { GUTTER, useTheme } from '../../theme';
import type { StarredMessage } from '../../types/domain';
import { dayLabel } from '../../utils/chatTime';
import { useChatColors } from './ChatParts';

type Props = NativeStackScreenProps<AppStackParamList, 'Starred'>;

const PAGE = 50;

const preview = (s: StarredMessage) => {
  const m = s.message;
  const a = m.attachment;
  return m.body || (a?.kind === 'image' ? '📷 Photo' : a?.kind === 'audio' ? '🎤 Voice message' : a ? `📄 ${a.name}` : '');
};

/** Every message I starred, newest star first, from all my chats. Tap one to open the chat at that message. */
export function StarredScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const chat = useChatColors();
  const insets = useSafeAreaInsets();
  const show = useToast(s => s.show);
  const [items, setItems] = useState<StarredMessage[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      backend.chat
        .starred()
        .then(r => {
          if (alive) {
            setItems(r);
            setMore(r.length >= PAGE);
          }
        })
        .catch(() => alive && setItems(prev => prev ?? []));
      return () => {
        alive = false;
      };
    }, []),
  );

  const loadMore = async () => {
    const last = items?.[items.length - 1];
    if (!last || !more || loadingMore) {
      return;
    }
    setLoadingMore(true);
    try {
      const r = await backend.chat.starred(last.starredAt);
      setItems(prev => [...(prev ?? []), ...r]);
      setMore(r.length >= PAGE);
    } catch {
      // the next scroll to the end tries again
    } finally {
      setLoadingMore(false);
    }
  };

  const unstar = async (s: StarredMessage) => {
    try {
      await backend.chat.star(s.chat.id, s.message.id, false);
      setItems(prev => (prev ?? []).filter(x => x.message.id !== s.message.id));
    } catch (e) {
      show({ title: 'Could not remove the star', body: e instanceof Error ? e.message : undefined, tone: 'alert' });
    }
  };

  const open = (s: StarredMessage) =>
    navigation.navigate('Chat', { chatId: s.chat.id, title: s.chat.title, kind: s.chat.kind, otherUserId: s.chat.otherUserId ?? undefined, photoUrl: s.chat.otherPhotoUrl, targetId: s.chat.targetId, focusMessageId: s.message.id });

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <TopBar title="Starred messages" onBack={() => navigation.goBack()} />
      <FlatList
        data={items ?? []}
        keyExtractor={s => s.message.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: colors.border }]} />}
        ListEmptyComponent={
          items === null ? (
            <Skeleton height={84} radius={12} />
          ) : (
            <EmptyState icon={Star} title="No starred messages" message="Press and hold a message and choose Star to keep it here. Only you can see your stars." />
          )
        }
        renderItem={({ item: s }) => (
          <View style={styles.row}>
            <PressableScale onPress={() => open(s)} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`${s.message.mine ? 'You' : s.message.senderName} in ${s.chat.title}: ${preview(s)}`} style={styles.main}>
              <Avatar name={s.chat.title} uri={s.chat.otherPhotoUrl} size={40} />
              <View style={styles.text}>
                <View style={styles.line}>
                  <Text variant="smallStrong" numberOfLines={1} style={styles.flex}>
                    {s.message.mine ? 'You' : s.message.senderName}
                    {s.chat.kind !== 'dm' ? `  ›  ${s.chat.title}` : ''}
                  </Text>
                  <Text variant="caption" style={{ color: chat.meta }}>
                    {dayLabel(s.message.createdAt)}
                  </Text>
                </View>
                <Text variant="body" numberOfLines={4} style={{ color: colors.text }}>
                  {preview(s)}
                </Text>
              </View>
            </PressableScale>
            <PressableScale onPress={() => void unstar(s)} scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Remove the star" style={styles.unstar}>
              <Star size={22} color={colors.primary} fill={colors.primary} />
            </PressableScale>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingHorizontal: GUTTER, paddingTop: 8, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, paddingVertical: 12 },
  main: { flex: 1, flexDirection: 'row', gap: 12 },
  text: { flex: 1, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  separator: { height: StyleSheet.hairlineWidth },
  unstar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
