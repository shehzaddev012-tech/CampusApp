import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Archive, ArchiveRestore, BellOff, Mail, MailOpen, MessageCircle, MessageSquarePlus, Pin, PinOff, Search, Star, Trash2, Volume2, X } from 'lucide-react-native';

import { Avatar, EmptyState, IconButton, PressableScale, Skeleton, Text, TopBar } from '../../components/ui';
import type { AppStackParamList } from '../../navigation/types';
import { backend } from '../../services';
import { useToast } from '../../store/toastStore';
import { GUTTER, useTheme } from '../../theme';
import type { ChatSearchHit, ChatStatePatch, ChatSummary } from '../../types/domain';
import { listTime } from '../../utils/chatTime';
import { confirm } from '../../utils/confirm';
import { firstName } from '../../utils/comingSoon';
import { useChatColors } from './ChatParts';
import { MuteSheet, OptionSheet, type MuteChoice, type SheetOption } from './ChatSheets';

type Props = NativeStackScreenProps<AppStackParamList, 'Chats'>;

const KIND: Record<ChatSummary['kind'], string> = { dm: '', society: 'Society', group: 'Study group', custom: 'Group' };
type Filter = 'all' | 'unread' | 'personal' | 'groups';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'personal', label: 'Personal' },
  { id: 'groups', label: 'Groups' },
];

type Item =
  | { key: string; type: 'archived' }
  | { key: string; type: 'chat'; chat: ChatSummary }
  | { key: string; type: 'heading'; label: string }
  | { key: string; type: 'hit'; hit: ChatSearchHit };

