import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, KeyboardAvoidingView, Linking, StyleSheet, TextInput, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Clipboard from '@react-native-clipboard/clipboard';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { Archive, ArchiveRestore, Ban, BellOff, ChevronDown, Eraser, Images, Info, Megaphone, Search, Star, Trash2, Volume2 } from 'lucide-react-native';

import { BrandLoader, PressableScale, Text } from '../../components/ui';
import type { AppStackParamList } from '../../navigation/types';
import { backend } from '../../services';
import { useToast } from '../../store/toastStore';
import { useTheme } from '../../theme';
import type { ChatInChatHit, ChatMessage, ChatPresence, ChatReceipts, ChatRoom, ChatSummary, PickedPhoto, ReactionGroup } from '../../types/domain';
import { dayLabel, lastSeenText, sameDay } from '../../utils/chatTime';
import { confirm } from '../../utils/confirm';
import { reportContent } from '../../utils/report';
import { AttachSheet, ChatHeader, ChatHeaderActions, ChatSearchBar, Composer, DayChip, EditBanner, ImageViewer, LockedBar, MentionStrip, MessageActions, MessageBubble, PinnedBanner, RecordingBar, ReplyBanner, SelectionBar, SendPreview, SystemLine, useChatColors, type Delivery } from './ChatParts';
import { MuteSheet, OptionSheet, ReactionsSheet, type MuteChoice, type SheetOption } from './ChatSheets';
import { MAX_VOICE_MS, MIN_VOICE_MS, askForMicrophone, cancelRecording, finishRecording, startRecording, stopVoice } from './voice';

type Props = NativeStackScreenProps<AppStackParamList, 'Chat'>;

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const TWO_DAYS = 2 * 24 * 3_600_000;
const EDIT_WINDOW = 15 * 60_000;
const MAX_FORWARD = 20;
const RUN_GAP_MS = 5 * 60_000;
const isTemp = (m: ChatMessage) => m.id.startsWith('tmp-');

type Row =
  | { key: string; type: 'day'; label: string }
  | { key: string; type: 'system'; text: string }
  | { key: string; type: 'message'; message: ChatMessage; showSender: boolean; firstInRun: boolean };

/** The newest page from the server replaces the newest messages we have; older pages we loaded stay. */
function mergeLatest(prev: ChatMessage[] | null, fresh: ChatMessage[]): ChatMessage[] {
  if (!prev || prev.length === 0 || fresh.length === 0) {
    return fresh;
  }
  const first = (fresh[0] as ChatMessage).createdAt;
  return [...prev.filter(m => m.createdAt < first), ...fresh];
}

