export type AttendanceChoice = '' | 'yes' | 'no';
export type MainCourseId = '' | 'beef' | 'seabass' | 'eggplant';
export type TransportOption = 'none' | 'hotel-shuttle' | 'own-car';

export interface RsvpFormData {
  fullName: string;
  email: string;
  phone: string;
  attendance: AttendanceChoice;
  additionalGuests: number; // 0..4
  companionNames: string[];
  mainCourse: MainCourseId;
  dietaryRestrictions: string[];
  allergiesNote: string;
  transport: TransportOption;
  favoriteSong: string;
  requestHotelRate: boolean;
  message: string;
}

export interface RsvpValidationErrors {
  fullName?: string;
  email?: string;
  attendance?: string;
  mainCourse?: string;
  companionNames?: Record<number, string>;
}

export const MAIN_COURSE_OPTIONS: Array<{
  id: Exclude<MainCourseId, ''>;
  title: string;
  description: string;
}> = [
  {
    id: 'beef',
    title: 'Filete de res en reducción de vino tinto',
    description: 'Puré de coliflor rostizada, espárragos tiernos y chalotas confitadas.',
  },
  {
    id: 'seabass',
    title: 'Robalo al horno en costra de hierbas',
    description: 'Emulsión de limón amarillo, hinojo braseado y aceite de olivo virgen.',
  },
  {
    id: 'eggplant',
    title: 'Milhojas de berenjena y trufa negra',
    description: 'Crema de almendra tostada, tomates heirloom y hojas frescas de salvia.',
  },
];

export const DIETARY_OPTIONS = [
  'Sin gluten',
  'Sin lácteos',
  'Vegetariano',
  'Vegano',
  'Sin frutos secos',
];

export const TRANSPORT_LABELS: Record<TransportOption, string> = {
  'hotel-shuttle': 'Sí, autobús desde el hotel sede (16:15 h)',
  'own-car': 'Llegaré por mi cuenta (valet parking disponible)',
  none: 'Aún por confirmar',
};

export function createInitialRsvpData(defaultGuestName = ''): RsvpFormData {
  return {
    fullName: defaultGuestName,
    email: '',
    phone: '',
    attendance: '',
    additionalGuests: 0,
    companionNames: [],
    mainCourse: '',
    dietaryRestrictions: [],
    allergiesNote: '',
    transport: 'hotel-shuttle',
    favoriteSong: '',
    requestHotelRate: false,
    message: '',
  };
}

export function resizeCompanionNames(existing: string[], count: number): string[] {
  const safeCount = Math.max(0, Math.min(4, Math.floor(count)));
  const next: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    next.push(existing[i] ?? '');
  }
  return next;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateRsvpForm(data: RsvpFormData): RsvpValidationErrors {
  const errors: RsvpValidationErrors = {};

  if (!data.fullName.trim()) {
    errors.fullName = 'Por favor escribe tu nombre completo.';
  } else if (data.fullName.trim().length < 2) {
    errors.fullName = 'El nombre debe tener al menos 2 caracteres.';
  }

  if (!data.email.trim()) {
    errors.email = 'Por favor ingresa un correo electrónico de contacto.';
  } else if (!EMAIL_RE.test(data.email.trim())) {
    errors.email = 'Ingresa un correo electrónico válido (ejemplo@dominio.com).';
  }

  if (data.attendance !== 'yes' && data.attendance !== 'no') {
    errors.attendance = 'Indica si podrás acompañarnos en la celebración.';
  }

  if (data.attendance === 'yes') {
    if (data.additionalGuests > 0) {
      const compErrors: Record<number, string> = {};
      for (let i = 0; i < data.additionalGuests; i++) {
        const name = (data.companionNames[i] ?? '').trim();
        if (!name) {
          compErrors[i] = `Escribe el nombre del acompañante ${i + 1}.`;
        }
      }
      if (Object.keys(compErrors).length > 0) {
        errors.companionNames = compErrors;
      }
    }

    if (!data.mainCourse) {
      errors.mainCourse = 'Selecciona una opción de plato fuerte para el banquete.';
    }
  }

  return errors;
}

export function hasValidationErrors(errors: RsvpValidationErrors): boolean {
  return Boolean(
    errors.fullName ||
      errors.email ||
      errors.attendance ||
      errors.mainCourse ||
      (errors.companionNames && Object.keys(errors.companionNames).length > 0)
  );
}

export function getMainCourseTitle(id: MainCourseId): string {
  return MAIN_COURSE_OPTIONS.find((c) => c.id === id)?.title ?? 'Sin selección';
}
