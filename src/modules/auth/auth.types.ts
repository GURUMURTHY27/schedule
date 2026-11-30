export interface SessionPayload {
  userId: string;
  email: string;
  username: string;
}

export interface AuthenticatedHost {
  userId: string;
  email: string;
  username: string;
  fullName: string;
  timeZone: string;
}
