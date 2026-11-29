export interface Profile {
  uid: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  role: 'user' | 'admin';
}

export interface UsernameCheck {
  available: boolean;
  reason?: 'INVALID_FORMAT' | 'RESERVED' | 'TAKEN';
}

export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;
