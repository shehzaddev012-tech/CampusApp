import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FileText, Image as ImageIcon, Link2 } from 'lucide-react-native';

import { EmptyState, PressableScale, Skeleton, Text, TopBar } from '../../components/ui';
import type { AppStackParamList } from '../../navigation/types';
import { backend } from '../../services';
import { useToast } from '../../store/toastStore';
import { GUTTER, useTheme } from '../../theme';
import type { ChatMediaItem, ChatMediaType } from '../../types/domain';
import { dayLabel } from '../../utils/chatTime';
import { ImageViewer, fileSize, useChatColors } from './ChatParts';

type Props = NativeStackScreenProps<AppStackParamList, 'ChatMedia'>;

const TABS: { type: ChatMediaType; label: string; icon: typeof ImageIcon; empty: string }[] = [
  { type: 'media', label: 'Media', icon: ImageIcon, empty: 'Pictures shared in this chat show up here.' },
  { type: 'docs', label: 'Documents', icon: FileText, empty: 'PDF, Word, Excel and PowerPoint files shared here show up here.' },
  { type: 'links', label: 'Links', icon: Link2, empty: 'Links shared in this chat show up here.' },
];

const COLUMNS = 3;
const GAP = 3;

/** Every picture, document and link shared in one chat, newest first. Only what you are allowed to see in the chat is listed. */
export function ChatMediaScreen({ navigation, route }: Props) {
  const { chatId, title, kind, otherUserId, photoUrl, targetId } = route.params;
  const { colors } = useTheme();
  const chat = useChatColors();
  const insets = useSafeAreaInsets();
  const show = useToast(s => s.show);
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<ChatMediaType>('media');
  const [items, setItems] = useState<ChatMediaItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const tile = Math.floor((width - GUTTER * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  useEffect(() => {
    let alive = true;
    setItems(null);
    setMore(false);
    backend.chat
      .media(chatId, tab)
      .then(r => {
        if (alive) {
          setItems(r.items);
          setMore(r.more);
        }
      })
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [chatId, tab]);

  const loadMore = useCallback(async () => {
    const last = items?.[items.length - 1];
    if (!last || !more || loadingMore) {
      return;
    }
    setLoadingMore(true);
    try {
      const r = await backend.chat.media(chatId, tab, last.createdAt);
      setItems(prev => [...(prev ?? []), ...r.items]);
      setMore(r.more);
    } catch {
      // the next scroll to the end tries again
    } finally {
      setLoadingMore(false);
    }
  }, [items, more, loadingMore, chatId, tab]);

  const open = (url: string) => {
    Linking.openURL(url).catch(() => show({ title: 'Could not open it', body: 'No app on this phone can open this.', tone: 'alert' }));
  };

  const goTo = (m: ChatMediaItem) => navigation.navigate('Chat', { chatId, title, kind, otherUserId, photoUrl, targetId, focusMessageId: m.id });

  const current = TABS.find(t => t.type === tab) as (typeof TABS)[number];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <TopBar title="Media, links and documents" onBack={() => navigation.goBack()} />
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map(t => {
          const on = t.type === tab;
          return (
            <PressableScale
              key={t.type}
              onPress={() => setTab(t.type)}
              scaleTo={0.96}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
              style={[styles.tab, { backgroundColor: on ? colors.primary : colors.surfaceAlt }]}>
              <Text variant="smallStrong" style={{ color: on ? colors.onPrimary : colors.text }}>
                {t.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      <FlatList
        key={tab}
        data={items ?? []}
        keyExtractor={i => i.id}
        numColumns={tab === 'media' ? COLUMNS : 1}
        columnWrapperStyle={tab === 'media' ? { gap: GAP } : undefined}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        ItemSeparatorComponent={tab === 'media' ? () => <View style={{ height: GAP }} /> : () => <View style={[styles.separator, { backgroundColor: colors.border }]} />}
        ListEmptyComponent={items === null ? <Skeleton height={84} radius={12} /> : <EmptyState icon={current.icon} title={`No ${current.label.toLowerCase()} yet`} message={current.empty} />}
        ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} style={styles.more} /> : undefined}
        renderItem={({ item: m }) => {
          const a = m.attachment;
          if (tab === 'media' && a?.thumbUrl) {
            return (
              <PressableScale onPress={() => setViewing(a.url)} onLongPress={() => goTo(m)} scaleTo={0.97} accessibilityRole="imagebutton" accessibilityLabel={`Picture from ${m.mine ? 'you' : m.senderName}, ${dayLabel(m.createdAt)}. Press and hold to show it in the chat.`}>
                <Image source={{ uri: a.thumbUrl }} style={{ width: tile, height: tile, backgroundColor: chat.quoteTheirs }} resizeMode="cover" />
              </PressableScale>
            );
          }
          if (tab === 'docs' && a) {
            return (
              <PressableScale onPress={() => open(a.url)} onLongPress={() => goTo(m)} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`Open ${a.name}`} style={styles.row}>
                <View style={[styles.icon, { backgroundColor: chat.doc }]}>
                  <FileText size={22} color="#FFFFFF" />
                </View>
                <View style={styles.text}>
                  <Text variant="cardTitle" numberOfLines={2}>
                    {a.name}
                  </Text>
                  <Text variant="caption" color="textTertiary">
                    {fileSize(a.bytes)} · {m.mine ? 'You' : m.senderName} · {dayLabel(m.createdAt)}
                  </Text>
                </View>
              </PressableScale>
            );
          }
          if (tab === 'links') {
            return (
              <View style={styles.linkBlock}>
                <Text variant="caption" color="textTertiary">
                  {m.mine ? 'You' : m.senderName} · {dayLabel(m.createdAt)}
                </Text>
                {m.links.map(link => (
                  <PressableScale key={link} onPress={() => open(link)} scaleTo={0.985} accessibilityRole="link" accessibilityLabel={`Open ${link}`} style={styles.link}>
                    <Link2 size={18} color={colors.primary} />
                    <Text variant="body" numberOfLines={2} style={[styles.flex, { color: colors.primary }]}>
                      {link}
                    </Text>
                  </PressableScale>
                ))}
                <PressableScale onPress={() => goTo(m)} scaleTo={0.985} accessibilityRole="button" accessibilityLabel="Show in the chat">
                  <Text variant="small" color="textSecondary" numberOfLines={2}>
                    {m.body}
                  </Text>
                </PressableScale>
              </View>
            );
          }
          return null;
        }}
      />
      <ImageViewer uri={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: GUTTER, paddingTop: 12, paddingBottom: 4 },
  tab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  list: { paddingHorizontal: GUTTER, paddingTop: 12, flexGrow: 1 },
  separator: { height: StyleSheet.hairlineWidth },
  more: { marginVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  icon: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  flex: { flex: 1 },
  linkBlock: { paddingVertical: 12, gap: 6 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
});
