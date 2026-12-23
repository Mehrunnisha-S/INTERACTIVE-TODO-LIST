import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Check, Circle, ListTodo, LogOut, Plus, Sparkles, Trash2 } from 'lucide-react';
import AuthPanel from '@/components/AuthPanel';
import { auth, type AuthSession } from '@/lib/supabase';

type Task = {
  id: number;
  text: string;
  done: boolean;
};

type Filter = 'all' | 'active' | 'done';

const STORAGE_KEY_PREFIX = 'my-todo-list.tasks';

function getStorageKey(userId: string): string {
  return `${STORAGE_KEY_PREFIX}:${userId}`;
}

function loadTasks(userId: string): Task[] {
  try {
    const storedTasks = localStorage.getItem(getStorageKey(userId));
    if (!storedTasks) return [];

    const parsedTasks: unknown = JSON.parse(storedTasks);
    if (!Array.isArray(parsedTasks)) return [];

    return parsedTasks.filter((task): task is Task => {
      if (!task || typeof task !== 'object') return false;
      const candidate = task as Record<string, unknown>;
      return (
        typeof candidate.id === 'number' &&
        typeof candidate.text === 'string' &&
        typeof candidate.done === 'boolean'
      );
    });
  } catch {
    return [];
  }
}

function saveTasks(userId: string, tasks: Task[]): void {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(tasks));
  } catch {
    return;
  }
}

