// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { createWorkspace } from '../data/workspace';
import { AuthGate } from '../auth/AuthGate';

function ProtectedPage() {
  const { pathname, search } = useLocation();
  return <h1>{pathname}{search}</h1>;
}

it('waits for session discovery and returns to a protected deep link after sign-in', async () => {
  let emit: (session: Session | null) => void = () => {};
  const signIn = vi.fn().mockResolvedValue({ error: null, data: { user: null } });
  const unsubscribe = vi.fn();
  const signOut = vi.fn(async () => { emit(null); return { error: null }; });
  const client = {
    auth: {
      onAuthStateChange: (callback: (event: string, session: Session | null) => void) => {
        emit = session => callback('SESSION_CHANGED', session);
        return { data: { subscription: { unsubscribe } } };
      },
      signInWithPassword: signIn,
      signOut,
    },
  } as unknown as SupabaseClient;

  const view = render(<MemoryRouter initialEntries={['/dashboard']}>
    <AuthGate authClient={client}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  expect(screen.getByRole('status').textContent).toMatch(/checking/i);
  expect(screen.queryByRole('heading')).toBeNull();

  act(() => emit(null));
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'student@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign in' })));
  expect(signIn).toHaveBeenCalledWith({ email: 'student@example.test', password: 'test-password' });

  act(() => emit({ user: { id: 'test-user' } } as Session));
  expect(screen.getByRole('heading').textContent).toBe('Welcome back');

  act(() => emit({ user: { id: 'test-user', email_confirmed_at: '2026-01-01' } } as Session));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Welcome back!');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign out' })));
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(screen.getByRole('heading').textContent).toBe('/');
  view.unmount();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

it('keeps protected content hidden when deployment configuration is missing', () => {
  const view = render(<MemoryRouter initialEntries={['/account']}>
    <AuthGate authClient={null}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  expect(screen.getByRole('alert').textContent).toMatch(/unavailable/);
  expect(screen.queryByRole('heading', { name: '/' })).toBeNull();
  view.unmount();
});

it.each(['/', '/projects', '/formcraft', '/sqlcraft', '/sqlcraft/studio'])('allows guests at %s', path => {
  const view = render(<MemoryRouter initialEntries={[path]}>
    <AuthGate authClient={null}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  expect(screen.getByRole('heading').textContent).toBe(path);
  view.unmount();
});

it.each(['teacher', 'independent_learner'])('requests verified registration for %s', async role => {
  const signUp = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
  const client = { auth: { signUp, onAuthStateChange(callback: Function) {
    callback('INITIAL_SESSION', null);
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  } } } as unknown as SupabaseClient;
  const view = render(<MemoryRouter initialEntries={['/register']}>
    <AuthGate authClient={client}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:role==='teacher'?'Teacher':'Student'}))
  if(role==='teacher')fireEvent.change(screen.getByLabelText('Display name'),{target:{value:'Casey'}})
  else {
    fireEvent.change(screen.getByLabelText('First name'),{target:{value:'Casey'}})
    fireEvent.change(screen.getByLabelText('Last name'),{target:{value:'Reed'}})
  }
  fireEvent.change(screen.getByLabelText('Confirm password'),{target:{value:'test-password'}})
  fireEvent.change(screen.getByLabelText(/^Email( address)?$/), {target: {value: 'example@example.test'}});
  fireEvent.change(screen.getByLabelText('Password'), {target: {value: 'test-password'}});
  fireEvent.click(screen.getByRole('button', {name: role==='teacher'?'Create teacher account':'Create account'}));
  expect((await screen.findByRole('status')).textContent).toMatch(/verify your email/);
  expect(signUp).toHaveBeenCalledWith(expect.objectContaining({
    options: {data: role==='teacher'?{account_type: role,display_name:'Casey'}:{account_type: role,first_name:'Casey',last_name:'Reed',display_name:'Casey Reed'}, emailRedirectTo: window.location.origin + '/'},
  }));
  view.unmount();
});

