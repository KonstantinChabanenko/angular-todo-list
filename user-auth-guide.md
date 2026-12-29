# User Login & Registration with Firebase Auth + Cloud Firestore

This guide adds email/password **registration**, **login**, **logout**, and **protected routes** to this Angular v22 todo app. Registered users get a profile document in **Cloud Firestore**.

All code below has been checked against the versions installed in this repo (`@angular/core` 22.3, `@angular/fire` 22.0, `firebase` 13.5). It passes `ng build`, and the updated `App` spec passes `ng test`.

---

## 0. How the pieces fit together (read this first)

> ⚠️ **Never store passwords in Firestore.** Firestore is a document database; it doesn't hash passwords or manage sessions. Store **credentials** in **Firebase Authentication** and **user profile data** in **Firestore**.

| Concern | Where it lives |
| --- | --- |
| Email + password hash, sessions, ID tokens | **Firebase Authentication** (managed by Google) |
| User profile (`uid`, `email`, `displayName`, `createdAt`, …) | **Cloud Firestore** → `users/{uid}` |
| Who can read/write a profile | **Firestore Security Rules** (`request.auth.uid == userId`) |

**Registration flow:** `createUserWithEmailAndPassword()` → `updateProfile()` (sets the display name) → `setDoc(users/{uid})`.
**Login flow:** `signInWithEmailAndPassword()`. The session is kept in IndexedDB and restored automatically on reload.

### Files you will create or change

```
src/
├─ environments/
│  └─ environment.ts            (new)     Firebase web config
└─ app/
   ├─ app.config.ts             (changed) Firebase providers
   ├─ app.routes.ts             (changed) lazy routes + guards
   ├─ app.ts / app.html / app.css (changed) header with user + logout, <router-outlet>
   ├─ app.spec.ts               (changed) test uses a fake Authentication service
   └─ auth/
      ├─ user-profile.ts        (new) interfaces
      ├─ user-profiles.ts       (new) Firestore service (users collection)
      ├─ authentication.ts      (new) Firebase Auth service (signals)
      ├─ auth-error-message.ts  (new) friendly error messages
      ├─ auth.guards.ts         (new) authGuard / guestGuard
      ├─ login/                 (new) Login component (Signal Forms)
      └─ register/              (new) Register component (Signal Forms)
```

---

## Part A — Firebase Console setup

### A1. Create a Firebase project
1. Go to <https://console.firebase.google.com> → **Create a project** (or **Add project**).
2. Enter a name (e.g. `angular-todo-list`). Google Analytics is optional; you can turn it off.
3. Click **Create project** and wait for it to finish.

### A2. Register a Web app and copy its config
1. On the project overview page, click the **Web** icon (`</>`) → **Add app**.
2. Enter a nickname (e.g. `todo-web`). You don't need Firebase Hosting for this guide.
3. Click **Register app**. Firebase shows a `firebaseConfig` object like this:
   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "your-project-id.firebaseapp.com",
     projectId: "your-project-id",
     storageBucket: "your-project-id.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abc123..."
   };
   ```
   Keep this page open. You'll paste these values in step B2.
   *(To find it again later: ⚙️ **Project settings** → **General** → **Your apps**.)*

> ℹ️ The web `apiKey` is **not a secret**. It only identifies your project. Your data is protected by **Security Rules** (step A5) and the authorized-domains list, not by hiding this key.

### A3. Enable Email/Password sign-in
1. Left menu → **Build → Authentication** → **Get started**.
2. **Sign-in method** tab → **Email/Password** → toggle **Enable** → **Save**. Leave "Email link (passwordless)" off.
3. **Settings** tab → **Authorized domains**. `localhost` is listed by default. Add your production domain here when you deploy.
4. *(Recommended)* **Settings** → **User actions** → keep **Email enumeration protection** enabled. This is why login failures return the generic `auth/invalid-credential` error.

### A4. Create the Cloud Firestore database
1. Left menu → **Build → Firestore Database** → **Create database**.
2. **Edition / location**: choose the **Standard** edition and a location close to your users (e.g. `eur3` or `europe-west1`). ⚠️ **You can't change the location later.**
3. **Security rules**: choose **Start in production mode** (everything denied). You'll replace these rules in the next step.
4. Click **Create**.

You **don't** need to create the `users` collection manually. Firestore creates it when the first user registers.

### A5. Publish the Security Rules
Firestore Database → **Rules** tab → replace everything with the rules below → **Publish**.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // users/{userId}: one profile document per Firebase Auth user.
    // The document ID must equal the user's UID.
    match /users/{userId} {
      function isOwner() {
        return request.auth != null && request.auth.uid == userId;
      }

      allow read: if isOwner();

      allow create: if isOwner()
        && request.resource.data.keys().hasOnly(['uid', 'email', 'displayName', 'createdAt'])
        && request.resource.data.uid == userId
        && request.resource.data.email == request.auth.token.email
        && request.resource.data.displayName is string
        && request.resource.data.displayName.size() > 0
        && request.resource.data.displayName.size() <= 100
        && request.resource.data.createdAt == request.time;   // must use serverTimestamp()

      // Only the display name may change afterwards.
      allow update: if isOwner()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['displayName'])
        && request.resource.data.displayName is string
        && request.resource.data.displayName.size() > 0
        && request.resource.data.displayName.size() <= 100;

      allow delete: if false;
    }

    // Everything else stays denied (Firestore denies by default).
  }
}
```