function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [authLoadError, setAuthLoadError] = useState('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTask, setNewTask] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [actionMessage, setActionMessage] = useState('');

  useEffect(() => {
    let isMounted = true;

    void auth.getSession().then(({ data, error }) => {
      if (!isMounted) return;

      if (error) {
        setAuthLoadError('We couldn’t open your account. Please refresh and try again.');
      }

      setSession(data.session);
      setTasks(data.session ? loadTasks(data.session.user.id) : []);
      setIsAuthLoading(false);
    });

    const { data: authListener } = auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setTasks(nextSession ? loadTasks(nextSession.user.id) : []);
      setNewTask('');
      setFilter('all');
      setActionMessage('');
      setIsAuthLoading(false);
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const remainingCount = tasks.filter((task) => !task.done).length;
  const completedCount = tasks.length - remainingCount;

  const visibleTasks = useMemo(() => {
    if (filter === 'active') return tasks.filter((task) => !task.done);
    if (filter === 'done') return tasks.filter((task) => task.done);
    return tasks;
  }, [filter, tasks]);

  const updateTasks = (nextTasks: Task[]): void => {
    if (!session) return;
    setTasks(nextTasks);
    saveTasks(session.user.id, nextTasks);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const text = newTask.trim();
    if (!text) return;

    const nextTasks: Task[] = [
      ...tasks,
      { id: Date.now(), text, done: false },
    ];
    updateTasks(nextTasks);
    setNewTask('');
  };

  const toggleTask = (taskId: number): void => {
    updateTasks(
      tasks.map((task) =>
        task.id === taskId ? { ...task, done: !task.done } : task,
      ),
    );
  };

  const deleteTask = (taskId: number): void => {
    updateTasks(tasks.filter((task) => task.id !== taskId));
  };

  const clearCompleted = (): void => {
    updateTasks(tasks.filter((task) => !task.done));
  };

  const handleSignOut = async (): Promise<void> => {
    setActionMessage('');
    const { error } = await auth.signOut();
    if (error) {
      setActionMessage('We couldn’t sign you out. Please try again.');
    }
  };

  if (isAuthLoading) {
    return (
      <main className="app-shell loading-shell">
        <div className="loading-mark" aria-hidden="true"><ListTodo size={25} /></div>
        <p>Preparing your private list…</p>
      </main>
    );
  }

  if (!session) {
    return <AuthPanel initialError={authLoadError} />;
  }

  return (
    <main className="app-shell">
      <div className="ambient-glow ambient-glow-top" />
      <div className="ambient-glow ambient-glow-bottom" />

      <section className="todo-card" aria-labelledby="page-title">
        <header className="app-header">
          <div className="brand-mark" aria-hidden="true">
            <ListTodo size={24} strokeWidth={2.2} />
          </div>
          <div>
            <p className="eyebrow">Your daily rhythm</p>
            <h1 id="page-title">My To-Do List</h1>
          </div>
          <div className="account-actions">
            <div className="header-spark" aria-hidden="true">
              <Sparkles size={18} />
            </div>
            <button className="sign-out-button" type="button" onClick={handleSignOut}>
              <LogOut size={15} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </header>

        <div className="intro-row">
          <div>
            <p className="intro-title">Small steps, meaningful progress.</p>
            <p className="intro-copy">Keep your priorities close and your momentum steady.</p>
          </div>
          <div className="progress-badge" aria-label={`${completedCount} completed tasks`}>
            <span className="progress-dot" />
            {completedCount} completed
          </div>
        </div>

        <form className="add-form" onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor="new-task">Enter a new task</label>
          <div className="input-wrap">
            <Circle className="input-icon" size={18} aria-hidden="true" />
            <input
              id="new-task"
              type="text"
              value={newTask}
              onChange={(event) => setNewTask(event.target.value)}
              placeholder="What needs your attention?"
              maxLength={120}
              autoComplete="off"
            />
          </div>
          <button className="add-button" type="submit">
            <Plus size={19} strokeWidth={2.5} aria-hidden="true" />
            Add task
          </button>
        </form>

        <div className="toolbar">
          <div className="filters" role="group" aria-label="Filter tasks">
            {(['all', 'active', 'done'] as Filter[]).map((option) => (
              <button
                className={`filter-button ${filter === option ? 'is-selected' : ''}`}
                key={option}
                type="button"
                onClick={() => setFilter(option)}
                aria-pressed={filter === option}
              >
                {option === 'all' ? 'All tasks' : option === 'active' ? 'Active' : 'Done'}
                <span className="filter-count">
                  {option === 'all' ? tasks.length : option === 'active' ? remainingCount : completedCount}
                </span>
              </button>
            ))}
          </div>
          <button
            className="clear-button"
            type="button"
            onClick={clearCompleted}
            disabled={completedCount === 0}
          >
            Clear completed
          </button>
        </div>

        <div className="list-heading">
          <div>
            <p className="section-label">Your list</p>
            <p className="task-count" aria-live="polite">
              {remainingCount === 0 ? 'Everything is checked off' : `${remainingCount} ${remainingCount === 1 ? 'task' : 'tasks'} to go`}
            </p>
          </div>
          <span className="list-rule" aria-hidden="true" />
        </div>

        <div className="task-list" aria-live="polite">
          {visibleTasks.length > 0 ? (
            visibleTasks.map((task) => (
              <article className={`task-item ${task.done ? 'is-done' : ''}`} key={task.id}>
                <button
                  className="done-button"
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  aria-label={task.done ? `Mark ${task.text} as active` : `Mark ${task.text} as done`}
                  title={task.done ? 'Mark as active' : 'Mark as done'}
                >
                  {task.done ? <Check size={17} strokeWidth={3} /> : <span />}
                </button>
                <p className="task-text">{task.text}</p>
                <button
                  className="delete-button"
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  aria-label={`Delete ${task.text}`}
                  title="Delete task"
                >
                  <Trash2 size={17} strokeWidth={2} />
                </button>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">
                <Check size={23} strokeWidth={2.4} />
              </div>
              <p className="empty-title">
                {filter === 'all' ? 'Your list is ready.' : filter === 'active' ? 'No active tasks.' : 'No completed tasks yet.'}
              </p>
              <p className="empty-copy">
                {filter === 'all' ? 'Add a task above and make today count.' : 'Try another view to see more of your progress.'}
              </p>
            </div>
          )}
        </div>

        {actionMessage && <p className="action-message" role="status">{actionMessage}</p>}

        <footer className="card-footer">
          <span className="storage-note"><span className="storage-dot" /> Saved privately on this device</span>
          <span>{tasks.length} total {tasks.length === 1 ? 'task' : 'tasks'}</span>
        </footer>
      </section>
      <p className="page-note">A clear mind starts with one clear next step.</p>
    </main>
  );
}

export default App;
