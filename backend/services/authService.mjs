import {
  assertEmail,
  assertPassword,
  assertRequiredString,
  validateProfileUpdate,
} from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

export function registerUser(supabase, { email, password, fullName, emailRedirectTo }) {
  return executeService(async () => {
    const cleanEmail = assertEmail(email);
    const cleanPassword = assertPassword(password);
    const cleanName = assertRequiredString(fullName, 'full_name', 2, 120);

    // Note: Role is NEVER accepted from signup payload; DB trigger always defaults to 'student'.
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: cleanPassword,
      options: {
        data: { full_name: cleanName },
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
      },
    });
    if (error) throw error;
    return data;
  });
}

export function loginUser(supabase, { email, password }) {
  return executeService(async () => {
    const cleanEmail = assertEmail(email);
    if (typeof password !== 'string' || password.length === 0) {
      throw new Error('Password is required.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) throw error;
    return data;
  });
}

export function logoutUser(supabase) {
  return executeService(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return { signed_out: true };
  });
}

export function resetPassword(supabase, { email, redirectTo }) {
  return executeService(async () => {
    const cleanEmail = assertEmail(email);
    const { data, error } = await supabase.auth.resetPasswordForEmail(
      cleanEmail,
      redirectTo ? { redirectTo } : undefined,
    );
    if (error) throw error;
    return { sent: true, data };
  });
}

export function updatePassword(supabase, { newPassword }) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const cleanPassword = assertPassword(newPassword, 'newPassword');
    const { data, error } = await supabase.auth.updateUser({ password: cleanPassword });
    if (error) throw error;
    return data;
  });
}

export function getAuthenticatedUser(supabase) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const { data: roleRow, error: roleError } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();
    if (roleError) throw roleError;
    return { user, role: roleRow.role };
  });
}

export function getUserProfile(supabase) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const { data, error } = await supabase
      .from('profiles')
      .select('*, user_roles(role)')
      .eq('id', user.id)
      .single();
    if (error) throw error;
    return data;
  });
}

export function updateUserProfile(supabase, payload) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const updates = validateProfileUpdate(payload);
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}
