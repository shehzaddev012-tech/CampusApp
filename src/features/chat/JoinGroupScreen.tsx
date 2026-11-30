import React, { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { KeyRound, UsersRound } from 'lucide-react-native';

import { Avatar, Button, Input, Text, TopBar } from '../../components/ui';
import type { AppStackParamList } from '../../navigation/types';
import { backend } from '../../services';
import { ApiError } from '../../services/api/http';
import { useToast } from '../../store/toastStore';
import { GUTTER, useTheme } from '../../theme';
import type { GroupInvitePreview } from '../../types/domain';

type Props = NativeStackScreenProps<AppStackParamList, 'JoinGroup'>;

/** Join a group a classmate shared a code for. The person sees the group first and joins only when they choose to. */
export function JoinGroupScreen({ navigation }: Props) {
  const { colors, radius } = useTheme();
  const show = useToast(s => s.show);
  const [code, setCode] = useState('');
  const [found, setFound] = useState<GroupInvitePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  const look = async () => {
    if (clean.length < 6 || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setFound(await backend.chat.previewInvite(clean));
    } catch (e) {
      setFound(null);
      setError(e instanceof ApiError && e.status === 404 ? 'This code is not valid any more. Ask the group admin for a new one.' : 'Could not check the code. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    if (!found || busy) {
      return;
    }
    setBusy(true);
    try {
      const r = await backend.chat.joinByCode(clean);
      navigation.replace('Chat', { chatId: r.id, title: r.title, kind: 'custom' });
    } catch (e) {
      show({ title: 'Could not join', body: e instanceof ApiError ? e.message : undefined, tone: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: colors.background }]} behavior="padding">
      <TopBar close title="Join with a code" onBack={() => navigation.goBack()} />
      <View style={styles.body}>
        <Input
          label="Invite code"
          placeholder="For example K7M2QXH4TB"
          value={code}
          onChangeText={t => {
            setCode(t);
            setFound(null);
            setError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={24}
          autoFocus
          icon={KeyRound}
          onSubmitEditing={() => void look()}
          returnKeyType="search"
        />
        {error ? (
          <Text variant="small" color="danger" style={styles.gap}>
            {error}
          </Text>
        ) : null}
        {found ? (
          <View style={[styles.card, { borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface }]}>
            <Avatar name={found.name} size={56} />
            <Text variant="title3" style={styles.center}>
              {found.name}
            </Text>
            <Text variant="small" color="textSecondary">
              <UsersRound size={14} color={colors.textSecondary} /> {found.people} {found.people === 1 ? 'person' : 'people'}
            </Text>
            {found.about ? (
              <Text variant="body" color="textSecondary" style={styles.center}>
                {found.about}
              </Text>
            ) : null}
            <Text variant="caption" color="textTertiary" style={styles.center}>
              {found.alreadyIn ? 'You are already in this group.' : 'You will see messages sent after you join.'}
            </Text>
          </View>
        ) : null}
        <View style={styles.gap}>
          {found ? (
            <Button title={found.alreadyIn ? 'Open group' : 'Join group'} onPress={() => void join()} loading={busy} />
          ) : (
            <Button title="Find group" onPress={() => void look()} loading={busy} disabled={clean.length < 6} />
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { paddingHorizontal: GUTTER, paddingTop: 16 },
  gap: { marginTop: 16 },
  center: { textAlign: 'center' },
  card: { alignItems: 'center', gap: 8, borderWidth: 1, padding: 20, marginTop: 16 },
});
