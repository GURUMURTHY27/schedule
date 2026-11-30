export interface AvailabilityRuleDto {
  id: string;
  dayOfWeek: number;
  isEnabled: boolean;
  startTime: string;
  endTime: string;
}

export interface AvailabilityBreakDto {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  label: string | null;
}

export interface UnavailableDateDto {
  id: string;
  date: string;
  reason: string | null;
}

export interface HostAvailabilityConfigDto {
  timeZone: string;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  rules: AvailabilityRuleDto[];
  breaks: AvailabilityBreakDto[];
  unavailableDates: UnavailableDateDto[];
}

export interface CalculatedSlot {
  startTimeUtc: string;
  endTimeUtc: string;
  hostTimeLabel: string; // HH:mm in host's time zone
}

export interface AvailabilitySlotsResponse {
  date: string;
  hostTimeZone: string;
  appointmentTypeId: string;
  durationMinutes: number;
  slots: CalculatedSlot[];
  cached: boolean;
}
