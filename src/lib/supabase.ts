import { createClient, type Session } from '@supabase/supabase-js';

export type AuthUser = {
  id: string;
  email: string;
};

export type AuthSession = {
  user: AuthUser;
};

type AuthListener = (event: string, session: AuthSession | null) => void;

type AuthResponse<T> = {
  data: T;
  error: Error | null;
};

type AuthService = {
  getSession: () => Promise<AuthResponse<{ session: AuthSession | null }>>;
  onAuthStateChange: (listener: AuthListener) => {
    data: { subscription: { unsubscribe: () => void } };
  };
  signInWithPassword: (credentials: { email: string; password: string }) => Promise<AuthResponse<{ session: AuthSession | null }>>;
  signUp: (credentials: { email: string; password: string }) => Promise<AuthResponse<{ session: AuthSession | null }>>;
  signOut: () => Promise<AuthResponse<null>>;
};

type LocalAccount = AuthUser & {
  passwordHash: string;
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const remoteClient = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

const LOCAL_ACCOUNTS_KEY = 'my-todo-list.accounts';
const LOCAL_SESSION_KEY = 'my-todo-list.session';

function toAuthSession(session: Session | null): AuthSession | null {
  if (!session?.user.email) return null;
  return {
    user: {
      id: session.user.id,
      email: session.user.email,
    },
  };
}

function readLocalAccounts(): LocalAccount[] {
  try {
    const storedAccounts = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!storedAccounts) return [];
    const parsedAccounts: unknown = JSON.parse(storedAccounts);
    if (!Array.isArray(parsedAccounts)) return [];

    return parsedAccounts.filter((account): account is LocalAccount => {
      if (!account || typeof account !== 'object') return false;
      const candidate = account as Record<string, unknown>;
      return (
        typeof candidate.id === 'string' &&
        typeof candidate.email === 'string' &&
        typeof candidate.passwordHash === 'string'
      );
    });
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: LocalAccount[]): void {
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function readLocalSession(): AuthSession | null {
  try {
    const storedSession = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!storedSession) return null;
    const parsedSession: unknown = JSON.parse(storedSession);
    if (!parsedSession || typeof parsedSession !== 'object') return null;
    const candidate = parsedSession as Record<string, unknown>;
    const user = candidate.user;
    if (!user || typeof user !== 'object') return null;
    const candidateUser = user as Record<string, unknown>;
    if (typeof candidateUser.id !== 'string' || typeof candidateUser.email !== 'string') return null;
    return { user: { id: candidateUser.id, email: candidateUser.email } };
  } catch {
    return null;
  }
}

function writeLocalSession(session: AuthSession | null): void {
  if (session) {
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  }
}

async function hashPassword(password: string): Promise<string> {
  const encodedPassword = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest('SHA-256', encodedPassword);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function createLocalAuth(): AuthService {
  const listeners = new Set<AuthListener>();

  const notify = (event: string, session: AuthSession | null): void => {
    listeners.forEach((listener) => listener(event, session));
  };

  return {
    async getSession(): Promise<AuthResponse<{ session: AuthSession | null }>> {
      return { data: { session: readLocalSession() }, error: null };
    },
    onAuthStateChange(listener: AuthListener) {
      listeners.add(listener);
      return {
        data: {
          subscription: {
            unsubscribe: () => listeners.delete(listener),
          },
        },
      };
    },
    async signUp({ email, password }): Promise<AuthResponse<{ session: AuthSession | null }>> {
      const normalizedEmail = email.trim().toLowerCase();
      const accounts = readLocalAccounts();
      if (accounts.some((account) => account.email === normalizedEmail)) {
        return { data: { session: null }, error: new Error('Account creation failed') };
      }

      const account: LocalAccount = {
        id: crypto.randomUUID(),
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
      };
      const session: AuthSession = { user: { id: account.id, email: account.email } };
      writeLocalAccounts([...accounts, account]);
      writeLocalSession(session);
      notify('SIGNED_IN', session);
      return { data: { session }, error: null };
    },
    async signInWithPassword({ email, password }): Promise<AuthResponse<{ session: AuthSession | null }>> {
      const normalizedEmail = email.trim().toLowerCase();
      const passwordHash = await hashPassword(password);
      const account = readLocalAccounts().find(
        (candidate) => candidate.email === normalizedEmail && candidate.passwordHash === passwordHash,
      );
      if (!account) {
        return { data: { session: null }, error: new Error('Sign in failed') };
      }

      const session: AuthSession = { user: { id: account.id, email: account.email } };
      writeLocalSession(session);
      notify('SIGNED_IN', session);
      return { data: { session }, error: null };
    },
    async signOut(): Promise<AuthResponse<null>> {
      writeLocalSession(null);
      notify('SIGNED_OUT', null);
      return { data: null, error: null };
    },
  };
}

const localAuth = createLocalAuth();

export const auth: AuthService = remoteClient
  ? {
      async getSession(): Promise<AuthResponse<{ session: AuthSession | null }>> {
        try {
          const { data, error } = await remoteClient.auth.getSession();
          return { data: { session: toAuthSession(data.session) }, error: error ? new Error('Unable to load session') : null };
        } catch {
          return { data: { session: null }, error: new Error('Unable to load session') };
        }
      },
      onAuthStateChange(listener: AuthListener) {
        const { data } = remoteClient.auth.onAuthStateChange((event, session) => {
          listener(event, toAuthSession(session));
        });
        return { data: { subscription: data.subscription } };
      },
      async signInWithPassword({ email, password }): Promise<AuthResponse<{ session: AuthSession | null }>> {
        try {
          const { data, error } = await remoteClient.auth.signInWithPassword({ email, password });
          return { data: { session: toAuthSession(data.session) }, error: error ? new Error('Sign in failed') : null };
        } catch {
          return { data: { session: null }, error: new Error('Sign in failed') };
        }
      },
      async signUp({ email, password }): Promise<AuthResponse<{ session: AuthSession | null }>> {
        try {
          const { data, error } = await remoteClient.auth.signUp({ email, password });
          return { data: { session: toAuthSession(data.session) }, error: error ? new Error('Account creation failed') : null };
        } catch {
          return { data: { session: null }, error: new Error('Account creation failed') };
        }
      },
      async signOut(): Promise<AuthResponse<null>> {
        try {
          const { error } = await remoteClient.auth.signOut();
          return { data: null, error: error ? new Error('Sign out failed') : null };
        } catch {
          return { data: null, error: new Error('Sign out failed') };
        }
      },
    }
  : localAuth;
