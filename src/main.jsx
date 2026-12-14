import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { createClient } from '@supabase/supabase-js'
import { dashboardMetrics, statuses, tools } from './metrics.js'
import './style.css'

const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_DEMO_MANAGER_EMAIL,
  VITE_DEMO_MANAGER_PASSWORD, VITE_GITHUB_REPO_URL } = import.meta.env
const client = VITE_SUPABASE_URL && VITE_SUPABASE_ANON_KEY
  ? createClient(new URL(VITE_SUPABASE_URL, window.location.origin).href, VITE_SUPABASE_ANON_KEY) : null
const formatNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format

function ErrorMessage({ error }) {
  return error && <p className="error" role="alert">{error}</p>
}

function DepartmentOptions({ departments }) {
  return departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)
}

function Auth({ departments, signup }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()

  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const email = fields.get('email').trim()
    const password = fields.get('password')
    setBusy(true)
    setError('')
    setNotice('')
    try {
      let response
      if (signup) {
        const fullName = fields.get('full_name').trim()
        if (!fullName) throw new Error('Enter your full name.')
        response = await client.auth.signUp({
          email, password,
          options: { data: { full_name: fullName, department_id: fields.get('department_id') } },
        })
      } else {
        response = await client.auth.signInWithPassword({ email, password })
      }
      if (response.error) throw response.error
      if (response.data.session) navigate('/my-use-cases', { replace: true })
      else setNotice('Check your inbox to confirm your account before signing in.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <section className="auth-layout">
    <div className="intro">
      <p className="eyebrow">AI at work</p>
      <h1>AI Use-Case Tracker</h1>
      <p>Record how your team uses AI and track the hours it saves each week.</p>
    </div>
    <div className="panel auth-card">
      <h2>{signup ? 'Create an employee account' : 'Sign in'}</h2>
      <form onSubmit={submit}>
        {signup && <>
          <label>Full name<input name="full_name" autoComplete="name" maxLength="100" required /></label>
          <label>Department<select aria-label="Department" name="department_id" defaultValue="" required>
            <option value="" disabled>Select a department</option>
            <DepartmentOptions departments={departments} />
          </select></label>
        </>}
        <label>Email<input type="email" name="email" autoComplete="email" required /></label>
        <label>Password<input type="password" name="password" minLength={signup ? 8 : undefined}
          autoComplete={signup ? 'new-password' : 'current-password'} required /></label>
        <ErrorMessage error={error} />
        {notice && <p role="status">{notice}</p>}
        <button className="primary" disabled={busy || (signup && !departments.length)}>
          {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <p>{signup ? <NavLink to="/login">Back to sign in</NavLink>
        : <NavLink to="/signup">Create an employee account</NavLink>}</p>
      {!signup && VITE_DEMO_MANAGER_EMAIL && VITE_DEMO_MANAGER_PASSWORD && <aside className="demo">
        <strong>Demo manager</strong>
        <p>Email <code>{VITE_DEMO_MANAGER_EMAIL}</code></p>
        <p>Password <code>{VITE_DEMO_MANAGER_PASSWORD}</code></p>
      </aside>}
    </div>
  </section>
}

function RecordForm({ record, profile, departments, onSave, onCancel }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    const payload = Object.fromEntries(new FormData(event.currentTarget))
    payload.title = payload.title.trim()
    payload.problem = payload.problem.trim()
    payload.hours_saved_per_week = Number(payload.hours_saved_per_week)
    if (!payload.title || !payload.problem) {
      setError('Enter a title and describe the problem it solves.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const request = record
        ? client.from('use_cases').update(payload).eq('id', record.id)
        : client.from('use_cases').insert(payload)
      const { error: failure } = await request.select('id').single()
      if (failure) throw failure
      onSave()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  return <section className="panel editor">
    <h2>{record ? 'Edit use case' : 'New use case'}</h2>
    <form onSubmit={submit}>
      <label>Title<input name="title" defaultValue={record?.title} maxLength="160" required /></label>
      <label>Problem it solves<textarea name="problem" rows="3" defaultValue={record?.problem} maxLength="4000" required /></label>
      <div className="fields">
        <label>AI tool<select aria-label="AI tool" name="ai_tool" defaultValue={record?.ai_tool || ''} required>
          <option value="" disabled>Select a tool</option>
          {tools.map(tool => <option key={tool}>{tool}</option>)}
        </select></label>
        <label>Department<select aria-label="Department" name="department_id" defaultValue={record?.department_id || profile.department_id} required>
          <DepartmentOptions departments={departments} />
        </select></label>
        <label>Hours saved per week<input type="number" name="hours_saved_per_week" min="0" step="any"
          defaultValue={record?.hours_saved_per_week ?? 0} required /></label>
      </div>
      <ErrorMessage error={error} />
      <div className="actions">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save use case'}</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  </section>
}

function Status({ value }) {
  return <span className={'status ' + value.toLowerCase().replaceAll(' ', '-')}>{value}</span>
}

function ReviewForm({ record, onSave, onCancel }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const { error: failure } = await client.rpc('review_use_case', {
        case_id: record.id, next_status: fields.get('status'), comment_text: fields.get('comment'),
      })
      if (failure) throw failure
      onSave()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  return <form className="review-form" onSubmit={submit}>
    <label>Status<select aria-label="Status" name="status" defaultValue={record.status}>
      {statuses.map(status => <option key={status}>{status}</option>)}
    </select></label>
    <label>Manager comment<textarea name="comment" rows="2" maxLength="500"
      defaultValue={record.manager_comment || ''} /></label>
    <ErrorMessage error={error} />
    <div className="actions">
      <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save review'}</button>
      <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  </form>
}

function CaseList({ records, departments, review, onEdit, onChange, empty }) {
  const [active, setActive] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const names = Object.fromEntries(departments.map(({ id, name }) => [id, name]))

  async function remove(id) {
    setBusy(true)
    setError('')
    try {
      const { error: failure } = await client.from('use_cases').delete().eq('id', id).select('id').single()
      if (failure) throw failure
      setConfirm(null)
      onChange('Use case deleted.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (!records.length) return <p className="panel empty">{empty}</p>
  return <ul className="case-list">{records.map(record => <li key={record.id} className="panel case">
    <div className="case-header">
      <div>
        <p className="case-meta">{names[record.department_id]} · {record.ai_tool}
          {review && ' · ' + (record.profiles?.full_name || 'Unknown author')}</p>
        <h2>{record.title}</h2>
      </div>
      <Status value={record.status} />
    </div>
    <p className="problem">{record.problem}</p>
    {record.manager_comment && <div className="comment"><strong>Manager comment</strong><p>{record.manager_comment}</p></div>}
    <div className="case-footer">
      <p><strong>{formatNumber(record.hours_saved_per_week)} hrs/week</strong> · {formatDate(new Date(record.created_at))}</p>
      <div className="actions">
        {review ? <button aria-label={'Review ' + record.title} onClick={() => setActive(record.id)}>Review</button>
          : <><button aria-label={'Edit ' + record.title} onClick={() => onEdit(record)}>Edit</button>
            <button className="danger" aria-label={'Delete ' + record.title}
              onClick={() => { setError(''); setConfirm(record.id) }}>Delete</button></>}
      </div>
    </div>
    {active === record.id && <ReviewForm record={record}
      onCancel={() => setActive(null)} onSave={() => { setActive(null); onChange('Review saved.') }} />}
    {confirm === record.id && <div className="review-form">
      <p>Delete this use case permanently?</p>
      <ErrorMessage error={error} />
      <div className="actions">
        <button className="danger" disabled={busy} onClick={() => remove(record.id)}>Confirm deletion</button>
        <button disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
      </div>
    </div>}
  </li>)}</ul>
}

function MyCases({ profile, records, departments, onChange }) {
  const [editor, setEditor] = useState(null)
  function open(record) {
    setEditor(record)
    window.scrollTo({ top: 0 })
  }
  return <>
    <header className="page-title"><h1>My use cases</h1>
      {!editor && <button className="primary" onClick={() => open({ newCase: true })}>New use case</button>}
    </header>
    {editor && <RecordForm key={editor.id || 'new'} record={editor.newCase ? null : editor}
      profile={profile} departments={departments} onCancel={() => setEditor(null)}
      onSave={() => { setEditor(null); onChange('Use case saved.') }} />}
    <CaseList records={records} departments={departments} onChange={onChange}
      onEdit={open} empty="You haven’t logged any use cases yet." />
  </>
}

function ManagerReview({ records, departments, onChange }) {
  const [status, setStatus] = useState('')
  const [department, setDepartment] = useState('')
  const filtered = records.filter(record =>
    (!status || record.status === status) && (!department || record.department_id === department))
  return <>
    <header className="page-title"><h1>Review use cases</h1></header>
    <div className="filters">
      <label>Filter by status<select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">All statuses</option>
        {statuses.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Filter by department<select aria-label="Filter by department" value={department} onChange={event => setDepartment(event.target.value)}>
        <option value="">All departments</option>
        <DepartmentOptions departments={departments} />
      </select></label>
    </div>
    <p className="count">{filtered.length} of {records.length} use cases</p>
    <CaseList records={filtered} departments={departments} review onChange={onChange}
      empty="No use cases match these filters." />
  </>
}

function Dashboard({ records, departments }) {
  const metrics = dashboardMetrics(records, departments)
  return <>
    <header className="page-title"><h1>Dashboard</h1></header>
    <section className="dashboard-hero">
      <h2>Hours saved per week</h2>
      <p className="total">{formatNumber(metrics.hours)} <span>hrs</span></p>
      <p>Includes use cases marked In use.</p>
    </section>
    <section className="panel dashboard-section">
      <h2>Use cases by status</h2>
      <dl className="status-counts">{statuses.map(status => <div key={status}>
        <dt><Status value={status} /></dt><dd>{metrics.byStatus[status]}</dd>
      </div>)}</dl>
    </section>
    <div className="tables">
      <section className="panel dashboard-section">
        <h2>Savings by department</h2>
        <table><thead><tr><th scope="col">Department</th><th scope="col">Hours / week</th></tr></thead>
          <tbody>{departments.map(({ id, name }) => <tr key={id}>
            <th scope="row">{name}</th><td>{formatNumber(metrics.byDepartment[id])}</td>
          </tr>)}</tbody>
        </table>
      </section>
      <section className="panel dashboard-section">
        <h2>Most used AI tools</h2>
        <table><thead><tr><th scope="col">AI tool</th><th scope="col">Use cases</th><th scope="col">Hours / week</th></tr></thead>
          <tbody>{metrics.rankedTools.map(([tool, totals]) => <tr key={tool}>
            <th scope="row">{tool}</th><td>{totals.count}</td><td>{formatNumber(totals.hours)}</td>
          </tr>)}</tbody>
        </table>
      </section>
    </div>
  </>
}

async function loadCases(userId) {
  const results = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    let query = client.from('use_cases').select('*, profiles(full_name)')
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + pageSize - 1)
    if (userId) query = query.eq('user_id', userId)
    const { data, error } = await query
    if (error) throw error
    results.push(...data)
    if (data.length < pageSize) return results
  }
}

function Workspace({ session, departments }) {
  const [profile, setProfile] = useState(null)
  const [records, setRecords] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const userId = session.user.id
  const manager = profile?.role === 'manager'

  useEffect(() => {
    let current = true
    async function load() {
      try {
        const { data, error: failure } = await client.from('profiles')
          .select('full_name, department_id, role').eq('id', userId).single()
        if (failure) throw failure
        const cases = await loadCases(data.role === 'manager' ? null : userId)
        if (current) {
          setProfile(data)
          setRecords(cases)
        }
      } catch (failure) {
        if (current) setError(failure.message)
      }
    }
    load()
    return () => { current = false }
  }, [userId, revision])

  function reload(message = '') {
    setNotice(message)
    setError('')
    setRevision(value => value + 1)
  }

  async function logout() {
    const { error: failure } = await client.auth.signOut()
    if (failure) setError(failure.message)
  }

  return <>
    <header className="site-header">
      <div className="shell site-header-inner">
        <NavLink className="brand" to="/my-use-cases">AI Use-Case Tracker</NavLink>
        <nav aria-label="Main navigation">
          <NavLink to="/my-use-cases">My use cases</NavLink>
          {manager && <><NavLink to="/review">Review</NavLink><NavLink to="/dashboard">Dashboard</NavLink></>}
        </nav>
        <div className="account"><span>{profile?.full_name}</span><button onClick={logout}>Sign out</button></div>
      </div>
    </header>
    <main className="shell content">
      <ErrorMessage error={error} />
      {error && <button onClick={() => reload()}>Try again</button>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {profile && records ? <Routes>
        <Route path="/my-use-cases" element={<MyCases profile={profile}
          records={records.filter(record => record.user_id === userId)}
          departments={departments} onChange={reload} />} />
        <Route path="/review" element={manager ? <ManagerReview records={records} departments={departments}
          onChange={reload} /> : <Navigate to="/my-use-cases" replace />} />
        <Route path="/dashboard" element={manager ? <Dashboard records={records} departments={departments} />
          : <Navigate to="/my-use-cases" replace />} />
        <Route path="*" element={<Navigate to="/my-use-cases" replace />} />
      </Routes> : !error && <p role="status">Loading use cases…</p>}
    </main>
  </>
}

function App() {
  const [session, setSession] = useState(undefined)
  const [departments, setDepartments] = useState([])
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!client) return
    const { data: { subscription } } = client.auth.onAuthStateChange((_, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  async function loadDepartments() {
    setError('')
    try {
      const { data, error: failure } = await client.from('departments').select('id, name').order('name')
      if (failure) throw failure
      setDepartments(data)
      setConnected(true)
    } catch (failure) {
      setError(failure.message)
    }
  }

  useEffect(() => {
    if (client && session !== undefined) loadDepartments()
  }, [session?.user.id, session === undefined])

  if (!client) return <main className="shell content">
    <h1>AI Use-Case Tracker</h1>
    <ErrorMessage error="Supabase is missing. Set the project URL and publishable key, then restart the app." />
  </main>

  return <>
    {session === undefined || !connected ? <main className="shell content">
      <ErrorMessage error={error} />
      {error ? <button onClick={loadDepartments}>Try again</button> : <p role="status">Connecting…</p>}
    </main> : session ? <Workspace key={session.user.id} session={session} departments={departments} />
      : <main className="shell content"><Routes>
        <Route path="/login" element={<Auth key="login" departments={departments} signup={false} />} />
        <Route path="/signup" element={<Auth key="signup" departments={departments} signup />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes></main>}
    <footer className="shell site-footer">
      <span>AI Use-Case Tracker</span>
      {VITE_GITHUB_REPO_URL && <a href={VITE_GITHUB_REPO_URL}>GitHub repository</a>}
    </footer>
  </>
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>)