What these rules guarantee:
- A user can only read or write **their own** `users/{uid}` document.
- Profiles can't contain extra fields, a different email address, or a client-generated timestamp.
- Nobody can list all users or delete profiles from the client.

You can check the rules in the **Rules Playground** (the button above the rules editor) before you publish.

### A6. *(Optional)* Manage rules from the repo with the Firebase CLI
If you want the rules version-controlled instead of edited in the console:
```bash
npm install -g firebase-tools
firebase login
firebase init firestore      # pick your project; creates firestore.rules + firebase.json
# paste the rules from A5 into firestore.rules, then:
firebase deploy --only firestore:rules
```
For local development without touching the real project, `firebase init emulators` (Auth + Firestore) is also available. See the [Emulators](#e2-optional-local-firebase-emulators) appendix.

---

## Part B — Code changes

### B1. Dependencies
`@angular/fire@^22` and `firebase@^13` are **already in `package.json`**. If you're starting from a clean clone, just run:
```bash
npm install
```
*(In a fresh project you'd run `ng add @angular/fire` or `npm install @angular/fire firebase`.)*

### B2. Add the Firebase config — `src/environments/environment.ts` (new)
Create the file (or run `ng generate environments` and then add the `firebase` block). Paste the values from step A2:

```ts
export const environment = {
  firebase: {
    apiKey: 'YOUR_API_KEY',
    authDomain: 'your-project-id.firebaseapp.com',
    projectId: 'your-project-id',
    storageBucket: 'your-project-id.firebasestorage.app',
    messagingSenderId: '000000000000',
    appId: '1:000000000000:web:0000000000000000000000',
  },
};
```

> Since the web config isn't secret, committing it is fine. If you'd still rather keep it out of git, add `src/environments/` to `.gitignore` and share an `environment.example.ts` instead.

### B3. Register the Firebase providers — `src/app/app.config.ts` (replace)

```ts
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideAuth, getAuth } from '@angular/fire/auth';
import { provideFirestore, getFirestore } from '@angular/fire/firestore';
import { routes } from './app.routes';
import { environment } from '../environments/environment';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideFirebaseApp(() => initializeApp(environment.firebase)),
    provideAuth(() => getAuth()),
    provideFirestore(() => getFirestore()),
  ],
};
```

- `provideFirebaseApp`, `provideAuth`, and `provideFirestore` make `Auth` and `Firestore` injectable with `inject()`.
- `withComponentInputBinding()` lets the Login page read `?returnUrl=...` as a signal `input()`.
- This also removes the unused `inject` import from the original file.

### B4. Types — `src/app/auth/user-profile.ts` (new)

```ts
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
```

### B5. Firestore service — `src/app/auth/user-profiles.ts` (new)
```bash
ng generate service auth/user-profiles
```
Replace the generated contents with:

```ts
import { Service, inject } from '@angular/core';
import { Firestore, doc, getDoc, serverTimestamp, setDoc } from '@angular/fire/firestore';
import { UserProfile } from './user-profile';

/** Reads and writes user profile documents in the `users` Firestore collection. */
@Service()
export class UserProfiles {
  private readonly firestore = inject(Firestore);

  async create(uid: string, email: string, displayName: string): Promise<void> {
    const profile: UserProfile = { uid, email, displayName, createdAt: serverTimestamp() };
    await setDoc(doc(this.firestore, 'users', uid), profile);
  }

  async get(uid: string): Promise<UserProfile | null> {
    const snapshot = await getDoc(doc(this.firestore, 'users', uid));
    return snapshot.exists() ? (snapshot.data() as UserProfile) : null;
  }
}
```

- `@Service()` is the Angular v22 singleton-service decorator, the modern replacement for `@Injectable({ providedIn: 'root' })`.
- The document ID is the **Auth UID**, which is what the Security Rules check.
- `serverTimestamp()` is required: the rules reject any `createdAt` value that isn't `request.time`.

### B6. Authentication service — `src/app/auth/authentication.ts` (new)
```bash
ng generate service auth/authentication
```
(It's named `Authentication`, not `Auth`, so it doesn't clash with AngularFire's `Auth` class.)

```ts
import { Service, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  Auth,
  User,
  authState,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from '@angular/fire/auth';
import { LoginCredentials, RegistrationData } from './user-profile';
import { UserProfiles } from './user-profiles';

/** Wraps Firebase Authentication and exposes the signed-in user as a signal. */
@Service()
export class Authentication {
  private readonly auth = inject(Auth);
  private readonly userProfiles = inject(UserProfiles);

  /** Emits on every sign-in / sign-out. Used by route guards. */
  readonly authState$ = authState(this.auth);

  /** `undefined` while Firebase restores the session, then `User` or `null`. */
  readonly currentUser = toSignal<User | null | undefined>(this.authState$, {
    initialValue: undefined,
  });
  readonly isLoggedIn = computed(() => !!this.currentUser());

  async register({ email, password, displayName }: RegistrationData): Promise<void> {
    const { user } = await createUserWithEmailAndPassword(this.auth, email, password);
    await updateProfile(user, { displayName });
    await this.userProfiles.create(user.uid, email, displayName);
  }

  async login({ email, password }: LoginCredentials): Promise<void> {
    await signInWithEmailAndPassword(this.auth, email, password);
  }

  logout(): Promise<void> {
    return signOut(this.auth);
  }
}
```

**Why `currentUser` has three states:** while the page loads, Firebase restores the saved session asynchronously. `undefined` means "don't know yet". The app shows a loading message during that time, so it never briefly renders the login page for a user who is already signed in.

### B7. Friendly error messages — `src/app/auth/auth-error-message.ts` (new)

```ts
import { FirebaseError } from '@angular/fire/app';

/** Turns a Firebase Auth / Firestore error into a user-friendly message. */
export function authErrorMessage(error: unknown): string {
  if (!(error instanceof FirebaseError)) {
    return 'Something went wrong. Please try again.';
  }
  switch (error.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'permission-denied':
      return 'Your account was created, but saving your profile was denied. Check Firestore security rules.';
    default:
      return error.message;
  }
}
```

### B8. Route guards — `src/app/auth/auth.guards.ts` (new)
```bash
ng generate guard auth/auth --functional   # then rename/replace contents as below
```

```ts
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, take } from 'rxjs';
import { Authentication } from './authentication';

/** Allows the route only for signed-in users; otherwise redirects to /login. */
export const authGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(Authentication).authState$.pipe(
    take(1),
    map((user) =>
      user ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }),
    ),
  );
};

/** Allows the route only for signed-out users (login/register pages); otherwise redirects home. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(Authentication).authState$.pipe(
    take(1),
    map((user) => (user ? router.createUrlTree(['/']) : true)),
  );
};
```

`authState$` with `take(1)` waits for Firebase to finish restoring the session before the guard decides, so a page refresh on `/` doesn't bounce a signed-in user to `/login`.

### B9. Routes — `src/app/app.routes.ts` (replace)
All pages are lazy-loaded with `loadComponent`:

```ts
import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    title: 'My todos',
    canActivate: [authGuard],
    loadComponent: () => import('./todo-list/todo-list').then((m) => m.TodoList),
  },
  {
    path: 'login',
    title: 'Log in',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    title: 'Create account',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/register/register').then((m) => m.Register),
  },
  { path: '**', redirectTo: '' },
];
```

### B10. Login component — `src/app/auth/login/` (new)
```bash
ng generate component auth/login
```

This component (and Register) uses **Signal Forms** (`@angular/forms/signals`), which are stable in v22.

> 📝 **API note:** in v22 the field directive is **`FormField`**, used in templates as **`[formField]`**. Older v20/v21 examples (including the Angular AI tutor's built-in sample) show `Field` / `[field]`. That spelling no longer works: `Field` is now only a type.

**`login.ts`**
```ts
import { Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormField, email, form, required, submit } from '@angular/forms/signals';
import { Authentication } from '../authentication';
import { authErrorMessage } from '../auth-error-message';
import { LoginCredentials } from '../user-profile';

@Component({
  selector: 'app-login',
  imports: [FormField, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly authentication = inject(Authentication);
  private readonly router = inject(Router);

  /** Bound from the `?returnUrl=` query param via withComponentInputBinding(). */
  readonly returnUrl = input<string>('/');

  protected readonly model = signal<LoginCredentials>({ email: '', password: '' });
  protected readonly loginForm = form(this.model, (s) => {
    required(s.email, { message: 'Email is required.' });
    email(s.email, { message: 'Enter a valid email address.' });
    required(s.password, { message: 'Password is required.' });
  });

  protected readonly errorMessage = signal('');
  protected readonly submitting = signal(false);

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMessage.set('');
    await submit(this.loginForm, async () => {
      this.submitting.set(true);
      try {
        await this.authentication.login(this.model());
        await this.router.navigateByUrl(this.returnUrl() || '/');
      } catch (error) {
        this.errorMessage.set(authErrorMessage(error));
      } finally {
        this.submitting.set(false);
      }
    });
  }
}
```

**`login.html`**
```html
<main class="auth-page">
  <h1>Log in</h1>

  <form novalidate (submit)="onSubmit($event)">
    <div class="field">
      <label for="login-email">Email</label>
      <input
        id="login-email"
        type="email"
        autocomplete="email"
        [formField]="loginForm.email"
        [attr.aria-invalid]="loginForm.email().touched() && loginForm.email().invalid()"
        aria-describedby="login-email-errors"
      />
      <div id="login-email-errors" class="errors">
        @if (loginForm.email().touched()) {
          @for (error of loginForm.email().errors(); track error.kind) {
            <p>{{ error.message }}</p>
          }
        }
      </div>
    </div>

    <div class="field">
      <label for="login-password">Password</label>
      <input
        id="login-password"
        type="password"
        autocomplete="current-password"
        [formField]="loginForm.password"
        [attr.aria-invalid]="loginForm.password().touched() && loginForm.password().invalid()"
        aria-describedby="login-password-errors"
      />
      <div id="login-password-errors" class="errors">
        @if (loginForm.password().touched()) {
          @for (error of loginForm.password().errors(); track error.kind) {
            <p>{{ error.message }}</p>
          }
        }
      </div>
    </div>

    <div role="alert" class="form-error">
      @if (errorMessage()) {
        <p>{{ errorMessage() }}</p>
      }
    </div>

    <button type="submit" [disabled]="submitting()">
      {{ submitting() ? 'Logging in…' : 'Log in' }}
    </button>
  </form>

  <p>No account yet? <a routerLink="/register">Create one</a></p>
</main>
```

**`login.css`**
```css
.auth-page {
  max-width: 24rem;
  margin: 3rem auto;
  padding: 0 1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 1rem;
}
input {
  padding: 0.5rem;
  border: 1px solid #6b6b6b; /* ≥ 3:1 contrast against white (WCAG 1.4.11) */
  border-radius: 4px;
  font: inherit;
}
input:focus-visible,
button:focus-visible,
a:focus-visible {
  outline: 3px solid #1a56db;
  outline-offset: 2px;
}
input[aria-invalid='true'] {
  border-color: #b3261e;
}
.errors p,
.form-error p {
  margin: 0;
  color: #b3261e; /* 6.5:1 on white */
  font-size: 0.875rem;
}
button {
  width: 100%;
  padding: 0.625rem;
  border: none;
  border-radius: 4px;
  background: #1a56db; /* white text = 6.4:1 */
  color: #fff;
  font: inherit;
  cursor: pointer;
}
button:disabled {
  opacity: 0.7;
  cursor: progress;
}
```

Accessibility notes (to meet AXE / WCAG AA):
- Every input has a `<label for>`, an `autocomplete` value, and `aria-describedby` pointing at its error container.
- `aria-invalid` is set only after the field has been touched.
- The server error sits in a `role="alert"` region that's always in the DOM, so screen readers announce new messages.
- Colors meet contrast requirements: text ≥ 4.5:1, input borders and focus ring ≥ 3:1. Focus is always visible.
- `novalidate` turns off the browser's built-in validation bubbles so the Signal Forms messages are the only ones shown.

### B11. Register component — `src/app/auth/register/` (new)
```bash
ng generate component auth/register
```

**`register.ts`**
```ts
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  FormField,
  email,
  form,
  minLength,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { Authentication } from '../authentication';
import { authErrorMessage } from '../auth-error-message';
import { RegistrationData } from '../user-profile';

interface RegisterModel extends RegistrationData {
  confirmPassword: string;
}

@Component({
  selector: 'app-register',
  imports: [FormField, RouterLink],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private readonly authentication = inject(Authentication);
  private readonly router = inject(Router);

  protected readonly model = signal<RegisterModel>({
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  protected readonly registerForm = form(this.model, (s) => {
    required(s.displayName, { message: 'Name is required.' });
    required(s.email, { message: 'Email is required.' });
    email(s.email, { message: 'Enter a valid email address.' });
    required(s.password, { message: 'Password is required.' });
    minLength(s.password, 6, { message: 'Password must be at least 6 characters.' });
    validate(s.confirmPassword, ({ value, valueOf }) =>
      value() === valueOf(s.password)
        ? null
        : { kind: 'passwordMismatch', message: 'Passwords do not match.' },
    );
  });

  protected readonly errorMessage = signal('');
  protected readonly submitting = signal(false);

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMessage.set('');
    await submit(this.registerForm, async () => {
      this.submitting.set(true);
      try {
        const { displayName, email, password } = this.model();
        await this.authentication.register({ displayName: displayName.trim(), email, password });
        await this.router.navigateByUrl('/');
      } catch (error) {
        this.errorMessage.set(authErrorMessage(error));
      } finally {
        this.submitting.set(false);
      }
    });
  }
}
```

**`register.html`**
```html
<main class="auth-page">
  <h1>Create account</h1>

  <form novalidate (submit)="onSubmit($event)">
    <div class="field">
      <label for="register-name">Name</label>
      <input
        id="register-name"
        type="text"
        autocomplete="name"
        [formField]="registerForm.displayName"
        [attr.aria-invalid]="registerForm.displayName().touched() && registerForm.displayName().invalid()"
        aria-describedby="register-name-errors"
      />
      <div id="register-name-errors" class="errors">
        @if (registerForm.displayName().touched()) {
          @for (error of registerForm.displayName().errors(); track error.kind) {
            <p>{{ error.message }}</p>
          }
        }
      </div>
    </div>

    <div class="field">
      <label for="register-email">Email</label>
      <input
        id="register-email"
        type="email"
        autocomplete="email"
        [formField]="registerForm.email"
        [attr.aria-invalid]="registerForm.email().touched() && registerForm.email().invalid()"
        aria-describedby="register-email-errors"
      />
      <div id="register-email-errors" class="errors">
        @if (registerForm.email().touched()) {
          @for (error of registerForm.email().errors(); track error.kind) {
            <p>{{ error.message }}</p>
          }
        }
      </div>
    </div>

    <div class="field">
      <label for="register-password">Password</label>
      <input
        id="register-password"
        type="password"
        autocomplete="new-password"
        [formField]="registerForm.password"
        [attr.aria-invalid]="registerForm.password().touched() && registerForm.password().invalid()"
        aria-describedby="register-password-errors"
      />
      <div id="register-password-errors" class="errors">
        @if (registerForm.password().touched()) {
          @for (error of registerForm.password().errors(); track error.kind) {
            <p>{{ error.message }}</p>
          }
        }
      </div>
    </div>

    <div class="field">
      <label for="register-confirm">Confirm password</label>
      <input
        id="register-confirm"
        type="password"
        autocomplete="new-password"
        [formField]="registerForm.confirmPassword"
        [attr.aria-invalid]="registerForm.confirmPassword().touched() && registerForm.confirmPassword().invalid()"
        aria-describedby="register-confirm-errors"
      />
      <div id="register-confirm-errors" class="errors">
        @if (registerForm.confirmPassword().touched()) {
          @for (error of registerForm.confirmPassword().errors(); track error.kind) {
            <p>{{ error.message }}</p>
          }
        }
      </div>
    </div>

    <div role="alert" class="form-error">
      @if (errorMessage()) {
        <p>{{ errorMessage() }}</p>
      }
    </div>

    <button type="submit" [disabled]="submitting()">
      {{ submitting() ? 'Creating account…' : 'Create account' }}
    </button>
  </form>

  <p>Already have an account? <a routerLink="/login">Log in</a></p>
</main>
```

**`register.css`**: use the same contents as `login.css` above.

> 💡 To avoid duplicating CSS, you can move the shared rules into `src/styles.css` (scoped under `.auth-page`) and delete both component stylesheets.

`minLength(…, 6)` matches Firebase's default minimum password length. If you turn on a stricter **password policy** in *Authentication → Settings → Password policy*, raise this number to match.

### B12. App shell — `src/app/app.ts`, `app.html`, `app.css` (replace)
The root component no longer renders `<app-todo-list />` directly. The router does that now, behind `authGuard`.

**`app.ts`**
```ts
import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { Authentication } from './auth/authentication';

@Component({
  imports: [RouterOutlet, RouterLink],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly authentication = inject(Authentication);
  private readonly router = inject(Router);

  protected async logout(): Promise<void> {
    await this.authentication.logout();
    await this.router.navigateByUrl('/login');
  }
}
```

**`app.html`**
```html
<header class="app-header">
  <a routerLink="/" class="brand">Todo list</a>

  @if (authentication.currentUser(); as user) {
    <nav aria-label="Account">
      <span>Signed in as {{ user.displayName || user.email }}</span>
      <button type="button" (click)="logout()">Log out</button>
    </nav>
  }
</header>

@if (authentication.currentUser() === undefined) {
  <p role="status" class="loading">Loading…</p>
} @else {
  <router-outlet />
}
```

**`app.css`**
```css
.app-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #d0d0d0;
}
.app-header nav {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.brand {
  font-weight: 600;
  color: inherit;
  text-decoration: none;
}
.loading {
  text-align: center;
  margin-top: 3rem;
}
```

### B13. Update the root component test — `src/app/app.spec.ts` (replace)
`App` now injects `Authentication`, which depends on Firebase. The test supplies a fake so it doesn't need a real Firebase project:

```ts
import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { Authentication } from './auth/authentication';

describe('App', () => {
  const currentUser = signal<{ displayName: string; email: string } | null | undefined>(null);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        {
          provide: Authentication,
          useValue: {
            currentUser,
            isLoggedIn: computed(() => !!currentUser()),
            logout: () => Promise.resolve(),
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should show the signed-in user', async () => {
    currentUser.set({ displayName: 'Ada', email: 'ada@example.com' });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Signed in as Ada');
  });
});
```

> ℹ️ `src/app/todo-item/todo-item.spec.ts` already fails before these changes (`NG0950: Input "content" is required`). Fix it by calling `fixture.componentRef.setInput('content', '…')` before `detectChanges()`. That's unrelated to auth.

### B14. *(Optional)* Bundle budget
Firebase Auth + Firestore add about 370 kB to the initial bundle. `ng build` (production) still succeeds but warns that the **500 kB** `initial` budget is exceeded (the total is about 873 kB raw / 226 kB gzipped). Either accept the warning or raise the limit in `angular.json` → `projects.angular-todo-list.architect.build.configurations.production.budgets`:
```json
{ "type": "initial", "maximumWarning": "1MB", "maximumError": "1.5MB" }
```

---

## Part C — Run & verify

```bash
npm start            # ng serve → http://localhost:4200
```

Checklist:
1. Opening `http://localhost:4200/` redirects to `/login?returnUrl=%2F`.
2. **Create one** → fill in the form → **Create account**. You land on the todo list, and the header shows "Signed in as *Name*".
3. In the Firebase Console:
   - **Authentication → Users** lists the new email address.
   - **Firestore Database → Data** has `users/{uid}` with `uid`, `email`, `displayName`, and `createdAt` (a timestamp).
4. Reloading the page keeps you signed in (you see "Loading…" briefly, then the list).
5. **Log out** sends you to `/login`. Going to `/` sends you back to `/login`.
6. Logging in with a wrong password shows "Incorrect email or password."
7. Registering the same email again shows "An account with this email already exists."
8. While signed in, visiting `/login` or `/register` redirects to `/`.
9. `ng build` and `ng test` both succeed (apart from the existing `todo-item` spec failure).

---

## Part D — Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `auth/configuration-not-found` or `auth/operation-not-allowed` | Email/Password provider isn't enabled (A3). |
| `auth/invalid-api-key` | Wrong values in `environment.ts` (B2). |
| `auth/unauthorized-domain` | Add the domain under **Authentication → Settings → Authorized domains**. |
| User appears in Auth but **no** Firestore document; "saving your profile was denied" | Security Rules not published or don't match the data you write (A5). Check that the field names match and that `createdAt` uses `serverTimestamp()`. |
| `Failed to get document because the client is offline` / no Firestore requests | Database wasn't created (A4), or the `projectId` is wrong. |
| `NullInjectorError: No provider for Auth/Firestore` | The `provideFirebaseApp` / `provideAuth` / `provideFirestore` providers are missing from `app.config.ts` (B3). |
| `Can't bind to 'formField'` | `FormField` is missing from the component's `imports` array. |
| Signed-in user briefly sees the login page on reload | The guard or template reads auth state before it's restored. Use the `authState$` + `take(1)` guard and the `undefined` loading state exactly as shown. |

> Partial-failure edge case: if `setDoc` fails after the Auth user was created, the user is signed in but has no profile. For production, consider creating the profile server-side with a Cloud Function `auth.user().onCreate` trigger (Firebase Functions v1 API), or lazily create the profile on first login when `UserProfiles.get()` returns `null`.

---

## Part E — Next steps (optional)

### E1. Store todos per user
Save todos under `users/{uid}/todos/{todoId}` and extend the rules:
```
match /users/{userId}/todos/{todoId} {
  allow read, write: if request.auth != null && request.auth.uid == userId;
}
```
Read them reactively with `collectionData(collection(firestore, 'users', uid, 'todos'), { idField: 'id' })` and `toSignal()`.

### E2. *(Optional)* Local Firebase Emulators
```bash
firebase init emulators          # select Authentication + Firestore
firebase emulators:start
```
Then connect to the emulators in development only (for example, add a `useEmulators: true` flag to a dev environment file):
```ts
provideAuth(() => {
  const auth = getAuth();
  if (environment.useEmulators) connectAuthEmulator(auth, 'http://localhost:9099');
  return auth;
}),
provideFirestore(() => {
  const firestore = getFirestore();
  if (environment.useEmulators) connectFirestoreEmulator(firestore, 'localhost', 8080);
  return firestore;
}),
```

### E3. More features
- **Password reset:** `sendPasswordResetEmail(auth, email)` from `@angular/fire/auth`.
- **Email verification:** `sendEmailVerification(user)` after registering, then require `request.auth.token.email_verified == true` in the rules.
- **Social login:** enable Google under *Sign-in method* and call `signInWithPopup(auth, new GoogleAuthProvider())`. Create the profile document the first time a user signs in.
- **App Check:** protects your Firebase backend from abuse by non-app clients (`provideAppCheck` from `@angular/fire/app-check`).

### References
- AngularFire docs: <https://github.com/angular/angularfire/tree/main/docs>
- Firebase Auth (web): <https://firebase.google.com/docs/auth/web/password-auth>
- Firestore Security Rules: <https://firebase.google.com/docs/firestore/security/get-started>
- Angular Signal Forms: <https://angular.dev/guide/forms/signals/overview>
