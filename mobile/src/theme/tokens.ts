export type ThemeMode = 'light' | 'dark';
export type ThemePreference = 'system' | ThemeMode;

export const palettes = {
  light: {
    canvas: '#FAF6EA',
    surface: '#FFFFFF',
    soft: '#F2EEE3',
    strong: '#0F2F23',
    strongTop: '#153E2E',
    strongBottom: '#0B231A',
    ink: '#0F2F23',
    inkMuted: '#4E6156',
    inkSubtle: '#6B7C72',
    inverse: '#FFFFFF',
    border: '#E2DDD0',
    divider: '#ECE8DC',
    gold: '#B88F42',
    goldText: '#7E5F24',
    goldSoft: '#FBF3E0',
    goldBorder: '#E8D9B5',
    income: '#1F6B48',
    incomeSoft: '#E3F1EA',
    expense: '#9E3A26',
    expenseSoft: '#F9E4DF',
    info: '#2F586B',
    infoSoft: '#E3EEF2',
    debt: '#584A63',
    debtSoft: '#ECE6F1',
    navBg: '#FFFFFF',
    navPill: '#DCEADF',
    disabledBg: '#D8DDD7',
    disabledText: '#52645A',
  },
  dark: {
    canvas: '#091A14',
    surface: '#112920',
    soft: '#163328',
    strong: '#16382B',
    strongTop: '#1B4435',
    strongBottom: '#0F2A20',
    ink: '#F5F2E8',
    inkMuted: '#B8C9BA',
    inkSubtle: '#8DA394',
    inverse: '#091A14',
    border: '#204235',
    divider: '#1C3A2E',
    gold: '#E3B963',
    goldText: '#E3B963',
    goldSoft: '#2A2618',
    goldBorder: '#4A3F20',
    income: '#68C495',
    incomeSoft: '#163829',
    expense: '#EB8B78',
    expenseSoft: '#351E1B',
    info: '#7DB5CC',
    infoSoft: '#172E38',
    debt: '#B7A7C7',
    debtSoft: '#272230',
    navBg: '#0E241C',
    navPill: '#1E4637',
    disabledBg: '#1D332A',
    disabledText: '#7E9187',
  },
} as const;

export type ThemeColors = (typeof palettes)[ThemeMode];

export const fonts = {
  display: 'CormorantGaramond_600SemiBold',
  displayBold: 'CormorantGaramond_700Bold',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export function formatGHS(pesewas: number, opts?: { signed?: boolean }): string {
  const abs = Math.abs(pesewas) / 100;
  const formatted = abs.toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (pesewas < 0) return `-GH₵ ${formatted}`;
  if (opts?.signed && pesewas > 0) return `+GH₵ ${formatted}`;
  return `GH₵ ${formatted}`;
}

export function newRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
