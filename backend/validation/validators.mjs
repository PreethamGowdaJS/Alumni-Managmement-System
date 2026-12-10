/**
 * REVA ALUMNI CONNECT - Centralized Input Validation & Error Normalization
 * Mirrors PostgreSQL constraints so bad payloads fail fast while DB constraints
 * remain the final enforcement boundary.
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/;
const REG_NO_REGEX = /^[A-Za-z0-9/-]{4,30}$/;
const DEPT_CODE_REGEX = /^[A-Z0-9_-]{2,15}$/;
const LINKEDIN_REGEX = /^https:\/\/([a-z0-9-]+\.)*linkedin\.com\/.*$/i;
const HTTP_URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

export const ALLOWED_ROLES = ['student', 'alumni', 'admin'];
export const ALLOWED_VISIBILITY = ['public', 'alumni_and_students', 'private'];
export const ALLOWED_EVENT_TYPES = ['reunion', 'workshop', 'webinar', 'networking', 'seminar', 'other'];
export const ALLOWED_EVENT_MODES = ['online', 'offline', 'hybrid'];
export const ALLOWED_EVENT_STATUSES = ['draft', 'published', 'cancelled', 'completed'];
export const ALLOWED_EMPLOYMENT_TYPES = ['internship', 'full_time', 'part_time', 'remote', 'contract'];
export const ALLOWED_ANNOUNCEMENT_TYPES = ['general', 'event', 'career', 'university_update', 'urgent'];
export const ALLOWED_ANNOUNCEMENT_STATUSES = ['draft', 'published', 'archived'];

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_ALLOWED_MIME = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export class ValidationError extends Error {
  constructor(message, field = null, code = 'VALIDATION_ERROR') {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
    this.code = code;
    this.status = 400;
  }
}

export function assertUuid(value, field = 'id') {
  if (typeof value !== 'string' || !UUID_REGEX.test(value)) {
    throw new ValidationError(`Invalid UUID for ${field}.`, field);
  }
  return value;
}

export function assertRequiredString(value, field, min = 1, max = 500) {
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} must be a string.`, field);
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new ValidationError(`${field} must be between ${min} and ${max} characters.`, field);
  }
  return trimmed;
}

export function assertOptionalString(value, field, min = 1, max = 500) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return assertRequiredString(value, field, min, max);
}

export function assertEmail(value, field = 'email') {
  if (typeof value !== 'string') {
    throw new ValidationError('Email is required.', field);
  }
  const normalized = value.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    throw new ValidationError('Please provide a valid email address.', field);
  }
  return normalized;
}

export function assertPassword(value, field = 'password') {
  if (typeof value !== 'string' || value.length < 8) {
    throw new ValidationError('Password must be at least 8 characters long.', field);
  }
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)) {
    throw new ValidationError(
      'Password must include uppercase, lowercase, and numeric characters.',
      field,
    );
  }
  return value;
}

export function assertEnum(value, allowed, field) {
  if (!allowed.includes(value)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}.`, field);
  }
  return value;
}

export function assertSafeStoragePath(pathValue, field = 'path') {
  if (pathValue === undefined || pathValue === null || pathValue === '') return null;
  if (typeof pathValue !== 'string' || pathValue.length < 3 || pathValue.length > 500) {
    throw new ValidationError(`Invalid storage ${field}.`, field);
  }
  if (pathValue.includes('..') || pathValue.startsWith('/')) {
    throw new ValidationError(`Unsafe storage ${field} detected.`, field);
  }
  return pathValue;
}

export function validateProfileUpdate(payload) {
  const result = {};
  if (payload.full_name !== undefined) {
    result.full_name = assertRequiredString(payload.full_name, 'full_name', 2, 120);
  }
  if (payload.phone_number !== undefined) {
    if (payload.phone_number === null || payload.phone_number === '') {
      result.phone_number = null;
    } else if (typeof payload.phone_number !== 'string' || !PHONE_REGEX.test(payload.phone_number.trim())) {
      throw new ValidationError('Invalid phone_number format.', 'phone_number');
    } else {
      result.phone_number = payload.phone_number.trim();
    }
  }
  if (payload.avatar_path !== undefined) {
    result.avatar_path = assertSafeStoragePath(payload.avatar_path, 'avatar_path');
  }
  if (payload.city !== undefined) {
    result.city = assertOptionalString(payload.city, 'city', 1, 100);
  }
  if (payload.country !== undefined) {
    result.country = assertOptionalString(payload.country, 'country', 2, 100);
  }
  if (payload.bio !== undefined) {
    result.bio = assertOptionalString(payload.bio, 'bio', 0, 1000);
  }
  return result;
}

export function validateAlumniSubmission(payload) {
  const maxYear = new Date().getUTCFullYear() + 1;
  const gradYear = Number(payload.graduation_year);
  if (!Number.isInteger(gradYear) || gradYear < 1950 || gradYear > maxYear) {
    throw new ValidationError(`graduation_year must be between 1950 and ${maxYear}.`, 'graduation_year');
  }

  const regNumber = assertRequiredString(payload.registration_number, 'registration_number', 4, 30).toUpperCase();
  if (!REG_NO_REGEX.test(regNumber)) {
    throw new ValidationError('registration_number contains unsupported characters.', 'registration_number');
  }

  let linkedinUrl = null;
  if (payload.linkedin_url) {
    linkedinUrl = assertRequiredString(payload.linkedin_url, 'linkedin_url', 10, 300);
    if (!LINKEDIN_REGEX.test(linkedinUrl)) {
      throw new ValidationError('linkedin_url must be a valid https://linkedin.com URL.', 'linkedin_url');
    }
  }

  let portfolioUrl = null;
  if (payload.portfolio_url) {
    portfolioUrl = assertRequiredString(payload.portfolio_url, 'portfolio_url', 8, 300);
    if (!HTTP_URL_REGEX.test(portfolioUrl)) {
      throw new ValidationError('portfolio_url must be a valid http(s) URL.', 'portfolio_url');
    }
  }

  const skills = Array.isArray(payload.skills)
    ? payload.skills.map((s) => String(s).trim()).filter(Boolean)
    : [];
  if (skills.length > 30) {
    throw new ValidationError('A maximum of 30 skills may be specified.', 'skills');
  }

  return {
    department_id: assertUuid(payload.department_id, 'department_id'),
    registration_number: regNumber,
    degree: assertRequiredString(payload.degree, 'degree', 2, 80),
    graduation_year: gradYear,
    current_company: assertOptionalString(payload.current_company, 'current_company', 1, 120),
    job_title: assertOptionalString(payload.job_title, 'job_title', 1, 120),
    industry: assertOptionalString(payload.industry, 'industry', 1, 100),
    skills,
    linkedin_url: linkedinUrl,
    portfolio_url: portfolioUrl,
    professional_experience: assertOptionalString(payload.professional_experience, 'professional_experience', 1, 4000),
    profile_visibility: payload.profile_visibility
      ? assertEnum(payload.profile_visibility, ALLOWED_VISIBILITY, 'profile_visibility')
      : 'alumni_and_students',
  };
}

export function validateEventInput(payload) {
  const startDate = new Date(payload.start_date);
  const endDate = new Date(payload.end_date);
  const deadline = new Date(payload.registration_deadline);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || Number.isNaN(deadline.getTime())) {
    throw new ValidationError('Valid ISO timestamps are required for start_date, end_date, and registration_deadline.');
  }
  if (endDate <= startDate) {
    throw new ValidationError('end_date must be strictly after start_date.', 'end_date');
  }
  if (deadline > startDate) {
    throw new ValidationError('registration_deadline must be on or before start_date.', 'registration_deadline');
  }

  let capacity = null;
  if (payload.capacity !== undefined && payload.capacity !== null) {
    capacity = Number(payload.capacity);
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new ValidationError('capacity must be a positive integer.', 'capacity');
    }
  }

  let meetingUrl = null;
  if (payload.meeting_url) {
    meetingUrl = assertRequiredString(payload.meeting_url, 'meeting_url', 8, 500);
    if (!HTTP_URL_REGEX.test(meetingUrl)) {
      throw new ValidationError('meeting_url must be a valid http(s) URL.', 'meeting_url');
    }
  }

  return {
    title: assertRequiredString(payload.title, 'title', 3, 150),
    description: assertRequiredString(payload.description, 'description', 10, 5000),
    event_type: assertEnum(payload.event_type ?? 'other', ALLOWED_EVENT_TYPES, 'event_type'),
    location: assertRequiredString(payload.location, 'location', 2, 255),
    event_mode: assertEnum(payload.event_mode ?? 'offline', ALLOWED_EVENT_MODES, 'event_mode'),
    meeting_url: meetingUrl,
    start_date: startDate.toISOString(),
    end_date: endDate.toISOString(),
    registration_deadline: deadline.toISOString(),
    capacity,
    status: payload.status ? assertEnum(payload.status, ALLOWED_EVENT_STATUSES, 'status') : 'draft',
  };
}

export function validateJobPostInput(payload) {
  const deadline = new Date(payload.application_deadline);
  if (Number.isNaN(deadline.getTime()) || deadline <= new Date()) {
    throw new ValidationError('application_deadline must be a valid future timestamp.', 'application_deadline');
  }

  let applicationUrl = null;
  if (payload.application_url) {
    applicationUrl = assertRequiredString(payload.application_url, 'application_url', 8, 500);
    if (!HTTP_URL_REGEX.test(applicationUrl)) {
      throw new ValidationError('application_url must be a valid http(s) URL.', 'application_url');
    }
  }

  const skillsRequired = Array.isArray(payload.skills_required)
    ? payload.skills_required.map((s) => String(s).trim()).filter(Boolean)
    : [];
  if (skillsRequired.length > 30) {
    throw new ValidationError('A maximum of 30 skills_required entries is allowed.', 'skills_required');
  }

  return {
    company_name: assertRequiredString(payload.company_name, 'company_name', 2, 120),
    job_title: assertRequiredString(payload.job_title, 'job_title', 2, 150),
    job_description: assertRequiredString(payload.job_description, 'job_description', 20, 8000),
    location: assertRequiredString(payload.location, 'location', 2, 120),
    employment_type: assertEnum(payload.employment_type, ALLOWED_EMPLOYMENT_TYPES, 'employment_type'),
    experience_required: assertOptionalString(payload.experience_required, 'experience_required', 1, 100),
    salary_range: assertOptionalString(payload.salary_range, 'salary_range', 1, 100),
    skills_required: skillsRequired,
    application_url: applicationUrl,
    application_deadline: deadline.toISOString(),
  };
}

export function validateDepartmentInput(payload) {
  const code = assertRequiredString(payload.department_code, 'department_code', 2, 15).toUpperCase();
  if (!DEPT_CODE_REGEX.test(code)) {
    throw new ValidationError('department_code must contain 2-15 uppercase alphanumeric/underscore/hyphen characters.', 'department_code');
  }
  return {
    department_name: assertRequiredString(payload.department_name, 'department_name', 2, 120),
    department_code: code,
    description: assertOptionalString(payload.description, 'description', 0, 500),
  };
}

export function validateAnnouncementInput(payload) {
  const publishedAt = payload.published_at ? new Date(payload.published_at) : null;
  const expiresAt = payload.expires_at ? new Date(payload.expires_at) : null;

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    throw new ValidationError('Invalid published_at timestamp.', 'published_at');
  }
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    throw new ValidationError('Invalid expires_at timestamp.', 'expires_at');
  }
  if (publishedAt && expiresAt && expiresAt <= publishedAt) {
    throw new ValidationError('expires_at must be after published_at.', 'expires_at');
  }

  return {
    title: assertRequiredString(payload.title, 'title', 3, 180),
    content: assertRequiredString(payload.content, 'content', 10, 10000),
    announcement_type: assertEnum(payload.announcement_type ?? 'general', ALLOWED_ANNOUNCEMENT_TYPES, 'announcement_type'),
    status: assertEnum(payload.status ?? 'draft', ALLOWED_ANNOUNCEMENT_STATUSES, 'status'),
    published_at: publishedAt ? publishedAt.toISOString() : null,
    expires_at: expiresAt ? expiresAt.toISOString() : null,
  };
}

export function validateFileUpload({ mimeType, sizeBytes, fileName }, kind) {
  if (!fileName || typeof fileName !== 'string' || fileName.includes('..') || fileName.includes('/')) {
    throw new ValidationError('Invalid file name.', 'fileName');
  }

  if (kind === 'avatar') {
    if (!AVATAR_ALLOWED_MIME.includes(mimeType)) {
      throw new ValidationError('Avatar must be JPEG, PNG, or WebP.', 'mimeType');
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > AVATAR_MAX_BYTES) {
      throw new ValidationError('Avatar size must be between 1 byte and 2 MiB.', 'sizeBytes');
    }
  } else if (kind === 'resume') {
    if (!RESUME_ALLOWED_MIME.includes(mimeType)) {
      throw new ValidationError('Resume must be PDF, DOC, or DOCX.', 'mimeType');
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > RESUME_MAX_BYTES) {
      throw new ValidationError('Resume size must be between 1 byte and 5 MiB.', 'sizeBytes');
    }
  } else {
    throw new ValidationError(`Unsupported upload kind: ${kind}`, 'kind');
  }
}

/**
 * Normalizes Supabase / PostgreSQL errors into safe public API errors
 * without exposing internal schema details, stack traces, or credentials.
 */
export function mapDatabaseError(err) {
  if (!err) return null;
  if (err instanceof ValidationError) {
    return { code: err.code, message: err.message, field: err.field, status: err.status };
  }

  const pgCode = err.code ?? '';
  const msg = typeof err.message === 'string' ? err.message : 'Database operation failed.';

  switch (pgCode) {
    case '23505':
      return { code: 'CONFLICT', message: 'A duplicate record already exists for this action.', status: 409 };
    case '23503':
      return { code: 'INVALID_REFERENCE', message: 'Referenced resource does not exist.', status: 400 };
    case '23514':
      return { code: 'CONSTRAINT_VIOLATION', message: 'Input violates database validation rules.', status: 400 };
    case '42501':
      return { code: 'FORBIDDEN', message: 'You are not authorized to perform this action.', status: 403 };
    case 'P0002':
      return { code: 'NOT_FOUND', message: 'Requested resource was not found.', status: 404 };
    case '22023':
      return { code: 'BUSINESS_RULE_VIOLATION', message: msg, status: 422 };
    default:
      return {
        code: 'DATABASE_ERROR',
        message: msg.includes('JWT') ? 'Authentication session is invalid or expired.' : msg,
        status: 400,
      };
  }
}
