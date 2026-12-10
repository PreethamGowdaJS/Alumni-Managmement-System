import {
  assertSafeStoragePath,
  assertUuid,
  validateFileUpload,
} from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

function sanitizeFileName(fileName) {
  const clean = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return clean.slice(-80);
}

export function uploadAvatar(supabase, { fileBody, fileName, mimeType, sizeBytes }) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    validateFileUpload({ mimeType, sizeBytes, fileName }, 'avatar');

    const safeName = `${Date.now()}_${sanitizeFileName(fileName)}`;
    const storagePath = `${user.id}/${safeName}`;

    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(storagePath, fileBody, {
        contentType: mimeType,
        upsert: false,
      });
    if (error) throw error;

    await supabase
      .from('profiles')
      .update({ avatar_path: data.path })
      .eq('id', user.id);

    return data;
  });
}

export function getAvatarSignedUrl(supabase, avatarPath, expiresInSeconds = 3600) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const cleanPath = assertSafeStoragePath(avatarPath, 'avatarPath');
    const { data, error } = await supabase.storage
      .from('avatars')
      .createSignedUrl(cleanPath, expiresInSeconds);
    if (error) throw error;
    return data;
  });
}

export function uploadResume(supabase, { jobId, fileBody, fileName, mimeType, sizeBytes }) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const cleanJobId = assertUuid(jobId, 'jobId');
    validateFileUpload({ mimeType, sizeBytes, fileName }, 'resume');

    const safeName = `${Date.now()}_${sanitizeFileName(fileName)}`;
    const storagePath = `${user.id}/${cleanJobId}/${safeName}`;

    const { data, error } = await supabase.storage
      .from('resumes')
      .upload(storagePath, fileBody, {
        contentType: mimeType,
        upsert: false,
      });
    if (error) throw error;
    return data;
  });
}

export function getResumeSignedUrl(supabase, resumePath, expiresInSeconds = 900) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const cleanPath = assertSafeStoragePath(resumePath, 'resumePath');
    const { data, error } = await supabase.storage
      .from('resumes')
      .createSignedUrl(cleanPath, expiresInSeconds);
    if (error) throw error;
    return data;
  });
}
