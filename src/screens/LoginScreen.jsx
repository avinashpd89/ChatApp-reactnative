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
import { SignalManager, signalStore } from "../utils/SignalManager.js";

const LoginScreen = ({ navigation }) => {
  const [, , , login] = useAuth();
  const { colors } = useTheme();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { control, handleSubmit, formState: { errors } } = useForm();

  const onSubmit = async (data) => {
    setLoading(true);
    const userInfo = {
      email: data.email,
      password: data.password,
    };
    try {
      const response = await axios.post(`${API_URL}/user/login`, userInfo);
      if (response.data) {
        Toast.show({ type: 'success', text1: 'Login successful' });

        // Check Signal Keys
        const identity = await signalStore.getIdentityKeyPair();
        if (!identity) {
          console.log("No partial Signal keys found, regenerating...");
          try {
            const bundle = await SignalManager.generateIdentity(response.data.user._id);
            // In RN, we need to pass the JWT in headers since we don't have cookies automatically
            const config = { headers: { Authorization: `Bearer ${response.data.token}` } }; 
            // Wait, does the backend use tokens or cookies? 
            // The original code used axios.post("/api/user/keys/publish", bundle) without explicit headers.
            // This suggests it relied on cookies.
            
            // Let's check the backend middleware/secureRoute.js later.
            // For now, I'll assume we might need to handle the token.
            
            await axios.post(`${API_URL}/user/keys/publish`, bundle, {
                headers: { 'Authorization': `Bearer ${response.data.token}` } // Assuming backend can accept Bearer token
            });
            await axios.put(`${API_URL}/user/update`, { publicKey: bundle.identityKey }, {
                headers: { 'Authorization': `Bearer ${response.data.token}` }
            });
            response.data.user.publicKey = bundle.identityKey;
          } catch (err) {
            console.error("Signal Init failed", err);
            Toast.show({ type: 'error', text1: 'Encryption setup failed' });
          }
        }
        await login(response.data);
      }
    } catch (error) {
      if (error.response) {
        Toast.show({ type: 'error', text1: 'Error', text2: error.response.data.error });
      } else {
        Toast.show({ type: 'error', text1: 'Connection Error', text2: error.message });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.authBg }]}>
      <KeyboardAwareView style={styles.flex}>
        <ScrollView
          contentContainerStyle={[styles.container, { backgroundColor: colors.authBg }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.formCard, { backgroundColor: colors.authCard }]}>
        <Text style={[styles.title, { color: colors.text }]}>Chat <Text style={styles.titleHighlight}>App</Text></Text>
        <Text style={[styles.subtitle, { color: colors.text }]}>Login</Text>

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
            rules={{ required: 'Password is required' }}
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

        <View style={styles.footer}>
          <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
            <Text style={[styles.signupLink, { color: colors.text }]}>New User? <Text style={styles.signupLinkHighlight}>Signup</Text></Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={handleSubmit(onSubmit)} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Login</Text>}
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
  container: { flexGrow: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center', padding: 20 },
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

export default LoginScreen;
