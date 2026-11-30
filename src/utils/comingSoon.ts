import { Alert } from 'react-native';

/** Placeholder for features that arrive in later modules. */
export function comingSoon(feature: string) {
  Alert.alert(feature, 'This feature arrives in an upcoming update of IAC Campus.');
}

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) {
    return 'Good night';
  }
  if (h < 12) {
    return 'Good morning';
  }
  if (h < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

export function firstName(full: string | undefined | null): string {
  // Skip titles, so "Dr. Imran Raza" is greeted as Imran, not "Dr.".
  const words = (full ?? '').trim().split(/\s+/).filter(Boolean);
  const real = words.find(w => !/^(dr|prof|mr|mrs|ms|miss|engr|ar|sir|madam)\.?$/i.test(w));
  return real ?? words[0] ?? 'there';
}
