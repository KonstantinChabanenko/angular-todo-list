# User Authentication: Learning Roadmap

A hands-on roadmap for adding **registration, login, logout and protected pages** to this todo app with **Firebase Authentication** and **Cloud Firestore**.

This guide tells you **what** to build and **what to learn** for each step. It deliberately contains no code: you write all of it yourself. Each step points you to the concepts, the exact APIs to look up, and the official docs.

**Stack in this repo:** Angular 22 · `@angular/fire` 22 · `firebase` 13 · Vitest.
**Style rules to follow:** standalone components, `inject()`, signals for state, Signal Forms for new forms, `async/await` instead of RxJS wherever possible, and no `standalone: true` or `OnPush` settings (both are the defaults in v22). See [CLAUDE.md](CLAUDE.md).

> 🔒 **Spoiler warning:** [user-auth-guide.md](user-auth-guide.md) is a finished solution. Treat it as an answer key: only open it after you've tried a step yourself, or delete it so you're not tempted.

---

## Before you start: the mental model

- **Firebase Authentication** stores credentials (emails and password hashes) and manages sessions. You never see or store a password yourself.
- **Cloud Firestore** is a NoSQL document database. You'll store a **profile** per user in a `users` collection, where each document's ID is the user's Auth UID. Never store passwords here.
- **Security Rules** run on Google's servers and decide who can read or write which document. They are your real security layer; the Angular code only provides a good user experience.

**React equivalents to keep in mind throughout:**

| Angular | Closest React idea |
| --- | --- |
| `signal()` | `useState`, but usable anywhere (services too), not just inside components |
| `computed()` | `useMemo` with automatic dependency tracking (no dependency array) |
| `effect()` | `useEffect` with automatic dependency tracking |
| Service + `inject()` | A Context provider + `useContext`, but app-wide by default |
| `app.config.ts` providers | The tree of `<Provider>` wrappers at your app root |
| Router + `<router-outlet>` | React Router's route config + `<Outlet />` |
| Route guard | A `<ProtectedRoute>` wrapper or a loader that redirects |
| `@if` / `@for` in templates | `{cond && …}` and `.map()` in JSX |
| Signal Forms | React Hook Form, with the form state as signals |

---

## Phase 1: Firebase setup (Console only, no code)

