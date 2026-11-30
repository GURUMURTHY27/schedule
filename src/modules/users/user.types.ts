export interface PublicHostProfile {
  userId: string;
  username: string;
  fullName: string;
  profileImage: string | null;
  bio: string | null;
  timeZone: string;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
}

export interface HostProfileDetails extends PublicHostProfile {
  email: string;
  createdAt: string;
  updatedAt: string;
}
