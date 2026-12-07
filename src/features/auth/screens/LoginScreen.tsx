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

          <PrimaryButton title="Sign in  →" onPress={onSignIn} loading={loading} />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>New to Orbit? </Text>
          <TouchableOpacity onPress={onCreateAccount}>
            <Text style={styles.footerLink}>Create an account</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 32 },
  container: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { ...typography.h1, color: colors.text, fontWeight: '800' },
  subtitle: { ...typography.bodyMedium, color: colors.muted, marginTop: 6, marginBottom: 24, maxWidth: 320 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    shadowColor: colors.text,
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  optionsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, marginBottom: 20 },
  rememberButton: { flexDirection: 'row', alignItems: 'center' },
  checkbox: {
    width: 18,
    height: 18,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', lineHeight: 13 },
  rememberText: { color: colors.textSecondary, fontSize: 13, fontWeight: '500' },
  forgotText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 28 },
  footerText: { color: colors.muted, fontSize: 13 },
  footerLink: { color: colors.primary, fontSize: 13, fontWeight: '700' },
});