### Step 1. Create a Firebase project and register a web app
- **Goal:** Create a Firebase project and register this Angular app as a **Web app** so you get its configuration object (`apiKey`, `authDomain`, `projectId`, …).
- **Concepts to learn:** What a Firebase project is versus a "web app" inside it. Why the web `apiKey` is **not a secret**: it only identifies your project, and access is controlled by Security Rules and authorized domains.
- **Required libraries & APIs:** None yet. Firebase Console only.
- **Docs:**
  - [Add Firebase to your JavaScript project](https://firebase.google.com/docs/web/setup)
  - [Learn about using and managing API keys for Firebase](https://firebase.google.com/docs/projects/api-keys)
- **Check yourself:** In *Project settings → General → Your apps*, you can see a web app and its config values.

### Step 2. Enable Email/Password sign-in
- **Goal:** Turn on the Email/Password provider and confirm that `localhost` is an authorized domain.
- **Concepts to learn:** Sign-in providers. Authorized domains. *Email enumeration protection*: why login errors deliberately don't say whether the email or the password was wrong.
- **Required libraries & APIs:** None yet. *Authentication → Sign-in method* and *Authentication → Settings* in the Console.
- **Docs:**
  - [Get started with Firebase Authentication on websites](https://firebase.google.com/docs/auth/web/start)
  - [Authenticate with Firebase using password-based accounts](https://firebase.google.com/docs/auth/web/password-auth)
- **Check yourself:** *Sign-in method* shows **Email/Password: Enabled**, and *Authorized domains* includes `localhost`.

### Step 3. Create the Firestore database
- **Goal:** Create a Cloud Firestore database in **production mode** (everything denied by default) in a region close to you.
- **Concepts to learn:** The Firestore data model: collections, documents and fields. Why the location can't be changed later. The difference between production mode and test mode, and why test mode is dangerous.
- **Required libraries & APIs:** None yet. *Firestore Database → Create database* in the Console.
- **Docs:**
  - [Get started with Cloud Firestore](https://firebase.google.com/docs/firestore/quickstart)
  - [Cloud Firestore data model](https://firebase.google.com/docs/firestore/data-model)
- **Check yourself:** The Firestore *Data* tab opens with an empty database, and the *Rules* tab denies all reads and writes.

### Step 4. Write the Security Rules for user profiles
- **Goal:** Write rules so that a signed-in user can **create and read only their own** `users/{uid}` document. Nobody may list all users or delete profiles. Stretch goal: allow only the expected fields, and require the creation timestamp to come from the server.
- **Concepts to learn:** Rules syntax (`match` paths, `allow` conditions). `request.auth`, `request.resource.data`, `resource.data` and `request.time`. Rules are not filters: a query that *could* return documents you're not allowed to read fails as a whole.
- **Required libraries & APIs:** The Rules editor and the **Rules Playground** in the Console.
- **Docs:**
  - [Get started with Cloud Firestore Security Rules](https://firebase.google.com/docs/firestore/security/get-started)
  - [Writing conditions for Security Rules](https://firebase.google.com/docs/firestore/security/rules-conditions)
  - [Quickly validate Firebase Security Rules (Playground)](https://firebase.google.com/docs/rules/simulator)
- **Check yourself:** In the Rules Playground, an **authenticated** `get` on `users/<that same uid>` is **allowed**, while an unauthenticated read or a read of another UID is **denied**.

---

## Phase 2: Connect Angular to Firebase

### Step 5. Store the Firebase config in an environment file
- **Goal:** Put the web config from Step 1 into an Angular **environment file** that the rest of the app imports.
- **Concepts to learn:** Angular CLI environments and build configurations, and how file replacement swaps environment files per build. (React equivalent: `.env` files with `VITE_`/`REACT_APP_` variables, except Angular uses a TypeScript file.)
- **Required libraries & APIs:** The `ng generate environments` CLI command.
- **Docs:**
  - [Configuring application environments](https://angular.dev/tools/cli/environments)
- **Check yourself:** The app still builds (`ng build`), and you can import the config object from the environment file without TypeScript errors.

### Step 6. Register the Firebase providers
- **Goal:** In `app.config.ts`, register the Firebase **app**, **Auth** and **Firestore** so that any service can later ask for them with `inject()`.
- **Concepts to learn:**
  - `ApplicationConfig` and the root providers array.
  - What a **provider** is (a recipe that DI uses to create a value) and what the **root injector** is.
  - Why providers are lazy: nothing is created until something asks for it.
  - React equivalent: wrapping `<App>` in `<FirebaseProvider><AuthProvider>…`, except you don't nest anything in the template.
- **Required libraries & APIs:**
  - From `@angular/fire/app`: `provideFirebaseApp`, `initializeApp`.
  - From `@angular/fire/auth`: `provideAuth`, `getAuth`.
  - From `@angular/fire/firestore`: `provideFirestore`, `getFirestore`.
- **Docs:**
  - [Dependency injection overview](https://angular.dev/guide/di)
  - [Hierarchical injectors](https://angular.dev/guide/di/hierarchical-dependency-injection)
  - [AngularFire docs: setup, Auth, Firestore](https://github.com/angular/angularfire/tree/main/docs)
- **Check yourself:** `ng serve` runs with no console errors. Temporarily injecting `Auth` into any component and logging it prints a Firebase Auth object, not a `NullInjectorError`.

### Step 7. Define your data types
- **Goal:** Create TypeScript interfaces for a **user profile** (what goes into Firestore), **login credentials**, and **registration data**.
- **Concepts to learn:**
  - TypeScript interfaces and `extends`.
  - Firestore's `Timestamp` type, and the "server timestamp" sentinel for `createdAt`.
  - Why the profile must not contain a password.
- **Required libraries & APIs:** `Timestamp` and `FieldValue` types from `@angular/fire/firestore`.
- **Docs:**
  - [Firestore supported data types](https://firebase.google.com/docs/firestore/manage-data/data-types)
  - [TypeScript Handbook: Object types](https://www.typescriptlang.org/docs/handbook/2/objects.html)
- **Check yourself:** The interfaces compile, and nothing in the profile type could hold a password.

---

## Phase 3: Routing shell

### Step 8. Turn the root component into a router shell with lazy routes
- **Goal:** Stop rendering the todo list directly in `App`. Instead, render a `<router-outlet>` and define three **lazy-loaded** routes: the todo list at `/`, plus `/login` and `/register` (empty placeholder components for now). Add a wildcard route that redirects unknown URLs.
- **Concepts to learn:**
  - Route definitions, `<router-outlet>`, `RouterLink`, and route `title`s.
  - Lazy loading a component per route.
  - Generating components with `ng generate component`.
  - React equivalent: `createBrowserRouter` with `lazy()` routes and `<Outlet />`.
- **Required libraries & APIs:** `Routes`, `RouterOutlet`, `RouterLink` and `loadComponent` (a route property) from `@angular/router`.
- **Docs:**
  - [Routing overview](https://angular.dev/guide/routing)
  - [Define routes](https://angular.dev/guide/routing/define-routes)
  - [Route loading strategies (lazy loading)](https://angular.dev/guide/routing/loading-strategies)
- **Check yourself:** Visiting `/login` and `/register` shows the placeholders, and `/` shows the todo list. In DevTools → Network, the login chunk only downloads when you open `/login`.

---

## Phase 4: Services

### Step 9. Build a user-profile service for Firestore
- **Goal:** Create a singleton service with two `async` methods: one that **creates** a user's profile document at `users/{uid}`, and one that **reads** it back (returning `null` if it doesn't exist).
- **Concepts to learn:**
  - Services and singletons.
  - `@Service()` (the modern v22 decorator) versus `@Injectable({ providedIn: 'root' })`.
  - `inject()` and the *injection context* rule: `inject()` only works in field initializers and constructors.
  - Document references versus snapshots.
  - `async/await` with Promises.
- **Required libraries & APIs:** `Service` and `inject` from `@angular/core`. `Firestore`, `doc`, `setDoc`, `getDoc` and `serverTimestamp` from `@angular/fire/firestore`.
- **Docs:**
  - [Creating and using services (`@Service` vs `@Injectable`)](https://angular.dev/guide/di/creating-and-using-services#when-to-use-service-vs-injectable)
  - [Injecting dependencies with `inject()`](https://angular.dev/guide/di#injecting-dependencies-with-inject)
  - [Injection context](https://angular.dev/guide/di/dependency-injection-context)
  - [Firestore: Add data](https://firebase.google.com/docs/firestore/manage-data/add-data)
  - [Firestore: Get data](https://firebase.google.com/docs/firestore/query-data/get-data)
- **Check yourself:** You can't fully test this until Step 10, because the rules require a signed-in user. For now: it compiles, and reading the code you can say *when* Angular creates the service and *where* the `Firestore` instance comes from.

### Step 10. Build an authentication service (register, login, logout)
- **Goal:** Create a service with three `async` methods:
  - **register:** create the Auth account, set its display name, then save the profile using your service from Step 9.
  - **login:** sign in with email and password.
  - **logout:** sign out.
- **Concepts to learn:**
  - Composing services (one service injecting another).
  - Sequencing dependent async calls with `await`.
  - What happens if the second call fails after the first one succeeded (a partial failure).
  - Naming: avoid calling your class `Auth`, because AngularFire already exports a class with that name.
- **Required libraries & APIs:** `Auth`, `createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `updateProfile` and `signOut` from `@angular/fire/auth`.
- **Docs:**
  - [Password-based accounts (create, sign in, sign out)](https://firebase.google.com/docs/auth/web/password-auth)
  - [Manage users (update a user's profile)](https://firebase.google.com/docs/auth/web/manage-users)
- **Check yourself:** Call `register` temporarily, e.g. from a button or a constructor, with a test email. The user appears in **Authentication → Users**, and a matching `users/{uid}` document with **no password field** appears in Firestore.

### Step 11. Expose the signed-in user as a signal
- **Goal:** Give your auth service a **read-only signal** for the current user with three states: *still loading* (Firebase is restoring the session), *signed out*, and *signed in*. Add a **computed** "is logged in" signal derived from it.
- **Concepts to learn:**
  - Writable signals versus read-only signals (`asReadonly()`).
  - `computed()`.
  - Why `undefined` (unknown) is different from `null` (signed out).
  - Session persistence across page reloads.
  - React equivalent: a `useState` inside an `AuthContext` provider that a `useEffect` updates from `onAuthStateChanged`. The difference here is that the state lives in a service, not a component.
- **Required libraries & APIs:**
  - From `@angular/core`: `signal`, `computed`.
  - From `@angular/fire/auth`: `onAuthStateChanged`, and the `User` type.
  - Optional alternative: `authState` plus `toSignal` from `@angular/core/rxjs-interop`. This is a one-line RxJS bridge, if you prefer it to a callback.
- **Docs:**
  - [Signals overview](https://angular.dev/guide/signals)
  - [Signals essentials](https://angular.dev/essentials/signals)
  - [Manage users: get the currently signed-in user](https://firebase.google.com/docs/auth/web/manage-users)
  - [RxJS interop: `toSignal`](https://angular.dev/ecosystem/rxjs-interop) (only if you choose that path)
- **Check yourself:** Temporarily print the signal's value in a template. It shows *loading* very briefly, then your user. After a page reload it goes straight back to your user without asking you to log in again.

---

## Phase 5: Forms

### Step 12. Build the Register page with Signal Forms
- **Goal:** A registration form with **name, email, password and confirm password**:
  - Each field shows validation messages once it has been touched.
  - The submit button is disabled while the request is running.
  - A general error message shows if Firebase rejects the request.
  - After a successful registration, the user lands on the todo list.
- **Concepts to learn:**
  - Signal Forms: a **model signal** as the single source of truth, a **schema function** for validation, and **field state** (`value`, `touched`, `invalid`, `errors`).
  - Built-in validators versus a **custom cross-field validator** (passwords must match).
  - Handling submission.
  - Template control flow (`@if`, `@for`).
  - Navigating from code.
  - React equivalent: React Hook Form's `useForm` + `register` + `formState.errors`, except every piece of state is a signal.
- **Required libraries & APIs:**
  - From `@angular/forms/signals`: `form`, `FormField` (bound in templates as `[formField]`), `submit`, and the validators `required`, `email`, `minLength`, `validate`.
  - From `@angular/router`: `Router` (for `navigateByUrl`).
  - ⚠️ **Naming pitfall:** older tutorials (v20–v21) use `Field` / `[field]`. In v22, `Field` is only a type and the directive is **`FormField`**.
- **Docs:**
  - [Forms with signals (essentials)](https://angular.dev/essentials/signal-forms)
  - [Signal Forms: Validation](https://angular.dev/guide/forms/signals/validation)
  - [Signal Forms: Form submission](https://angular.dev/guide/forms/signals/form-submission)
  - [Signal Forms tutorial (interactive)](https://angular.dev/tutorials/signal-forms/3-add-validation)
  - [Control flow with `@if` and `@for`](https://angular.dev/essentials/templates#control-flow-with-if-and-for)
  - [Programmatic navigation](https://angular.dev/guide/routing/navigate-to-routes#routernavigatebyurl)
- **Check yourself:**
  - Submitting an empty form shows messages on every field, and no request appears in the Network tab.
  - Mismatched passwords show an error on the confirm field.
  - A valid submission creates the Auth user and the Firestore profile, then redirects to `/`.

### Step 13. Build the Login page
- **Goal:** A login form with **email and password**, the same validation and error display as Register, and a redirect after login. Stretch goal: redirect back to the page the user originally tried to open, read from a `returnUrl` query parameter.
- **Concepts to learn:**
  - Reusing the patterns from Step 12. This is a good chance to see what you'd extract into something shared.
  - Signal `input()`.
  - Binding route and query parameters to component inputs. (React equivalent: `useSearchParams()`.)
- **Required libraries & APIs:**
  - The same Signal Forms APIs as Step 12.
  - `input` from `@angular/core`.
  - `withComponentInputBinding` from `@angular/router`, added to `provideRouter` in `app.config.ts`.
- **Docs:**
  - [`withComponentInputBinding`](https://angular.dev/api/router/withComponentInputBinding#usage-notes)
  - [Read route state](https://angular.dev/guide/routing/read-route-state)
  - [Component inputs](https://angular.dev/guide/components/inputs)
- **Check yourself:** Logging in with the account from Step 12 takes you to `/`. A wrong password shows an error message and does **not** navigate.

### Step 14. Turn Firebase errors into friendly messages
- **Goal:** Write a small pure function that maps Firebase error codes to human-readable messages. Use it in both forms. Cover at least: wrong credentials, email already in use, weak password, too many attempts, and a network error.
- **Concepts to learn:**
  - Narrowing an `unknown` caught error with `instanceof` (no `any`!).
  - Why many error codes now collapse into a single **invalid credential** error (email enumeration protection, from Step 2).
  - Pure functions.
- **Required libraries & APIs:** `FirebaseError` from `@angular/fire/app`, and its `code` property.
- **Docs:**
  - [Firebase Auth error codes (JS reference)](https://firebase.google.com/docs/reference/js/auth#autherrorcodes)
  - [TypeScript Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- **Check yourself:** Registering an existing email and logging in with a bad password each show **your** friendly text, not a raw `Firebase: Error (auth/…)` string.

---

## Phase 6: Protecting pages

### Step 15. Add route guards
- **Goal:** Write two **functional guards**:
  - **auth guard:** only signed-in users can open `/`; everyone else is redirected to `/login` (stretch goal: include a `returnUrl`).
  - **guest guard:** signed-in users who open `/login` or `/register` are sent to `/`.
  - Both must **wait** for Firebase to finish restoring the session, so that reloading `/` doesn't briefly redirect a logged-in user.
- **Concepts to learn:**
  - Functional guards (`CanActivateFn`).
  - A guard can be an `async` function and return `true` or a `UrlTree`.
  - Using `inject()` inside guards.
  - The "wait until auth is ready" problem.
  - React equivalent: a `<ProtectedRoute>` that renders `<Navigate to="/login" />` once the auth state is known.
- **Required libraries & APIs:**
  - From `@angular/router`: `CanActivateFn`, `Router`, and `createUrlTree`.
  - On the `Auth` instance: `authStateReady()` (returns a Promise, so it works with `await`) and `currentUser`.
- **Docs:**
  - [Control route access with guards](https://angular.dev/guide/routing/route-guards#canactivate)
  - [`CanActivateFn` API](https://angular.dev/api/router/CanActivateFn)
  - [Auth `authStateReady()` (JS reference)](https://firebase.google.com/docs/reference/js/auth.auth#authauthstateready)
- **Check yourself:**
  - Logged out: opening `/` redirects to `/login`.
  - Logged in: opening `/login` redirects to `/`.
  - Reloading `/` while logged in **never** flashes the login page.

### Step 16. Show the user and a logout button in the header
- **Goal:** In the root component, show a header with *"Signed in as …"* and a **Log out** button only when someone is signed in. Show a short loading message while the auth state is still unknown. After logging out, navigate to `/login`.
- **Concepts to learn:**
  - Reading service signals directly in a template.
  - `@if … as` aliasing.
  - Event binding with `(click)`.
  - Why the header updates on its own once the signal changes. (React equivalent: a context consumer re-rendering when the context value changes.)
- **Required libraries & APIs:** Your auth service's signals and its logout method. `Router` and `RouterLink` from `@angular/router`.
- **Docs:**
  - [Templates essentials (binding, events)](https://angular.dev/essentials/templates)
  - [`@if` control flow](https://angular.dev/guide/templates/control-flow)
- **Check yourself:** Log in and the header appears with your name. Click *Log out*: the header disappears, you're on `/login`, and pressing the browser Back button doesn't show the todo list.

---

## Phase 7: Quality

### Step 17. Accessibility pass
- **Goal:** Make both forms pass **AXE** and **WCAG AA**:
  - Every input has a real `<label>` and the right `autocomplete` value.
  - Errors are linked to their inputs (`aria-describedby`, `aria-invalid`).
  - The general error message is announced by screen readers.
  - Focus styles are visible, and color contrast is sufficient.
- **Concepts to learn:**
  - ARIA attribute binding (`[attr.aria-…]`).
  - Live regions (`role="alert"` / `role="status"`).
  - Focus management.
  - Contrast ratios: 4.5:1 for text, 3:1 for UI borders and focus rings.
- **Required libraries & APIs:** Browser DevTools' Lighthouse / Accessibility panel, or the axe DevTools browser extension.
- **Docs:**
  - [Accessibility in Angular](https://angular.dev/best-practices/a11y)
  - [WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/)
  - [MDN: ARIA live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions)
- **Check yourself:**
  - An axe scan of `/login` and `/register` reports **0 violations**.
  - You can complete registration using only the keyboard.
  - A screen reader announces the error messages.

### Step 18. Unit-test the parts that touch auth
- **Goal:** Update `app.spec.ts` (it will break once `App` depends on Firebase) by providing a **fake** auth service. Write at least one test that checks the header shows the user's name. Stretch goal: test a guard's redirect.
- **Concepts to learn:**
  - `TestBed` and overriding providers with fakes (`useValue`).
  - Why you never hit real Firebase in unit tests.
  - Testing Signal Forms.
  - React equivalent: wrapping a component in a mock Context provider in React Testing Library.
- **Required libraries & APIs:** `TestBed` from `@angular/core/testing`. `provideRouter` from `@angular/router`. Vitest (`describe`, `it`, `expect`).
- **Docs:**
  - [Component testing scenarios: component with a dependency](https://angular.dev/guide/testing/components-scenarios#testbedinject)
  - [Testing Signal Forms](https://angular.dev/guide/forms/signals/testing)
- **Check yourself:** `ng test --watch=false` passes for `app.spec.ts`, and changing the fake user's name makes your test fail.

---

## Stretch goals (after everything works)

| Idea | What to look up |
| --- | --- |
| **Per-user todos** in `users/{uid}/todos`, with matching rules | [Subcollections and the data model](https://firebase.google.com/docs/firestore/data-model), `collection`, `addDoc`, `collectionData` / `onSnapshot` |
| **Password reset** link on the login page | [`sendPasswordResetEmail`](https://firebase.google.com/docs/auth/web/manage-users#send_a_password_reset_email) |
| **Email verification** before the app can be used | [`sendEmailVerification`](https://firebase.google.com/docs/auth/web/manage-users#send_a_user_a_verification_email), `email_verified` in rules |
| **Local emulators** so you don't touch the real project | [Firebase Local Emulator Suite](https://firebase.google.com/docs/emulator-suite), `connectAuthEmulator`, `connectFirestoreEmulator` |
| **Rules in Git** and deployed from the CLI | [Manage and deploy Firebase Security Rules](https://firebase.google.com/docs/rules/manage-deploy) |
| **Migrate the todo form** from `ngModel` to Signal Forms | Same docs as Step 12 |

---

## Progress checklist

- [ ] 1. Firebase project and web app
- [ ] 2. Email/Password enabled
- [ ] 3. Firestore database created
- [ ] 4. Security Rules written and tested in the Playground
- [ ] 5. Environment file with config
- [ ] 6. Firebase providers registered
- [ ] 7. Data types defined
- [ ] 8. Router shell with lazy routes
- [ ] 9. User-profile service
- [ ] 10. Auth service (register / login / logout)
- [ ] 11. Current-user signal with a loading state
- [ ] 12. Register page
- [ ] 13. Login page
- [ ] 14. Friendly error messages
- [ ] 15. Route guards
- [ ] 16. Header with user and logout
- [ ] 17. Accessibility pass
- [ ] 18. Unit tests
