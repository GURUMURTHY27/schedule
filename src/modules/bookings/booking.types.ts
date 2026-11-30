import type { BookingStatus } from "@prisma/client";

export interface BookingHistoryItemDto {
  id: string;
  previousStatus: BookingStatus | null;
  newStatus: BookingStatus;
  changedBy: string;
  note: string | null;
  createdAt: string;
}

export interface BookingDto {
  id: string;
  hostId: string;
  appointmentTypeId: string;
  appointmentTypeTitle: string;
  appointmentTypeColor: string;
  appointmentTypeLocation: string;
  durationMinutes: number;
  guestName: string;
  guestEmail: string;
  guestNotes: string | null;
  guestTimeZone: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  history?: BookingHistoryItemDto[];
}

export interface PublicBookingConfirmationDto {
  id: string;
  hostName: string;
  hostUsername: string;
  hostTimeZone: string;
  appointmentTypeTitle: string;
  appointmentTypeLocation: string;
  durationMinutes: number;
  guestName: string;
  guestEmail: string;
  guestNotes: string | null;
  guestTimeZone: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
}

export interface DashboardSummaryDto {
  totalAppointments: number;
  upcomingAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  recentBookings: BookingDto[];
}