it('separates projects, backups, database names and progress for guests and two users', () => {
  const guest = createWorkspace();
  const first = createWorkspace('first');
  const second = createWorkspace('second');
  guest.projects.create('Old work','flowchart');
  first.projects.create('Private work','mindmap');
  first.storage.setItem('sqlcraft.activity.v2','saved');
  expect(second.projects.list()).toEqual([]);
  expect(second.backupRecords()).toEqual({});
  expect(second.storage.getItem('sqlcraft.activity.v2')).toBeNull();
  expect(new Set([guest.database, first.database, second.database]).size).toBe(3);
  expect(createWorkspace('first').projects.list().map(p=>p.name)).toEqual(['Private work']);
  expect(guest.projects.list().map(p=>p.name)).toEqual(['Old work']);
  localStorage.clear();
});

it.each(['/login', '/login?verification=expired', '/dashboard/projects/mobile-registration?step=2'])('uses a verified password session at %s even before a sign-in event', async path=>{
  const verified = {user: {id: 'student', email_confirmed_at:'2026-01-01'}};
  const client = { auth: {
    onAuthStateChange(callback: Function) {
      callback('INITIAL_SESSION', null);
      return {data:{subscription:{unsubscribe:vi.fn()}}};
    },
    signInWithPassword: vi.fn().mockResolvedValue({data:{session:verified,user:verified.user},error:null}),
  }} as unknown as SupabaseClient;
  const view = render(<MemoryRouter initialEntries={[path]}><AuthGate authClient={client}><ProtectedPage/></AuthGate></MemoryRouter>);
  if (path.includes('expired')) expect(screen.getByRole('alert').textContent).toMatch(/expired/);
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'student@example.test'}});
  fireEvent.change(screen.getByLabelText('Password'),{target:{value:'test-password'}});
  fireEvent.click(screen.getByRole('button',{name:'Sign in'}));
  expect(await screen.findByText(path.startsWith('/dashboard/') ? 'Project outline' : 'Quick access to labs')).toBeTruthy();
  view.unmount();
});

it('requests only a signup confirmation when a user asks for another link', async ()=>{
  const resend = vi.fn().mockResolvedValue({data:{},error:null});
  const client={auth:{resend,onAuthStateChange(callback:Function){
    callback('INITIAL_SESSION',null);
    return {data:{subscription:{unsubscribe:vi.fn()}}};
  }}} as unknown as SupabaseClient;
  const view=render(<MemoryRouter initialEntries={['/login?verification=expired']}><AuthGate authClient={client}><ProtectedPage/></AuthGate></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'learner@example.test'}});
  fireEvent.click(screen.getByRole('button',{name:'Resend confirmation email'}));
  expect((await screen.findByRole('status')).textContent).toMatch(/same browser/);
  expect(resend).toHaveBeenCalledWith({type:'signup',email:'learner@example.test',options:{emailRedirectTo:window.location.origin+'/'}});
  view.unmount();
});

it('does not override a new protected link when server logout completes late', async () => {
  let finish!: () => void;
  let clearSession!: () => void;
  const client = {auth: {
    onAuthStateChange(callback: Function) {
      callback('INITIAL_SESSION', {user: {id:'student',email_confirmed_at:'2026-01-01'}});
      clearSession = () => callback('SIGNED_OUT', null);
      return {data:{subscription:{unsubscribe:vi.fn()}}};
    },
    signOut() {
      clearSession();
      return new Promise(resolve=>{finish=()=>resolve({error:null});});
    },
  }} as unknown as SupabaseClient;
  const view = render(<MemoryRouter initialEntries={['/dashboard']}>
    <AuthGate authClient={client}><Link to="/dashboard/labs">Protected labs</Link></AuthGate>
  </MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:'Sign out'}));
  fireEvent.click(await screen.findByText('Protected labs'));
  await act(async()=>finish());
  expect(screen.getByRole('heading',{level:1}).textContent).toBe('Welcome back');
  view.unmount();
});

it('scopes temporary guest files to the session and prevents stale overwrites',async()=>{
 const {studioStorage}=await import('../sqlcraft/engine')
 const guest=createWorkspace('visitor-one',true)
 const db=studioStorage(guest.database)
 const first=new Uint8Array([0,1,250,255])
 await db.saveProject('Test',first,null)
 const saved=(await db.listProjects())[0]
 expect(saved.bytes).toEqual(first)
 await db.saveProject('Test',new Uint8Array([2]),saved.updated)
 await expect(db.saveProject('Test',first,saved.updated)).rejects.toThrow()
 expect(await studioStorage(createWorkspace('visitor-two',true).database).listProjects()).toEqual([])
 guest.clearTemporary()
 expect(await db.listProjects()).toEqual([])
})
