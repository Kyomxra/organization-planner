import React, { useMemo } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';

interface NoteTypeModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectManual: () => void;
  onSelectVoice: () => void;
}

export function NoteTypeModal({
  visible,
  onClose,
  onSelectManual,
  onSelectVoice,
}: NoteTypeModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={10}>
              <Text style={styles.closeIcon}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>New note</Text>
            <View style={styles.headerSpacer} />
          </View>

          <View style={styles.content}>
            <TouchableOpacity
              style={styles.optionCard}
              onPress={onSelectManual}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Manual Note"
            >
              <View style={styles.iconBox}>
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path
                    d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth={1.8}
                    strokeLinejoin="round"
                  />
                  <Path
                    d="M13.5 6.5l3 3"
                    stroke={colors.primary}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                  />
                </Svg>
              </View>
              <View style={styles.textCol}>
                <Text style={styles.optionTitle}>Manual Note</Text>
                <Text style={styles.optionSub}>Write your note</Text>
              </View>
              <Svg width={16} height={16} viewBox="0 0 20 20">
                <Path
                  d="M7 4L13 10L7 16"
                  fill="none"
                  stroke={colors.muted}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.optionCard}
              onPress={onSelectVoice}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="AI Voice Note"
            >
              <View style={[styles.iconBox, styles.voiceIconBox]}>
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Rect
                    x="9"
                    y="3"
                    width="6"
                    height="11"
                    rx="3"
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth={1.8}
                  />
                  <Path
                    d="M6 11a6 6 0 0 0 12 0"
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                  />
                  <Path
                    d="M12 17v4M9 21h6"
                    stroke={colors.primary}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                  />
                </Svg>
              </View>
              <View style={styles.textCol}>
                <Text style={styles.optionTitle}>AI Voice Note</Text>
                <Text style={styles.optionSub}>Record · Transcribe · Summarize</Text>
              </View>
              <Svg width={16} height={16} viewBox="0 0 20 20">
                <Path
                  d="M7 4L13 10L7 16"
                  fill="none"
                  stroke={colors.muted}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 44 : 32,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 10,
  },
  handle: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeIcon: {
    fontSize: 16,
    color: colors.text,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.3,
  },
  headerSpacer: {
    width: 32,
  },
  content: {
    paddingHorizontal: 20,
    gap: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  voiceIconBox: {
    backgroundColor: colors.secondarySoft,
  },
  textCol: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 2,
  },
  optionSub: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: '500',
  },
});
