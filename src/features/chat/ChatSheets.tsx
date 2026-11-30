import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BellOff, Clock, Volume2 } from 'lucide-react-native';

import { Avatar, PressableScale, Text } from '../../components/ui';
import { useTheme } from '../../theme';
import type { ReactionGroup } from '../../types/domain';
import { useChatColors } from './ChatParts';

export interface SheetOption {
  icon: React.ComponentType<{ size?: number; color?: string }>;
  label: string;
  onPress: () => void;
  danger?: boolean;
}

interface SheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  options: SheetOption[];
  onClose: () => void;
}

/** A list of choices sliding up from the bottom: used for what you can do with a chat, and for how long to mute it. */
export function OptionSheet({ visible, title, subtitle, options, onClose }: SheetProps) {
  const { colors, shadow } = useTheme();
  const c = useChatColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable onPress={() => undefined} style={[styles.sheet, { backgroundColor: c.panel, paddingBottom: insets.bottom + 12 }, shadow(3)]}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={styles.head}>
            <Text variant="cardTitle" numberOfLines={1} style={{ color: c.text }}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="caption" numberOfLines={1} style={{ color: c.meta }}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {options.map(o => (
            <PressableScale
              key={o.label}
              scaleTo={0.985}
              accessibilityRole="button"
              accessibilityLabel={o.label}
              onPress={() => {
                onClose();
                o.onPress();
              }}
              style={styles.option}>
              <o.icon size={22} color={o.danger ? colors.danger : c.icon} />
              <Text variant="body" style={{ color: o.danger ? colors.danger : c.text }}>
                {o.label}
              </Text>
            </PressableScale>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export type MuteChoice = '8h' | '1w' | 'always' | null;

/** "Mute notifications for ...": 8 hours, a week, or always (and "Unmute" when it is already muted). */
export function MuteSheet({ visible, muted, title, onClose, onChoose }: { visible: boolean; muted: boolean; title: string; onClose: () => void; onChoose: (choice: MuteChoice) => void }) {
  const options: SheetOption[] = [
    { icon: Clock, label: '8 hours', onPress: () => onChoose('8h') },
    { icon: Clock, label: '1 week', onPress: () => onChoose('1w') },
    { icon: BellOff, label: 'Always', onPress: () => onChoose('always') },
  ];
  if (muted) {
    options.push({ icon: Volume2, label: 'Unmute', onPress: () => onChoose(null) });
  }
  return <OptionSheet visible={visible} title="Mute notifications" subtitle={title} options={options} onClose={onClose} />;
}

/** Who reacted to a message, grouped by emoji (press and hold a reaction under a message). */
export function ReactionsSheet({ groups, onClose }: { groups: ReactionGroup[] | null; onClose: () => void }) {
  const c = useChatColors();
  const { shadow } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={groups !== null} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable onPress={() => undefined} style={[styles.sheet, { backgroundColor: c.panel, paddingBottom: insets.bottom + 12, maxHeight: '70%' }, shadow(3)]}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={styles.head}>
            <Text variant="cardTitle" style={{ color: c.text }}>
              Reactions
            </Text>
          </View>
          <ScrollView>
            {(groups ?? []).length === 0 ? (
              <Text variant="small" style={[styles.head, { color: c.meta }]}>
                No reactions any more.
              </Text>
            ) : null}
            {(groups ?? []).map(g =>
              g.users.map(u => (
                <View key={`${g.emoji}-${u.uid}`} style={styles.person} accessible accessibilityLabel={`${u.mine ? 'You' : u.name} reacted ${g.emoji}`}>
                  <Avatar name={u.name} uri={u.photoUrl} size={36} />
                  <Text variant="body" numberOfLines={1} style={{ color: c.text, flex: 1 }}>
                    {u.mine ? 'You' : u.name}
                  </Text>
                  <Text variant="title3">{g.emoji}</Text>
                </View>
              )),
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, minHeight: 52 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 12, borderTopRightRadius: 12, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 8 },
  head: { paddingHorizontal: 20, paddingBottom: 8, gap: 2 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, minHeight: 52 },
});
