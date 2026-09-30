// Formatos das respostas da API que as telas usam (docs/04).

export interface Membership {
  condominiumId: string;
  condominiumName: string;
  timezone: string;
  status: string;
  roleIds: string[];
  roles: { id: string; name: string }[];
  permissions: string[];
}

export interface Me {
  id: string;
  email: string;
  status: string;
  person: { id: string; fullName: string; phone?: string; cpfLast4?: string };
  memberships: Membership[];
  platformPermissions: string[];
}

export interface Page<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

export type ReservationStatus =
  'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED';

export interface Reservation {
  id: string;
  spaceId: string;
  unitId: string;
  requestedByUserId: string;
  status: ReservationStatus;
  startAt: string;
  endAt: string;
  expiresAt?: string;
  guestCount: number;
  guests: { name: string; phone?: string }[];
  visitorVehicles: { plate: string; model?: string }[];
  createdAt: string;
}

export interface Communication {
  id: string;
  title: string;
  body: string;
  status: 'DRAFT' | 'PUBLISHED';
  publishedAt?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: string;
  payload: { resourceId: string; condominiumId: string };
  read: boolean;
  createdAt: string;
}
