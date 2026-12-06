import React from 'react';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { BrandHeader } from '../components/Brand';
import { AuthTextField } from '../components/AuthTextField';
import { PrimaryButton } from '../components/PrimaryButton';

type SignUpScreenProps = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  onFullNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onCreateAccount: () => void;
  onSignIn: () => void;
  loading?: boolean;
};

export function SignUpScreen({
  fullName,
  email,
  password,
  confirmPassword,
  onFullNameChange,
  onEmailChange,
  onPasswordChange,
  onConfirmPasswordChange,
  onCreateAccount,
  onSignIn,
  loading = false,
}: SignUpScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  // Inline validation — only show errors once user has typed something
  const passwordTooShort = password.length > 0 && password.length < 8;
  const passwordMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.container}>
        <BrandHeader />
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>Join your team and keep every plan, update, and conversation in one place.</Text>

        <View style={styles.card}>
          <AuthTextField
            label="Full name"
            value={fullName}
            onChangeText={onFullNameChange}
            placeholder="Enter your name"
            icon="user"
            autoCapitalize="words"
            textContentType="name"
          />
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
            error={passwordTooShort ? 'Password should be at least 8 characters' : undefined}
          />
          <AuthTextField
            label="Password confirmation"
            value={confirmPassword}
            onChangeText={onConfirmPasswordChange}
            placeholder="Re-enter your password"
            icon="lock"
            secureTextEntry
            error={passwordMismatch ? 'Password does not match' : undefined}
          />
          <PrimaryButton title="Create account" onPress={onCreateAccount} loading={loading} style={styles.submit} />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <TouchableOpacity onPress={onSignIn}>
            <Text style={styles.footerLink}>Sign in</Text>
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
  title: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.7 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 6, marginBottom: 22, maxWidth: 320 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    shadowColor: colors.text,
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  submit: { marginTop: 6 },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 26 },
  footerText: { color: colors.muted, fontSize: 13 },
  footerLink: { color: colors.primary, fontSize: 13, fontWeight: '700' },
});