/** The list of chats, in the WhatsApp way: search, filters, pinned chats on top, an "Archived" row, and a long press for what to do with a chat. */
export function ChatsScreen({ navigation, route }: Props) {
  const archivedMode = route.params?.archived === true;
  const { colors, typography, shadow } = useTheme();
  const chat = useChatColors();
  const insets = useSafeAreaInsets();
  const show = useToast(s => s.show);
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [archivedInfo, setArchivedInfo] = useState({ count: 0, unread: 0 });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sheetFor, setSheetFor] = useState<ChatSummary | null>(null);
  const [muteFor, setMuteFor] = useState<ChatSummary | null>(null);
  const [hits, setHits] = useState<ChatSearchHit[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);

  const load = useCallback(
    () =>
      backend.chat
        .chats(archivedMode ? 'archived' : 'main')
        .then(r => {
          setChats(r.chats);
          setArchivedInfo(r.archived);
        })
        .catch(() => setChats(prev => prev ?? [])),
    [archivedMode],
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const refresh = () => alive && void load();
      refresh();
      const unsubscribe = backend.chat.onNudge(refresh); // a new message anywhere, or a change on my other phone: refresh the list now
      let ticks = 0;
      const t = setInterval(() => {
        ticks += 1;
        if (!backend.chat.isLive() || ticks % 4 === 0) {
          refresh();
        }
      }, 8000);
      return () => {
        alive = false;
        unsubscribe();
        clearInterval(t);
      };
    }, [load]),
  );

  // Searching the text of messages, once there are two letters.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setSearchBusy(false);
      return;
    }
    let cancelled = false;
    setSearchBusy(true);
    const t = setTimeout(() => {
      backend.chat
        .searchMessages(q)
        .then(r => !cancelled && setHits(r))
        .catch(() => !cancelled && setHits([]))
        .finally(() => !cancelled && setSearchBusy(false));
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  const unreadOf = (c: ChatSummary) => c.unread > 0 || c.markedUnread;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (chats ?? []).filter(c => {
      if (filter === 'unread' && !unreadOf(c)) {
        return false;
      }
      if (filter === 'personal' && c.kind !== 'dm') {
        return false;
      }
      if (filter === 'groups' && c.kind === 'dm') {
        return false;
      }
      return q === '' || c.title.toLowerCase().includes(q);
    });
  }, [chats, query, filter]);

  const unreadTotal = (chats ?? []).filter(unreadOf).length;
  const searching = query.trim().length >= 2;

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    if (!archivedMode && !searching && filter === 'all' && archivedInfo.count > 0) {
      out.push({ key: 'archived', type: 'archived' });
    }
    if (searching && shown.length > 0) {
      out.push({ key: 'h-chats', type: 'heading', label: 'Chats' });
    }
    shown.forEach(c => out.push({ key: c.id, type: 'chat', chat: c }));
    if (searching && hits.length > 0) {
      out.push({ key: 'h-msgs', type: 'heading', label: 'Messages' });
      hits.forEach(h => out.push({ key: `hit-${h.messageId}`, type: 'hit', hit: h }));
    }
    return out;
  }, [archivedMode, searching, filter, archivedInfo.count, shown, hits]);

  const open = (c: ChatSummary, focusMessageId?: string) =>
    navigation.navigate('Chat', { chatId: c.id, title: c.title, kind: c.kind, otherUserId: c.otherUserId ?? undefined, photoUrl: c.otherPhotoUrl, targetId: c.targetId, focusMessageId });

  const change = async (c: ChatSummary, patch: ChatStatePatch, done: string) => {
    try {
      await backend.chat.setState(c.id, patch);
      show({ title: done, tone: 'success' });
      void load();
    } catch (e) {
      show({ title: 'Could not change that', body: e instanceof Error ? e.message : undefined, tone: 'alert' });
    }
  };

  const markRead = async (c: ChatSummary) => {
    try {
      await backend.chat.markRead(c.id);
      await backend.chat.setState(c.id, { unread: false });
      void load();
    } catch (e) {
      show({ title: 'Could not change that', body: e instanceof Error ? e.message : undefined, tone: 'alert' });
    }
  };

  const removeChat = async (c: ChatSummary) => {
    const ok = await confirm({
      title: 'Delete this chat?',
      message: c.kind === 'dm' ? 'It leaves your list until someone writes again. The other person keeps everything.' : 'It leaves your list until someone writes again. You stay a member, and nobody else is affected.',
      confirmLabel: 'Delete chat',
    });
    if (!ok) {
      return;
    }
    try {
      await backend.chat.removeChat(c.id);
      show({ title: 'Chat deleted', tone: 'success' });
      void load();
    } catch (e) {
      show({ title: 'Could not delete the chat', body: e instanceof Error ? e.message : undefined, tone: 'alert' });
    }
  };

  const optionsFor = (c: ChatSummary): SheetOption[] => {
    const list: SheetOption[] = [];
    if (!c.archived) {
      list.push({ icon: c.pinned ? PinOff : Pin, label: c.pinned ? 'Unpin chat' : 'Pin chat', onPress: () => void change(c, { pinned: !c.pinned }, c.pinned ? 'Chat unpinned' : 'Chat pinned') });
    }
    list.push({ icon: c.archived ? ArchiveRestore : Archive, label: c.archived ? 'Unarchive chat' : 'Archive chat', onPress: () => void change(c, { archived: !c.archived }, c.archived ? 'Chat restored' : 'Chat archived') });
    list.push({ icon: c.muted ? Volume2 : BellOff, label: c.muted ? 'Unmute notifications' : 'Mute notifications', onPress: () => (c.muted ? void change(c, { mutedFor: null }, 'Unmuted') : setMuteFor(c)) });
    list.push(unreadOf(c) ? { icon: MailOpen, label: 'Mark as read', onPress: () => void markRead(c) } : { icon: Mail, label: 'Mark as unread', onPress: () => void change(c, { unread: true }, 'Marked as unread') });
    list.push({ icon: Trash2, label: 'Delete chat', onPress: () => void removeChat(c), danger: true });
    return list;
  };

  const onMute = (choice: MuteChoice) => {
    const c = muteFor;
    if (c) {
      void change(c, { mutedFor: choice }, choice === null ? 'Unmuted' : 'Muted');
    }
  };

  const emptyFor = () => {
    if (chats === null) {
      return <Skeleton height={72} radius={16} />;
    }
    if (searching && searchBusy) {
      return <Skeleton height={72} radius={16} />;
    }
    if (query || filter !== 'all') {
      const message = query
        ? 'No chat or message matches your search.'
        : filter === 'unread'
          ? 'You have read everything.'
          : filter === 'personal'
            ? 'You have no one-to-one chats yet.'
            : 'You are not in any group yet.';
      return <EmptyState icon={Search} title="Nothing here" message={message} />;
    }
    if (archivedMode) {
      return <EmptyState icon={Archive} title="No archived chats" message="Chats you archive move here. They stay here until you restore them." />;
    }
    return <EmptyState icon={MessageCircle} title="No conversations yet" message="Message a classmate, or join a society or study group to chat with its members." actionLabel="New message" onAction={() => navigation.navigate('NewChat')} />;
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <TopBar
        title={archivedMode ? 'Archived' : 'Messages'}
        onBack={() => navigation.goBack()}
        right={archivedMode ? undefined : <IconButton icon={Star} onPress={() => navigation.navigate('Starred')} accessibilityLabel="Starred messages" />}
      />
      <View style={styles.searchWrap}>
        <View style={[styles.search, { backgroundColor: colors.surfaceAlt }]}>
          <Search size={20} color={chat.icon} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search chats and messages"
            placeholderTextColor={chat.meta}
            returnKeyType="search"
            style={[styles.searchInput, typography.body, { color: colors.text }]}
            accessibilityLabel="Search chats and messages"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <X size={18} color={chat.icon} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.chips}>
          {FILTERS.map(f => {
            const on = filter === f.id;
            return (
              <PressableScale
                key={f.id}
                onPress={() => setFilter(f.id)}
                scaleTo={0.96}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.chip, { backgroundColor: on ? colors.primary : colors.surfaceAlt }]}>
                <Text variant="smallStrong" style={{ color: on ? colors.onPrimary : colors.textSecondary }}>
                  {f.label}
                  {f.id === 'unread' && unreadTotal > 0 ? ` ${unreadTotal}` : ''}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={i => i.key}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 110 }]}
        ListEmptyComponent={emptyFor()}
        ItemSeparatorComponent={({ leadingItem }) => (leadingItem.type === 'heading' ? null : <View style={[styles.separator, { backgroundColor: colors.border }]} />)}
        renderItem={({ item }) => {
          if (item.type === 'heading') {
            return (
              <Text variant="overline" color="textSecondary" style={styles.heading}>
                {item.label}
              </Text>
            );
          }
          if (item.type === 'archived') {
            return (
              <PressableScale onPress={() => navigation.push('Chats', { archived: true })} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`Archived chats, ${archivedInfo.count}${archivedInfo.unread > 0 ? `, ${archivedInfo.unread} with news` : ''}`} style={styles.row}>
                <View style={[styles.archiveTile, { backgroundColor: colors.surfaceAlt }]}>
                  <Archive size={22} color={chat.icon} />
                </View>
                <View style={styles.text}>
                  <View style={styles.line}>
                    <Text variant="cardTitle" style={styles.title}>
                      Archived
                    </Text>
                    {archivedInfo.unread > 0 ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
                    <Text variant="small" style={{ color: chat.meta }}>
                      {archivedInfo.count}
                    </Text>
                  </View>
                </View>
              </PressableScale>
            );
          }
          if (item.type === 'hit') {
            const h = item.hit;
            return (
              <PressableScale
                onPress={() => navigation.navigate('Chat', { chatId: h.conversationId, title: h.title, kind: h.kind, otherUserId: h.otherUserId ?? undefined, photoUrl: h.otherPhotoUrl, targetId: h.targetId, focusMessageId: h.messageId })}
                scaleTo={0.985}
                accessibilityRole="button"
                accessibilityLabel={`${h.title}: ${h.snippet}`}
                style={styles.row}>
                <Avatar name={h.title} uri={h.otherPhotoUrl} size={44} />
                <View style={styles.text}>
                  <View style={styles.line}>
                    <Text variant="cardTitle" numberOfLines={1} style={styles.title}>
                      {h.title}
                    </Text>
                    <Text variant="caption" style={{ color: chat.meta }}>
                      {listTime(h.at)}
                    </Text>
                  </View>
                  <Text variant="small" numberOfLines={2} style={{ color: chat.meta }}>
                    {h.mine ? 'You: ' : h.kind !== 'dm' ? `${firstName(h.senderName)}: ` : ''}
                    {h.snippet}
                  </Text>
                </View>
              </PressableScale>
            );
          }
          const c = item.chat;
          const unread = unreadOf(c);
          const preview = c.lastMessage ? `${c.kind !== 'dm' && c.lastMessage.sender ? `${firstName(c.lastMessage.sender)}: ` : ''}${c.lastMessage.body}` : KIND[c.kind] || 'Say hello';
          return (
            <PressableScale
              onPress={() => open(c)}
              onLongPress={() => setSheetFor(c)}
              delayLongPress={300}
              scaleTo={0.985}
              accessibilityRole="button"
              accessibilityLabel={`${c.title}${c.pinned ? ', pinned' : ''}${c.muted ? ', muted' : ''}${unread ? (c.unread > 0 ? `, ${c.unread} unread` : ', marked as unread') : ''}. ${preview}. Press and hold for options.`}
              style={styles.row}>
              <Avatar name={c.title} uri={c.otherPhotoUrl} size={52} />
              <View style={styles.text}>
                <View style={styles.line}>
                  <Text variant="cardTitle" numberOfLines={1} style={styles.title}>
                    {c.title}
                  </Text>
                  {c.lastMessage ? (
                    <Text variant="caption" style={{ color: unread && !c.muted ? colors.primary : chat.meta, fontWeight: unread ? '700' : '400' }}>
                      {listTime(c.lastMessage.at)}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.line}>
                  <Text variant="small" numberOfLines={1} style={[styles.title, { color: unread ? colors.text : chat.meta, fontWeight: unread ? '600' : '400' }]}>
                    {preview}
                  </Text>
                  {c.muted ? <BellOff size={15} color={chat.meta} /> : null}
                  {c.pinned ? <Pin size={15} color={chat.meta} /> : null}
                  {c.unread > 0 ? (
                    <View style={[styles.badge, { backgroundColor: c.muted ? colors.textTertiary : colors.primary }]}>
                      <Text variant="caption" style={[styles.badgeText, { color: c.muted ? colors.background : colors.onPrimary }]}>
                        {c.unread > 99 ? '99+' : c.unread}
                      </Text>
                    </View>
                  ) : c.markedUnread ? (
                    <View style={[styles.dot, { backgroundColor: c.muted ? colors.textTertiary : colors.primary }]} accessibilityLabel="Marked as unread" />
                  ) : null}
                </View>
              </View>
            </PressableScale>
          );
        }}
      />

      {archivedMode ? null : (
        <PressableScale
          onPress={() => navigation.navigate('NewChat')}
          scaleTo={0.93}
          accessibilityRole="button"
          accessibilityLabel="New message"
          style={[styles.fab, { backgroundColor: colors.primary, bottom: insets.bottom + 24 }, shadow(3)]}>
          <MessageSquarePlus size={26} color={colors.onPrimary} />
        </PressableScale>
      )}

      <OptionSheet visible={sheetFor !== null} title={sheetFor?.title ?? ''} subtitle={sheetFor ? [sheetFor.pinned ? 'Pinned' : '', sheetFor.muted ? 'Muted' : '', sheetFor.archived ? 'Archived' : ''].filter(Boolean).join(' · ') || undefined : undefined} options={sheetFor ? optionsFor(sheetFor) : []} onClose={() => setSheetFor(null)} />
      <MuteSheet visible={muteFor !== null} muted={muteFor?.muted === true} title={muteFor?.title ?? ''} onClose={() => setMuteFor(null)} onChoose={onMute} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchWrap: { paddingHorizontal: GUTTER, paddingTop: 12, gap: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, paddingHorizontal: 16, minHeight: 46 },
  searchInput: { flex: 1, paddingVertical: 8 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { paddingHorizontal: 14, minHeight: 34, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: GUTTER, paddingTop: 6, flexGrow: 1 },
  heading: { marginTop: 14, marginBottom: 2 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  text: { flex: 1, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1 },
  archiveTile: { width: 52, height: 52, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontWeight: '700' },
  fab: { position: 'absolute', right: 20, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
});