/** A conversation, in the WhatsApp way. New messages arrive live (the server nudges the app); a slow check is the fallback. */
export function ChatScreen({ navigation, route }: Props) {
  const { colors, isDark } = useTheme();
  const chat = useChatColors();
  const show = useToast(s => s.show);
  const { chatId, title, kind, otherUserId, photoUrl, targetId, focusMessageId } = route.params;
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [keepPosition, setKeepPosition] = useState(false);
  const [windowMode, setWindowMode] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<ChatReceipts | null>(null);
  const [room, setRoom] = useState<ChatRoom | null>(null);
  const [recStart, setRecStart] = useState<number | null>(null);
  const [recElapsed, setRecElapsed] = useState(0);
  const [reactionGroups, setReactionGroups] = useState<ReactionGroup[] | null>(null);
  const [mentionHits, setMentionHits] = useState<{ uid: string; name: string; photoUrl: string | null }[]>([]);
  const roomPeople = useRef<{ uid: string; name: string; photoUrl: string | null }[] | null>(null);
  const tagged = useRef<{ uid: string; name: string }[]>([]);
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const sentKey = useRef(new Map<string, string>());
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [selection, setSelection] = useState<string[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<ChatInChatHit[]>([]);
  const [hitIndex, setHitIndex] = useState(0);
  const [searchBusy, setSearchBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [muteOpen, setMuteOpen] = useState(false);
  const [state, setState] = useState<ChatSummary | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [actionsFor, setActionsFor] = useState<ChatMessage | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [preview, setPreview] = useState<PickedPhoto[]>([]);
  const [caption, setCaption] = useState('');
  const [typingName, setTypingName] = useState<string | null>(null);
  const [presence, setPresence] = useState<ChatPresence | null>(null);
  const [away, setAway] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const list = useRef<FlatList<Row>>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const stickToEnd = useRef(true);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCount = useRef(0);
  /** True while the list shows a window around an old message, not the newest messages (the live refresh then waits). */
  const windowRef = useRef(false);
  const loadedOlder = useRef(false);
  const olderBusy = useRef(false);
  const forceEnd = useRef(0);
  const scrolledFor = useRef<string | null>(null);
  const messagesRef = useRef<ChatMessage[] | null>(null);
  messagesRef.current = messages;

  /** Puts a changed message (a new reaction, say) into the list, or adds it when it is new. */
  const put = useCallback((m: ChatMessage) => {
    setMessages(prev => {
      const rest = (prev ?? []).filter(x => x.id !== m.id);
      return [...rest, m].sort((a, b) => a.createdAt - b.createdAt);
    });
  }, []);

  const fail = useCallback((what: string, e: unknown) => show({ title: what, body: e instanceof Error ? e.message : undefined, tone: 'alert' }), [show]);

  const setWindow = (on: boolean) => {
    windowRef.current = on;
    setWindowMode(on);
  };

  // Always the newest page: that also brings new reactions, ticks and deleted messages. (Not while looking at an old window.)
  const refresh = useCallback(
    (markRead: boolean) =>
      backend.chat
        .messages(chatId)
        .then(t => {
          setRoom(t.room);
          if (windowRef.current) {
            return;
          }
          if (messagesRef.current === null) {
            // The chat is just opening: while the list is still growing (pictures, more rows) stay glued to the newest message.
            forceEnd.current = Date.now() + 1500;
            [150, 450, 900, 1400].forEach(delay => setTimeout(() => stickToEnd.current && list.current?.scrollToEnd({ animated: false }), delay));
          }
          setMessages(prev => mergeLatest(prev, t.messages));
          if (!loadedOlder.current) {
            setHasOlder(t.hasOlder);
          }
          setReceipts(t.receipts);
          if (markRead) {
            backend.chat.markRead(chatId).catch(() => undefined);
          }
        })
        .catch(() => setMessages(prev => prev ?? [])),
    [chatId],
  );

  /** Shows the newest messages again (after looking at an old message). */
  const goLatest = useCallback(async () => {
    setWindow(false);
    loadedOlder.current = false;
    setFocusId(null);
    stickToEnd.current = true;
    forceEnd.current = Date.now() + 1500;
    try {
      const t = await backend.chat.messages(chatId);
      setMessages(t.messages);
      setHasOlder(t.hasOlder);
      setReceipts(t.receipts);
      setRoom(t.room);
    } catch (e) {
      fail('Could not load the chat', e);
    }
    setNewCount(0);
    setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60);
  }, [chatId, fail]);

  /** Opens the chat at one message: it is shown and lit up for a moment. Loads the messages around it when needed. */
  const goToMessage = useCallback(
    async (id: string) => {
      const have = messagesRef.current?.some(m => m.id === id);
      if (!have) {
        try {
          const t = await backend.chat.messagesAround(chatId, id);
          loadedOlder.current = true;
          setMessages(t.messages);
          setHasOlder(t.hasOlder);
          setReceipts(t.receipts);
          setRoom(t.room);
          setWindow(t.hasNewer);
        } catch (e) {
          fail('That message is not available', e);
          return;
        }
      }
      stickToEnd.current = false;
      scrolledFor.current = null;
      setFocusId(null);
      setTimeout(() => setFocusId(id), 0);
    },
    [chatId, fail],
  );

  useEffect(() => {
    let alive = true;
    const loadPresence = () => {
      if (kind === 'dm' && otherUserId) {
        backend.chat
          .presence(otherUserId)
          .then(p => alive && setPresence(p))
          .catch(() => undefined);
      }
    };
    if (focusMessageId) {
      void goToMessage(focusMessageId).then(() => backend.chat.markRead(chatId).catch(() => undefined));
    } else {
      void refresh(true);
    }
    loadPresence();
    // Live: the server nudges us the moment someone writes, reacts, receives or reads. The timer below is only
    // the safety net (every ~3.5 s when the live connection is down, about every 25 s when it is up).
    const unsubscribe = backend.chat.onNudge(id => {
      if (id === chatId) {
        void refresh(true);
        loadPresence();
      }
    });
    const stopTyping = backend.chat.onTyping((id, name) => {
      if (id !== chatId) {
        return;
      }
      setTypingName(name || 'Someone');
      if (typingTimer.current) {
        clearTimeout(typingTimer.current);
      }
      typingTimer.current = setTimeout(() => setTypingName(null), 4000);
    });
    let ticks = 0;
    const t = setInterval(() => {
      ticks += 1;
      if (!backend.chat.isLive() || ticks % 7 === 0) {
        void refresh(false);
      }
      if (ticks % 6 === 0) {
        loadPresence();
      }
    }, 3500);
    return () => {
      alive = false;
      unsubscribe();
      stopTyping();
      clearInterval(t);
      if (typingTimer.current) {
        clearTimeout(typingTimer.current);
      }
    };
  }, [chatId, kind, otherUserId, focusMessageId, refresh, goToMessage]);

  const loadOlder = useCallback(async () => {
    const first = messagesRef.current?.[0];
    if (!first || !hasOlder || olderBusy.current) {
      return;
    }
    olderBusy.current = true;
    setLoadingOlder(true);
    try {
      const t = await backend.chat.olderMessages(chatId, first.createdAt);
      loadedOlder.current = true;
      // Older messages are added ABOVE what is on screen: keep the reader where they are, but only for this moment
      // (it must not hold the list back from scrolling to the newest message when the chat opens).
      setKeepPosition(true);
      setTimeout(() => setKeepPosition(false), 900);
      setMessages(prev => {
        const have = new Set((prev ?? []).map(m => m.id));
        return [...t.messages.filter(m => !have.has(m.id)), ...(prev ?? [])];
      });
      setHasOlder(t.hasOlder);
    } catch {
      // the next scroll to the top tries again
    } finally {
      olderBusy.current = false;
      setLoadingOlder(false);
    }
  }, [chatId, hasOlder]);

  // The rows: day separators, "X added Y" lines and bubbles grouped into runs by the same person.
  const rows = useMemo<Row[]>(() => {
    const settled = new Set(sentKey.current.values());
    const all = [...(messages ?? []), ...(windowMode ? [] : pending.filter(p => !settled.has(p.id)))].sort((a, b) => a.createdAt - b.createdAt);
    const out: Row[] = [];
    let prev: ChatMessage | null = null;
    for (const m of all) {
      const newDay = !prev || !sameDay(prev.createdAt, m.createdAt);
      if (newDay) {
        out.push({ key: `day-${m.id}`, type: 'day', label: dayLabel(m.createdAt) });
      }
      if (m.kind === 'system') {
        out.push({ key: m.id, type: 'system', text: `${m.mine ? 'You' : m.senderName} ${m.body}` });
      } else {
        const firstInRun = newDay || !prev || prev.kind === 'system' || prev.senderId !== m.senderId || m.createdAt - prev.createdAt > RUN_GAP_MS;
        // A message I just sent keeps the key of its grey "sending" bubble, so it settles in place instead of being redrawn.
        out.push({ key: sentKey.current.get(m.id) ?? m.id, type: 'message', message: m, showSender: firstInRun && kind !== 'dm', firstInRun });
      }
      prev = m;
    }
    return out;
  }, [messages, pending, kind, windowMode]);

  // Scroll to the message that is lit up (a search result, a starred message, a quote) and let the light fade.
  useEffect(() => {
    if (!focusId || scrolledFor.current === focusId) {
      return;
    }
    const index = rows.findIndex(r => r.type === 'message' && r.message.id === focusId);
    if (index < 0) {
      return;
    }
    scrolledFor.current = focusId;
    setTimeout(() => list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.4 }), 80);
    const fade = setTimeout(() => setFocusId(prev => (prev === focusId && !searching ? null : prev)), 2600);
    return () => clearTimeout(fade);
  }, [focusId, rows, searching]);

  // "N new messages" on the jump-down button while scrolled up.
  useEffect(() => {
    const count = (messages ?? []).length;
    if (!windowRef.current && !stickToEnd.current && count > lastCount.current && lastCount.current > 0) {
      setNewCount(n => n + (count - lastCount.current));
    }
    lastCount.current = count;
  }, [messages]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const fromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    stickToEnd.current = !windowRef.current && (fromBottom < 160 || Date.now() < forceEnd.current);
    setAway(fromBottom > 400);
    if (stickToEnd.current) {
      setNewCount(0);
    }
  };

  const jumpToEnd = () => {
    if (windowRef.current) {
      void goLatest();
      return;
    }
    stickToEnd.current = true;
    setNewCount(0);
    list.current?.scrollToEnd({ animated: true });
  };

  const delivery = (m: ChatMessage): Delivery | null => {
    if (isTemp(m)) {
      return 'pending';
    }
    if (!receipts) {
      return null;
    }
    return m.createdAt <= receipts.readAt ? 'read' : m.createdAt <= receipts.deliveredAt ? 'delivered' : 'sent';
  };

  // ── sending and editing ────────────────────────────────────────────────────
  const canEdit = (m: ChatMessage) => m.mine && !m.deleted && m.kind === 'text' && !m.forwarded && !isTemp(m) && Date.now() - m.createdAt < EDIT_WINDOW;

  const startEdit = (m: ChatMessage) => {
    setActionsFor(null);
    setReplyTo(null);
    setEditing(m);
    setText(m.body);
    setTimeout(() => input.current?.focus(), 50);
  };

  const cancelEdit = () => {
    setEditing(null);
    setText('');
  };

  const saveEdit = async () => {
    const target = editing;
    const body = text.trim();
    if (!target || !body) {
      return;
    }
    try {
      put(await backend.chat.editMessage(chatId, target.id, body));
      setEditing(null);
      setText('');
    } catch (e) {
      fail('Could not edit the message', e);
    }
  };

  const send = async () => {
    if (editing) {
      await saveEdit();
      return;
    }
    const body = text.trim();
    if (!body) {
      return;
    }
    if (windowRef.current) {
      await goLatest();
    }
    const quoting = replyTo;
    // Only the people whose @Name is still in the text are tagged.
    const mentioned = tagged.current.filter(p => body.includes(`@${p.name}`));
    const temp: ChatMessage = {
      id: `tmp-${Date.now()}`,
      kind: 'text',
      senderId: 'me',
      senderName: 'You',
      body,
      deleted: false,
      createdAt: Date.now(),
      mine: true,
      replyTo: quoting ? { id: quoting.id, senderName: quoting.mine ? 'You' : quoting.senderName, body: quoting.body, attachmentKind: quoting.attachment?.kind ?? null, deleted: false } : null,
      attachment: null,
      reactions: [],
      edited: false,
      editedAt: null,
      forwarded: null,
      starred: false,
      mentions: mentioned,
    };
    stickToEnd.current = true;
    setPending(p => [...p, temp]);
    setText('');
    setReplyTo(null);
    try {
      const m = await backend.chat.send(chatId, body, quoting?.id, mentioned.map(p => p.uid));
      tagged.current = [];
      sentKey.current.set(m.id, temp.id);
      put(m);
      setPending(p => p.filter(x => x.id !== temp.id));
    } catch (e) {
      setPending(p => p.filter(x => x.id !== temp.id));
      setText(body); // nothing is lost: it goes back into the box
      setReplyTo(quoting);
      fail('Message not sent', e);
    }
  };

  const sendPicked = async () => {
    const files = preview;
    const note = caption.trim();
    const quoting = replyTo;
    setPreview([]);
    setCaption('');
    setReplyTo(null);
    if (windowRef.current) {
      await goLatest();
    }
    for (let i = 0; i < files.length; i++) {
      const f = files[i] as PickedPhoto;
      setUploading(f.name);
      try {
        stickToEnd.current = true;
        put(await backend.chat.sendAttachment(chatId, f, i === 0 ? note : '', i === 0 ? quoting?.id : undefined));
      } catch (e) {
        fail(`Could not send ${f.name}`, e);
        break;
      }
    }
    setUploading(null);
  };

  const pickPhotos = async () => {
    setAttachOpen(false);
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 5, quality: 0.8, maxWidth: 2000, maxHeight: 2000 });
    const picked = (res.assets ?? []).filter(a => a.uri).map(a => ({ uri: a.uri as string, name: a.fileName ?? 'photo.jpg', type: a.type ?? 'image/jpeg' }));
    if (picked.length > 0) {
      setPreview(picked);
    }
  };

  const takePhoto = async () => {
    setAttachOpen(false);
    const res = await launchCamera({ mediaType: 'photo', quality: 0.8, maxWidth: 2000, maxHeight: 2000, saveToPhotos: false });
    if (res.errorCode === 'camera_unavailable' || res.errorCode === 'permission') {
      show({ title: 'Camera not available', body: res.errorCode === 'permission' ? 'Allow camera access in Settings.' : 'This phone has no camera we can use.', tone: 'alert' });
      return;
    }
    const a = res.assets?.[0];
    if (a?.uri) {
      setPreview([{ uri: a.uri, name: a.fileName ?? 'photo.jpg', type: a.type ?? 'image/jpeg' }]);
    }
  };

  const pickDocument = async () => {
    setAttachOpen(false);
    try {
      const res = await pick({ type: [types.pdf, types.docx, types.xlsx, types.pptx], allowMultiSelection: false });
      const f = res[0];
      if (!f) {
        return;
      }
      if (f.size !== null && f.size !== undefined && f.size > MAX_FILE_BYTES) {
        show({ title: 'That file is too big', body: 'Documents can be up to 15 MB.', tone: 'alert' });
        return;
      }
      setPreview([{ uri: f.uri, name: f.name ?? 'document', type: f.type ?? 'application/octet-stream' }]);
    } catch (e) {
      if (!(isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED)) {
        show({ title: 'Could not pick the file', tone: 'alert' });
      }
    }
  };

  const openFile = (url: string) => {
    Linking.openURL(url).catch(() => show({ title: 'Could not open the file', body: 'No app on this phone can open it.', tone: 'alert' }));
  };

  // ── what you can do with one message ───────────────────────────────────────
  /** Reacting with the emoji I already used takes it back. */
  const react = async (m: ChatMessage, emoji: string) => {
    setActionsFor(null);
    const already = m.reactions.find(r => r.mine)?.emoji === emoji;
    try {
      put(await backend.chat.react(chatId, m.id, already ? null : emoji));
    } catch (e) {
      fail('Could not react', e);
    }
  };

  const startReply = (m: ChatMessage) => {
    setActionsFor(null);
    setEditing(null);
    setReplyTo(m);
    setTimeout(() => input.current?.focus(), 50);
  };

  const copy = (m: ChatMessage) => {
    setActionsFor(null);
    Clipboard.setString(m.body);
    show({ title: 'Copied', tone: 'success' });
  };

  const toggleStar = async (m: ChatMessage) => {
    setActionsFor(null);
    try {
      put(await backend.chat.star(chatId, m.id, !m.starred));
      show({ title: m.starred ? 'Removed from starred' : 'Starred', tone: 'success' });
    } catch (e) {
      fail('Could not change the star', e);
    }
  };

  const forwardTo = (messageIds: string[]) => {
    navigation.navigate('ForwardPicker', { fromChatId: chatId, messageIds });
  };

  const removeFor = async (m: ChatMessage, scope: 'me' | 'everyone') => {
    try {
      await backend.chat.deleteMessage(chatId, m.id, scope);
      if (scope === 'me') {
        setMessages(prev => (prev ?? []).filter(x => x.id !== m.id));
      } else {
        put({ ...m, deleted: true, body: '', attachment: null, reactions: [], replyTo: null, starred: false, forwarded: null, edited: false });
      }
    } catch (e) {
      fail('Could not delete', e);
    }
  };

  const askDelete = (m: ChatMessage) => {
    setActionsFor(null);
    const canEveryone = m.mine && Date.now() - m.createdAt < TWO_DAYS;
    if (canEveryone) {
      Alert.alert('Delete message?', undefined, [
        { text: 'Delete for everyone', style: 'destructive', onPress: () => void removeFor(m, 'everyone') },
        { text: 'Delete for me', onPress: () => void removeFor(m, 'me') },
        { text: 'Cancel', style: 'cancel' },
      ], { cancelable: false });
      return;
    }
    void confirm({ title: 'Delete for you?', message: 'It stays for everyone else in this chat.', confirmLabel: 'Delete' }).then(async ok => {
      if (ok) {
        await removeFor(m, 'me');
      }
    });
  };

  // ── voice messages ─────────────────────────────────────────────────────────
  const startVoice = async () => {
    if (recStart !== null) {
      return;
    }
    const perm = await askForMicrophone();
    if (perm !== 'granted') {
      show({ title: 'Microphone is off', body: perm === 'blocked' ? 'Allow the microphone for IAC Campus in Settings to send voice messages.' : 'Allow the microphone to record a voice message.', tone: 'alert' });
      return;
    }
    try {
      await startRecording();
      setRecElapsed(0);
      setRecStart(Date.now());
    } catch (e) {
      fail('Could not start recording', e);
    }
  };

  const discardVoice = useCallback(async () => {
    setRecStart(null);
    await cancelRecording();
  }, []);

  const sendVoice = useCallback(async () => {
    setRecStart(null);
    const rec = await finishRecording();
    if (!rec || rec.durationMs < MIN_VOICE_MS) {
      show({ title: 'Too short', body: 'Record for a little longer to send a voice message.', tone: 'info' });
      return;
    }
    const quoting = replyTo;
    setReplyTo(null);
    if (windowRef.current) {
      await goLatest();
    }
    setUploading('voice message');
    try {
      stickToEnd.current = true;
      put(await backend.chat.sendVoice(chatId, { uri: rec.uri, name: 'voice.m4a', type: 'audio/mp4' }, rec.durationMs, quoting?.id));
    } catch (e) {
      setReplyTo(quoting);
      fail('Could not send the voice message', e);
    } finally {
      setUploading(null);
    }
  }, [chatId, fail, goLatest, put, replyTo, show]);

  // The timer on the recording bar. A message stops itself at ten minutes and is sent.
  useEffect(() => {
    if (recStart === null) {
      return;
    }
    const t = setInterval(() => {
      const elapsed = Date.now() - recStart;
      setRecElapsed(elapsed);
      if (elapsed >= MAX_VOICE_MS) {
        void sendVoice();
      }
    }, 250);
    return () => clearInterval(t);
  }, [recStart, sendVoice]);

  // Leaving the chat throws away an unfinished recording and stops a playing voice message.
  useEffect(
    () => () => {
      void cancelRecording();
      stopVoice();
    },
    [],
  );

  const showReactions = async (m: ChatMessage) => {
    try {
      setReactionGroups(await backend.chat.reactionsOf(chatId, m.id));
    } catch (e) {
      fail('Could not load the reactions', e);
    }
  };

  // ── @mentions and pins ─────────────────────────────────────────────────────
  /** While typing "@abc" at the end of the text in a group, offers the people whose name matches. */
  const onType = (t: string) => {
    setText(t);
    if (t.length > 0 && !editing) {
      backend.chat.sendTyping(chatId);
    }
    const open = kind === 'dm' ? null : /(?:^|\s)@([^\s@]{0,30})$/.exec(t);
    if (!open) {
      setMentionHits([]);
      return;
    }
    const needle = (open[1] ?? '').toLowerCase();
    const filter = (all: { uid: string; name: string; photoUrl: string | null }[]) => setMentionHits(all.filter(p => p.name.toLowerCase().includes(needle)).slice(0, 8));
    if (roomPeople.current) {
      filter(roomPeople.current);
      return;
    }
    backend.chat
      .roomMembers(chatId)
      .then(list => {
        roomPeople.current = list;
        filter(list);
      })
      .catch(() => setMentionHits([]));
  };

  const pickMention = (p: { uid: string; name: string }) => {
    setText(prev => prev.replace(/@[^\s@]{0,30}$/, `@${p.name} `));
    tagged.current = [...tagged.current.filter(x => x.uid !== p.uid), { uid: p.uid, name: p.name }];
    setMentionHits([]);
    setTimeout(() => input.current?.focus(), 30);
  };

  const pin = async (messageId: string | null) => {
    setActionsFor(null);
    try {
      setRoom(await backend.chat.pinMessage(chatId, messageId));
      show({ title: messageId ? 'Pinned to the top' : 'Unpinned', tone: 'success' });
    } catch (e) {
      fail('Could not change the pin', e);
    }
  };

  const toggleAnnouncements = async () => {
    const turnOn = !room?.onlyAdminsPost;
    const ok = await confirm({
      title: turnOn ? 'Only you can send messages?' : 'Let everyone send messages?',
      message: turnOn ? 'Members can still read everything. Use this for announcements.' : 'All members of the society will be able to write here again.',
      confirmLabel: turnOn ? 'Turn on' : 'Turn off',
    });
    if (!ok) {
      return;
    }
    try {
      setRoom(await backend.chat.setAnnouncements(chatId, turnOn));
      show({ title: turnOn ? 'Announcements only' : 'Everyone can send messages', tone: 'success' });
    } catch (e) {
      fail('Could not change that', e);
    }
  };

  // ── choosing several messages ──────────────────────────────────────────────
  const selectedMessages = () => {
    const ids = new Set(selection ?? []);
    return (messages ?? []).filter(m => ids.has(m.id));
  };

  const toggleSelect = (m: ChatMessage) => {
    setSelection(prev => {
      const cur = prev ?? [];
      const next = cur.includes(m.id) ? cur.filter(x => x !== m.id) : [...cur, m.id];
      return next.length === 0 ? null : next;
    });
  };

  const startSelect = (m: ChatMessage) => {
    setActionsFor(null);
    setSelection([m.id]);
  };

  const copySelected = () => {
    const joined = selectedMessages()
      .filter(m => !m.deleted && m.body)
      .map(m => m.body)
      .join('\n');
    if (!joined) {
      show({ title: 'Nothing to copy', tone: 'info' });
      return;
    }
    Clipboard.setString(joined);
    setSelection(null);
    show({ title: 'Copied', tone: 'success' });
  };

  const forwardSelected = () => {
    const usable = selectedMessages().filter(m => !m.deleted && m.kind === 'text' && !isTemp(m));
    if (usable.length === 0) {
      show({ title: 'Nothing to forward', body: 'Deleted messages cannot be forwarded.', tone: 'info' });
      return;
    }
    if (usable.length > MAX_FORWARD) {
      show({ title: `You can forward up to ${MAX_FORWARD} messages at once`, tone: 'info' });
      return;
    }
    setSelection(null);
    forwardTo(usable.map(m => m.id));
  };

  const deleteSelected = () => {
    const chosen = selectedMessages();
    if (chosen.length === 0) {
      return;
    }
    const run = async (scope: 'me' | 'everyone') => {
      try {
        const r = await backend.chat.deleteMessages(chatId, chosen.map(m => m.id), scope);
        const done = new Set(r.deleted);
        if (scope === 'me') {
          setMessages(prev => (prev ?? []).filter(m => !done.has(m.id)));
        } else {
          setMessages(prev => (prev ?? []).map(m => (done.has(m.id) ? { ...m, deleted: true, body: '', attachment: null, reactions: [], replyTo: null, starred: false, forwarded: null, edited: false } : m)));
        }
        if (r.skipped.length > 0) {
          show({ title: `${r.skipped.length} message${r.skipped.length === 1 ? '' : 's'} could not be deleted for everyone`, tone: 'info' });
        }
        setSelection(null);
      } catch (e) {
        fail('Could not delete', e);
      }
    };
    const everyone = chosen.every(m => m.mine && !m.deleted && m.kind === 'text' && Date.now() - m.createdAt < TWO_DAYS);
    const label = `${chosen.length} message${chosen.length === 1 ? '' : 's'}`;
    if (everyone) {
      Alert.alert(`Delete ${label}?`, undefined, [
        { text: 'Delete for everyone', style: 'destructive', onPress: () => void run('everyone') },
        { text: 'Delete for me', onPress: () => void run('me') },
        { text: 'Cancel', style: 'cancel' },
      ], { cancelable: false });
      return;
    }
    void confirm({ title: `Delete ${label} for you?`, message: 'They stay for everyone else in this chat.', confirmLabel: 'Delete' }).then(ok => {
      if (ok) {
        void run('me');
      }
    });
  };

  // ── searching in this chat ─────────────────────────────────────────────────
  useEffect(() => {
    if (!searching) {
      return;
    }
    const q = query.trim();
    if (q.length === 0) {
      setHits([]);
      setHitIndex(0);
      return;
    }
    let cancelled = false;
    setSearchBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await backend.chat.searchInChat(chatId, q);
        if (cancelled) {
          return;
        }
        setHits(r);
        setHitIndex(0);
        if (r[0]) {
          await goToMessage(r[0].messageId);
        }
      } catch {
        if (!cancelled) {
          setHits([]);
        }
      } finally {
        if (!cancelled) {
          setSearchBusy(false);
        }
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, searching, chatId, goToMessage]);

  const moveHit = (delta: number) => {
    const next = hitIndex + delta;
    const hit = hits[next];
    if (hit) {
      setHitIndex(next);
      void goToMessage(hit.messageId);
    }
  };

  const closeSearch = () => {
    setSearching(false);
    setQuery('');
    setHits([]);
    setFocusId(null);
  };

  // ── the options menu ───────────────────────────────────────────────────────
  const openMenu = () => {
    setMenuOpen(true);
    void (async () => {
      try {
        const main = await backend.chat.chats('main');
        let found = main.chats.find(c => c.id === chatId);
        if (!found) {
          found = (await backend.chat.chats('archived')).chats.find(c => c.id === chatId);
        }
        setState(found ?? null);
      } catch {
        setState(null);
      }
    })();
  };

  const changeState = async (patch: Parameters<typeof backend.chat.setState>[1], done: string) => {
    try {
      await backend.chat.setState(chatId, patch);
      show({ title: done, tone: 'success' });
    } catch (e) {
      fail('Could not change that', e);
    }
  };

  const clearChat = async () => {
    if (!(await confirm({ title: 'Clear this chat?', message: 'The messages disappear for you only. Everyone else keeps them. Messages you starred stay in Starred.', confirmLabel: 'Clear chat' }))) {
      return;
    }
    try {
      await backend.chat.clearChat(chatId);
      setWindow(false);
      setMessages([]);
      setHasOlder(false);
      setFocusId(null);
      show({ title: 'Chat cleared', tone: 'success' });
    } catch (e) {
      fail('Could not clear the chat', e);
    }
  };

  const removeChat = async () => {
    if (!(await confirm({ title: 'Delete this chat?', message: kind === 'dm' ? 'It leaves your list until someone writes again. The other person keeps everything.' : 'It leaves your list until someone writes again. You stay a member, and nobody else is affected.', confirmLabel: 'Delete chat' }))) {
      return;
    }
    try {
      await backend.chat.removeChat(chatId);
      navigation.goBack();
    } catch (e) {
      fail('Could not delete the chat', e);
    }
  };

  const block = async () => {
    if (!otherUserId || !(await confirm({ title: `Block ${title}?`, message: 'You will not see each other in messages or search. You can unblock later.', confirmLabel: 'Block' }))) {
      return;
    }
    try {
      await backend.chat.block(otherUserId, true);
      show({ title: `${title} is blocked`, tone: 'success' });
      navigation.goBack();
    } catch (e) {
      fail('Could not block', e);
    }
  };

  const infoScreen = () => {
    if (kind === 'custom') {
      navigation.navigate('GroupChatInfo', { chatId });
    } else if (kind === 'dm' && otherUserId) {
      navigation.navigate('PersonProfile', { userId: otherUserId });
    } else if (kind === 'society' && targetId) {
      navigation.navigate('SocietyDetail', { societyId: targetId });
    } else if (kind === 'group' && targetId) {
      navigation.navigate('GroupDetail', { groupId: targetId });
    }
  };

  const menuOptions: SheetOption[] = [
    { icon: Search, label: 'Search', onPress: () => setSearching(true) },
    { icon: Images, label: 'Media, links and documents', onPress: () => navigation.navigate('ChatMedia', { chatId, title, kind, otherUserId, photoUrl, targetId }) },
    { icon: Star, label: 'Starred messages', onPress: () => navigation.navigate('Starred') },
    { icon: state?.muted ? Volume2 : BellOff, label: state?.muted ? 'Unmute notifications' : 'Mute notifications', onPress: () => (state?.muted ? void changeState({ mutedFor: null }, 'Unmuted') : setMuteOpen(true)) },
    { icon: state?.archived ? ArchiveRestore : Archive, label: state?.archived ? 'Unarchive chat' : 'Archive chat', onPress: () => void changeState({ archived: !state?.archived }, state?.archived ? 'Chat restored' : 'Chat archived') },
    { icon: Info, label: kind === 'custom' ? 'Group info' : kind === 'dm' ? 'View profile' : kind === 'society' ? 'Society' : 'Study group', onPress: infoScreen },
    { icon: Eraser, label: 'Clear chat', onPress: () => void clearChat(), danger: true },
    { icon: Trash2, label: 'Delete chat', onPress: () => void removeChat(), danger: true },
  ];
  if (kind === 'society' && room?.canAdmin) {
    menuOptions.splice(4, 0, { icon: Megaphone, label: room.onlyAdminsPost ? 'Let everyone send messages' : 'Announcements only', onPress: () => void toggleAnnouncements() });
  }
  if (kind === 'dm') {
    menuOptions.push({ icon: Ban, label: 'Block', onPress: () => void block(), danger: true });
  }

  // The phone's back button first leaves a mode (choosing, searching, editing) before it leaves the chat.
  const modeRef = useRef({ selection, searching, editing, recording: recStart !== null });
  modeRef.current = { selection, searching, editing, recording: recStart !== null };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const m = modeRef.current;
      if (m.recording) {
        void discardVoice();
        return true;
      }
      if (m.selection) {
        setSelection(null);
        return true;
      }
      if (m.searching) {
        closeSearch();
        return true;
      }
      if (m.editing) {
        cancelEdit();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [discardVoice]);

  const subtitle = typingName
    ? kind === 'dm'
      ? 'typing...'
      : `${typingName} is typing...`
    : kind === 'dm' && presence
      ? presence.online
        ? 'online'
        : presence.lastSeenAt
          ? lastSeenText(presence.lastSeenAt)
          : undefined
      : undefined;

  const selecting = selection !== null;
  const lit = isDark ? 'rgba(255,102,0,0.22)' : 'rgba(255,102,0,0.16)';

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: chat.wallpaper }]} behavior="padding">
      {selecting ? (
        <SelectionBar count={selection.length} onClose={() => setSelection(null)} onCopy={copySelected} onForward={forwardSelected} onDelete={deleteSelected} />
      ) : searching ? (
        <ChatSearchBar value={query} onChange={setQuery} onClose={closeSearch} position={hits.length > 0 ? hitIndex + 1 : 0} total={hits.length} busy={searchBusy} onOlder={() => moveHit(1)} onNewer={() => moveHit(-1)} />
      ) : (
        <ChatHeader title={title} photoUrl={photoUrl} subtitle={subtitle} typing={typingName !== null} onBack={() => navigation.goBack()} onPress={kind === 'dm' || kind === 'custom' || targetId ? infoScreen : undefined} right={<ChatHeaderActions onSearch={() => setSearching(true)} onMore={openMenu} />} />
      )}
      {selecting || searching ? null : <PinnedBanner pinned={room?.pinned ?? null} onPress={() => room?.pinned && void goToMessage(room.pinned.id)} onUnpin={room?.canAdmin ? () => void pin(null) : undefined} />}
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={r => r.key}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.messages}
        onScroll={onScroll}
        scrollEventThrottle={64}
        initialNumToRender={40}
        onStartReached={() => void loadOlder()}
        onStartReachedThreshold={1.5}
        maintainVisibleContentPosition={keepPosition ? { minIndexForVisible: 1 } : undefined}
        onScrollToIndexFailed={info => {
          list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
          setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.4 }), 120);
        }}
        onContentSizeChange={() => stickToEnd.current && list.current?.scrollToEnd({ animated: false })}
        onLayout={() => stickToEnd.current && list.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={loadingOlder ? <ActivityIndicator color={colors.primary} style={styles.older} accessibilityLabel="Loading earlier messages" /> : undefined}
        ListEmptyComponent={<Text variant="small" color="textTertiary" style={styles.empty}>{messages === null ? '' : 'No messages yet. Say hello.'}</Text>}
        renderItem={({ item: r }) => {
          if (r.type === 'day') {
            return <DayChip label={r.label} />;
          }
          if (r.type === 'system') {
            return <SystemLine text={r.text} />;
          }
          const m = r.message;
          const chosen = selection?.includes(m.id) === true;
          return (
            <View style={[styles.row, chosen || focusId === m.id ? { backgroundColor: lit } : null]} accessibilityState={selecting ? { selected: chosen } : undefined}>
              <MessageBubble
                message={m}
                showSender={r.showSender}
                firstInRun={r.firstInRun}
                delivery={m.mine ? delivery(m) : null}
                selecting={selecting}
                onTap={() => !isTemp(m) && toggleSelect(m)}
                onLongPress={() => !isTemp(m) && setActionsFor(m)}
                onReply={() => !isTemp(m) && startReply(m)}
                onOpenQuote={id => void goToMessage(id)}
                onOpenImage={setViewing}
                onOpenFile={openFile}
                onReact={emoji => void react(m, emoji)}
                onShowReactions={() => void showReactions(m)}
              />
            </View>
          );
        }}
      />

      {away || windowMode ? (
        <PressableScale onPress={jumpToEnd} scaleTo={0.92} accessibilityRole="button" accessibilityLabel={newCount > 0 ? `${newCount} new messages, jump to the latest` : 'Jump to the latest message'} style={[styles.jump, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ChevronDown size={22} color={colors.text} />
          {newCount > 0 ? (
            <View style={[styles.jumpBadge, { backgroundColor: colors.primary }]}>
              <Text variant="caption" color="onPrimary" style={styles.jumpBadgeText}>
                {newCount > 99 ? '99+' : newCount}
              </Text>
            </View>
          ) : null}
        </PressableScale>
      ) : null}

      {uploading ? (
        <View style={[styles.uploading, { backgroundColor: colors.surfaceAlt }]}>
          <BrandLoader size={26} />
          <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.uploadingText}>
            Sending {uploading}...
          </Text>
        </View>
      ) : null}
      {selecting || searching ? null : room && !room.canPost ? (
        <LockedBar society={kind === 'society'} />
      ) : recStart !== null ? (
        <RecordingBar elapsedMs={recElapsed} onCancel={() => void discardVoice()} onSend={() => void sendVoice()} />
      ) : (
        <>
          <ReplyBanner message={replyTo} onCancel={() => setReplyTo(null)} />
          <EditBanner message={editing} onCancel={cancelEdit} />
          <MentionStrip people={mentionHits} onPick={pickMention} />
          <Composer
            text={text}
            inputRef={input}
            onText={onType}
            onSend={() => void send()}
            onAttach={() => setAttachOpen(true)}
            onCamera={() => void takePhoto()}
            onMic={editing ? undefined : () => void startVoice()}
          />
        </>
      )}

      <AttachSheet open={attachOpen} onClose={() => setAttachOpen(false)} onPhoto={() => void pickPhotos()} onCamera={() => void takePhoto()} onDocument={() => void pickDocument()} />
      <MessageActions
        message={actionsFor}
        onClose={() => setActionsFor(null)}
        onReact={emoji => actionsFor && void react(actionsFor, emoji)}
        onReply={() => actionsFor && startReply(actionsFor)}
        onCopy={() => actionsFor && copy(actionsFor)}
        onDelete={() => actionsFor && askDelete(actionsFor)}
        canEdit={actionsFor ? canEdit(actionsFor) : false}
        onEdit={() => actionsFor && startEdit(actionsFor)}
        onForward={() => {
          const m = actionsFor;
          setActionsFor(null);
          if (m) {
            forwardTo([m.id]);
          }
        }}
        onStar={() => actionsFor && void toggleStar(actionsFor)}
        onSelect={() => actionsFor && startSelect(actionsFor)}
        onPin={room?.canAdmin ? () => actionsFor && void pin(room.pinned?.id === actionsFor.id ? null : actionsFor.id) : undefined}
        isPinned={room?.pinned?.id === actionsFor?.id}
        onReport={() => {
          const m = actionsFor;
          setActionsFor(null);
          if (m) {
            reportContent('message', m.id, 'message');
          }
        }}
      />
      <OptionSheet visible={menuOpen} title={title} subtitle={state?.muted ? 'Muted' : undefined} options={menuOptions} onClose={() => setMenuOpen(false)} />
      <MuteSheet
        visible={muteOpen}
        muted={state?.muted === true}
        title={title}
        onClose={() => setMuteOpen(false)}
        onChoose={(choice: MuteChoice) => void changeState({ mutedFor: choice }, choice === null ? 'Unmuted' : 'Muted')}
      />
      <SendPreview
        files={preview}
        caption={caption}
        onCaption={setCaption}
        onRemove={i => setPreview(p => p.filter((_, j) => j !== i))}
        onCancel={() => {
          setPreview([]);
          setCaption('');
        }}
        onSend={() => void sendPicked()}
      />
      <ReactionsSheet groups={reactionGroups} onClose={() => setReactionGroups(null)} />
      <ImageViewer uri={viewing} onClose={() => setViewing(null)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  messages: { paddingHorizontal: 12, paddingVertical: 12, flexGrow: 1 },
  row: { marginHorizontal: -12, paddingHorizontal: 12 },
  older: { marginVertical: 10 },
  empty: { textAlign: 'center', marginTop: 40 },
  jump: { position: 'absolute', right: 16, bottom: 96, width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', elevation: 3 },
  jumpBadge: { position: 'absolute', top: -8, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  jumpBadgeText: { fontWeight: '700' },
  uploading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  uploadingText: { flex: 1 },
});
