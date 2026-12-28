import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import KeyboardAwareView from "../components/KeyboardAwareView";
import { useForm, Controller } from "react-hook-form";
import axios from "axios";
import { useAuth } from "../context/Authprovider";
import { useTheme } from "../context/ThemeContext";
import Toast from "react-native-toast-message";
import { API_URL } from "../config/api";
import { SignalManager } from "../utils/SignalManager.js";

const SignupScreen = ({ navigation }) => {
  const [, , , login] = useAuth();
  const { colors } = useTheme();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { control, handleSubmit, watch, formState: { errors } } = useForm();

  const password = watch("password", "");

  const validatePasswordMatch = (value) => {
    return value === password || "Passwords do not match";
  };

  const validatePasswordStrength = (value) => {
    const hasUppercase = /[A-Z]/.test(value);
    const hasLowercase = /[a-z]/.test(value);
    const hasNumber = /[0-9]/.test(value);
    const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(value);

    if (!hasUppercase || !hasLowercase || !hasNumber || !hasSpecialChar) {
      return "Password must contain uppercase, lowercase, number, and special character";
    }
    return true;
  };

  const onSubmit = async (data) => {
    setLoading(true);
    try {
      // 1. Generate Signal Keys
      const bundle = await SignalManager.generateIdentity("temp_init");

      const userInfo = {
        name: data.name,
        email: data.email,
        password: data.password,
        confirmPassword: data.confirmPassword,
        publicKey: bundle.identityKey,
      };

      // 2. Signup
      const signupRes = await axios.post(`${API_URL}/user/signup`, userInfo);
      if (signupRes.data) {
        Toast.show({ type: 'success', text1: 'Signup successful' });
        
        // 3. Publish Keys
        if (signupRes.data.token) {
          await axios.post(`${API_URL}/user/keys/publish`, bundle, {
              headers: { 'Authorization': `Bearer ${signupRes.data.token}` }
          });
        }

        // Save and set user session
        await login(signupRes.data);
      }
    } catch (error) {
      console.error("Signup error", error);
      if (error.response) {
        Toast.show({ type: 'error', text1: 'Error', text2: error.response.data.error });
      } else {
        Toast.show({ type: 'error', text1: 'Signup failed', text2: error.message });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.authBg }]}>
      <KeyboardAwareView style={styles.flex}>
        <ScrollView
          contentContainerStyle={[styles.scrollContainer, { backgroundColor: colors.authBg }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.formCard, { backgroundColor: colors.authCard }]}>
        <Text style={[styles.title, { color: colors.text }]}>Chat <Text style={styles.titleHighlight}>App</Text></Text>
        <Text style={[styles.subtitle, { color: colors.text }]}>Signup</Text>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Name</Text>
        <Controller
          control={control}
          rules={{ required: 'Name is required' }}
          render={({ field: { onChange, onBlur, value } }) => (
            <TextInput
              style={[styles.input, { backgroundColor: colors.authInput, color: colors.text }]}
              placeholder="Name"
              placeholderTextColor={colors.textSecondary}
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
            />
          )}
          name="name"
        />
        {errors.name && <Text style={styles.errorText}>{errors.name.message}</Text>}

        <Text style={[styles.label, { color: colors.textSecondary }]}>Email</Text>
        <Controller
          control={control}
          rules={{ required: 'Email is required' }}
          render={({ field: { onChange, onBlur, value } }) => (
            <TextInput
              style={[styles.input, { backgroundColor: colors.authInput, color: colors.text }]}
              placeholder="Email"
              placeholderTextColor={colors.textSecondary}
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          )}
          name="email"
        />
        {errors.email && <Text style={styles.errorText}>{errors.email.message}</Text>}

        <Text style={[styles.label, { color: colors.textSecondary }]}>Password</Text>
        <View style={[styles.passwordContainer, { backgroundColor: colors.authInput }]}>
          <Controller
            control={control}
            rules={{ required: 'Password is required', validate: validatePasswordStrength }}
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={[styles.passwordInput, { color: colors.text }]}
                placeholder="Password"
                placeholderTextColor={colors.textSecondary}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                secureTextEntry={!showPassword}
              />
            )}
            name="password"
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
            <Text style={styles.showHideText}>{showPassword ? "Hide" : "Show"}</Text>
          </TouchableOpacity>
        </View>
        {errors.password && <Text style={styles.errorText}>{errors.password.message}</Text>}

        <Text style={[styles.label, { color: colors.textSecondary }]}>Confirm Password</Text>
        <View style={[styles.passwordContainer, { backgroundColor: colors.authInput }]}>
          <Controller
            control={control}
            rules={{ required: 'Confirm Password is required', validate: validatePasswordMatch }}
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={[styles.passwordInput, { color: colors.text }]}
                placeholder="Confirm Password"
                placeholderTextColor={colors.textSecondary}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                secureTextEntry={!showConfirmPassword}
              />
            )}
            name="confirmPassword"
          />
          <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
            <Text style={styles.showHideText}>{showConfirmPassword ? "Hide" : "Show"}</Text>
          </TouchableOpacity>
        </View>
        {errors.confirmPassword && <Text style={styles.errorText}>{errors.confirmPassword.message}</Text>}

        <View style={styles.footer}>
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={[styles.signupLink, { color: colors.text }]}>Have an account? <Text style={styles.signupLinkHighlight}>Login</Text></Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={handleSubmit(onSubmit)} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Signup</Text>}
          </TouchableOpacity>
        </View>
          </View>
        </ScrollView>
      </KeyboardAwareView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  scrollContainer: { flexGrow: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center', padding: 20 },
  formCard: { width: '100%', maxWidth: 400, backgroundColor: '#1e293b', padding: 25, borderRadius: 15, borderWidth: 1, borderColor: '#22c55e' },
  title: { fontSize: 32, color: '#fff', textAlign: 'center', marginBottom: 10 },
  titleHighlight: { color: '#22c55e', fontWeight: 'bold' },
  subtitle: { fontSize: 24, color: '#fff', fontWeight: 'bold', marginBottom: 20 },
  label: { color: '#94a3b8', marginBottom: 5, marginTop: 10 },
  input: { backgroundColor: '#334155', color: '#fff', padding: 12, borderRadius: 8, fontSize: 16 },
  passwordContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#334155', borderRadius: 8, paddingRight: 10 },
  passwordInput: { flex: 1, color: '#fff', padding: 12, fontSize: 16 },
  showHideText: { color: '#22c55e', fontWeight: '600' },
  errorText: { color: '#ef4444', fontSize: 12, marginTop: 5 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 30 },
  signupLink: { color: '#fff' },
  signupLinkHighlight: { color: '#3b82f6' },
  button: { backgroundColor: '#22c55e', paddingVertical: 10, paddingHorizontal: 25, borderRadius: 8 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});

export default SignupScreen;
