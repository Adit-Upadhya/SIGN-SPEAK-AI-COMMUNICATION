
export type Language = 'Japanese' | 'Nepali' | 'Myanmar' | 'Vietnamese' | 'Sinhala' | 'Hindi' | 'Indonesian';

export const SUPPORTED_LANGUAGES: Language[] = [
  'Japanese',
  'Nepali',
  'Myanmar',
  'Vietnamese',
  'Sinhala',
  'Hindi',
  'Indonesian'
];

export const LANGUAGE_CODES: Record<Language, string> = {
  'Japanese': 'ja-JP',
  'Nepali': 'ne-NP',
  'Myanmar': 'my-MM',
  'Vietnamese': 'vi-VN',
  'Sinhala': 'si-LK',
  'Hindi': 'hi-IN',
  'Indonesian': 'id-ID'
};

export interface GestureResult {
  english: string;
  translation: string;
  targetLanguage: Language;
}

export interface HistoryItem {
  id: string;
  imageData: string;
  english: string;
  translation: string;
  targetLanguage: Language;
  timestamp: number;
}

export enum AppView {
  HOME = 'home',
  HISTORY = 'history'
}
