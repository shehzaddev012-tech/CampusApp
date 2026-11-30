import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme';
import { PressableScale } from './PressableScale';
import type { IconType } from './types';

interface Props {
  icon: IconType;
  onPress?: () => void;
  size?: number;
  /** Show a small unread dot. */
  dot?: boolean;
  variant?: 'outline' | 'plain';
  /** On a navy bar: a translucent fill and a light icon. */
  onDark?: boolean;
  accessibilityLabel: string;
}

export function IconButton({
  icon: Icon,
  onPress,
  size = 44,
  dot,
  variant = 'outline',
  onDark,
  accessibilityLabel,
}: Props) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: 8,
          backgroundColor: onDark ? 'rgba(255,255,255,0.12)' : variant === 'outline' ? colors.surface : 'transparent',
          borderWidth: variant === 'outline' && !onDark ? 1 : 0,
          borderColor: colors.border,
        },
      ]}>
      <Icon size={size * 0.46} color={onDark ? colors.onInverse : colors.text} strokeWidth={2.1} />
      {dot ? (
        <View style={[styles.dot, { backgroundColor: colors.primary, borderColor: colors.surface }]} />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
});
