import React from 'react';
import { useMemo } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { typography } from '../../../theme/typography';
import { BrandHeader } from '../components/Brand';
import { AuthTextField } from '../components/AuthTextField';
import { PrimaryButton } from '../components/PrimaryButton';

type LoginScreenProps = {
  email: string;
  password: string;
  rememberMe: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onRememberChange: () => void;
  onSignIn: () => void;
  onForgotPassword: () => void;
  onCreateAccount: () => void;
  loading?: boolean;
};

export function LoginScreen({
  email,
  password,
  rememberMe,
  onEmailChange,
  onPasswordChange,
  onRememberChange,
  onSignIn,
  onForgotPassword,
  onCreateAccount,
  loading = false,
}: LoginScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.container}>
        <BrandHeader />
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to continue to your organizations and team spaces.</Text>

        <View style={styles.card}>
          <AuthTextField
            label="Email address"
            value={email}
            onChangeText={onEmailChange}
            placeholder="Enter your email"
            icon="email"
            keyboardType="email-address"
          />
          <AuthTextField
            label="Password"
            value={password}
            onChangeText={onPasswordChange}
            placeholder="Enter your password"
            icon="lock"
            secureTextEntry
          />

          <View style={styles.optionsRow}>
            <TouchableOpacity onPress={onRememberChange} style={styles.rememberButton} activeOpacity={0.7}>
              <View style={[styles.checkbox, rememberMe ? styles.checkboxChecked : null]}>
                {rememberMe ? <Text style={styles.checkmark}>✓</Text> : null}
              </View>
              <Text style={styles.rememberText}>Remember me</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onForgotPassword} activeOpacity={0.7}>
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>
          </View>

          <PrimaryButton title="Sign in" onPress={onSignIn} loading={loading} />
        </View>

        <TouchableOpacity style={styles.secondaryButton} onPress={onCreateAccount} accessibilityRole="button">
          <Text style={styles.secondaryButtonText}>Create account</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 26 },
  container: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { ...typography.h1, color: colors.text },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 20, maxWidth: 320 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
  },
  optionsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -1, marginBottom: 16 },
  rememberButton: { flexDirection: 'row', alignItems: 'center' },
  checkbox: {
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: colors.muted,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: colors.surface, fontSize: 10, fontWeight: '900', lineHeight: 12 },
  rememberText: { color: colors.muted, fontSize: 10 },
  forgotText: { color: colors.primary, fontSize: 10, fontWeight: '700' },
  secondaryButton: {
    minHeight: 52,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  secondaryButtonText: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
