export interface SupportContact {
  email: string | null;
  phone: string | null;
  /** The school's name when the contact comes from the school, otherwise null. */
  schoolName: string | null;
}

interface SchoolContact {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const cleanEmail = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return EMAIL_PATTERN.test(trimmed) ? trimmed : null;
};

const cleanPhone = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed.replace(/\D/g, '').length >= 6 ? trimmed : null;
};

/**
 * Who Help should reach: the configured support mailbox first, else the school's own email and phone.
 * Values that do not look like an email or a phone number are ignored.
 */
export const resolveSupportContact = (supportEmail: string | null | undefined, school: SchoolContact | null | undefined): SupportContact => {
  const configured = cleanEmail(supportEmail);
  const schoolEmail = cleanEmail(school?.email);
  const phone = cleanPhone(school?.phone);
  const fromSchool = configured === null && (schoolEmail !== null || phone !== null);
  return {
    email: configured ?? schoolEmail,
    phone: configured === null ? phone : null,
    schoolName: fromSchool ? (school?.name?.trim() || null) : null,
  };
};

/** `mailto:` link with an encoded subject and optional body. */
export const buildMailto = (to: string, subject: string, body?: string): string => {
  const parts = [`subject=${encodeURIComponent(subject)}`];
  if (body) parts.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${to}?${parts.join('&')}`;
};

/** `tel:` link; keeps digits and a leading plus. */
export const buildTel = (phone: string): string => `tel:${phone.replace(/(?!^\+)[^\d]/g, '')}`;
