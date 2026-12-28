import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from '../themed-text';

type Props = {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Buttons pinned under the scrolling form. */
  footer?: React.ReactNode;
  children: React.ReactNode;
};

// A bottom sheet for the add / edit forms: the form scrolls, the action buttons stay in view above the keyboard.
export function FormSheet({ title, subtitle, onClose, footer, children }: Props) {
  const theme = useTheme();

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.avoid} pointerEvents="box-none">
        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <View style={styles.header}>
            <ThemedText type="heading" accessibilityRole="header">
              {title}
            </ThemedText>
            {subtitle ? (
              <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                {subtitle}
              </ThemedText>
            ) : null}
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15,27,21,0.45)' },
  avoid: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
  header: { paddingHorizontal: 20, paddingBottom: 4 },
  body: { padding: 20, paddingTop: 12, gap: 14 },
  footer: { padding: 20, paddingTop: 8, gap: 8 },
});
