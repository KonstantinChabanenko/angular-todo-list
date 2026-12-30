import { FieldValue, Timestamp } from '@angular/fire/firestore';

/** Shape of a document in the `users` Firestore collection (document ID = Firebase Auth UID). */
export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  createdAt: Timestamp | FieldValue;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegistrationData extends LoginCredentials {
  displayName: string;
}
