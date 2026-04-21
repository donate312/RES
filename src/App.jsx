import React, { useCallback, useEffect, useMemo, useState } from 'react'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'

const STORAGE_KEY = 'resume-editor-suite-data-v3'

// ─── Factories ───────────────────────────────────────────────────────────────

const emptyExperience    = () => ({ company: '', role: '', location: '', startDate: '', endDate: '', bullets: [''] })
const emptyEducation     = () => ({ school: '', degree: '', location: '', graduationDate: '' })
const emptyProject       = () => ({ name: '', tech: '', bullets: [''] })
const emptyCertification = () => ({ name: '', issuer: '', date: '', expires: '' })

// ─── Initial state ────────────────────────────────────────────────────────────

const initialResume = {
  personal: {
    fullName: 'David',
    title: 'IT Support / Help Desk / Cybersecurity Student',
    email: '', phone: '', location: 'Chicago, IL', linkedin: '', website: ''
  },
  summary: 'CompTIA A+ certified IT professional studying cybersecurity and computer science, with hands-on experience supporting users, troubleshooting systems, and building technical projects.',
  skills: ['Troubleshooting', 'Windows', 'Networking', 'Active Directory', 'Python', 'HTML', 'CSS', 'Flask'],
  experience:     [emptyExperience()],
  education:      [emptyEducation()],
  projects:       [emptyProject()],
  certifications: [emptyCertification()]
}

const initialCoverLetter = {
  senderName: 'David',
  senderContact: 'Chicago, IL • your.email@example.com • (555) 555-5555',
  date: '', recipientName: '', companyName: '', jobTitle: '',
  greeting: 'Dear Hiring Manager,',
  opening: 'I am writing to express my interest in the position.',
  body: 'I bring technical troubleshooting experience, customer support skills, and a strong willingness to learn quickly and contribute immediately.',
  closing: 'Thank you for your time and consideration. I look forward to the opportunity to discuss how I can contribute.',
  signature: 'David'
}

const initialSettings = {
  documentType: 'resume', template: 'classic', theme: 'light',
  sectionSpacing: 16, paragraphSpacing: 10, lineHeight: 1.45
}

const initialOpenSections = {
  settings: true, personal: true, summary: true, skills: true,
  experience: true, projects: false, education: false,
  certifications: false, coverLetter: true
}

const defaultState = {
  resume: initialResume,
  coverLetter: initialCoverLetter,
  settings: initialSettings,
  openSections: initialOpenSections
}

// ─── Persistence ──────────────────────────────────────────────────────────────

// Lazy initializer — runs once on mount, not on every render
function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return defaultState
    const p = JSON.parse(saved)
    return {
      resume:       { ...initialResume,       ...p.resume },
      coverLetter:  { ...initialCoverLetter,  ...p.coverLetter },
      settings:     { ...initialSettings,     ...p.settings },
      openSections: { ...initialOpenSections, ...p.openSections }
    }
  } catch {
    return defaultState
  }
}

function exportJsonFile(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  URL.revokeObjectURL(url)
}

// ─── Primitive field components ───────────────────────────────────────────────

function Field({ label, value, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value} onChange={onChange} />
    </label>
  )
}

function TextBlock({ label, value, onChange, rows = 4 }) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea rows={rows} value={value} onChange={onChange} />
    </label>
  )
}

function RangeField({ label, min, max, step = 1, value, onChange }) {
  return (
    <label className="field">
      <span>{label}: {value}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={onChange} />
    </label>
  )
}

function BulletEditor({ bullets = [], onChange }) {
  const update = (i, val) => {
    const next = [...bullets]
    next[i] = val
    onChange(next)
  }
  return (
    <div className="bullet-editor">
      {bullets.map((bullet, i) => (
        <div key={i} className="bullet-row">
          <textarea rows={3} value={bullet} onChange={(e) => update(i, e.target.value)} />
          <button type="button" className="icon-btn danger" onClick={() => onChange(bullets.filter((_, j) => j !== i))}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" className="secondary-btn" onClick={() => onChange([...bullets, ''])}>
        + Add bullet
      </button>
    </div>
  )
}

function CollapsibleSection({ title, isOpen, onToggle, onAdd, children }) {
  return (
    <section className="editor-card">
      <div className="section-title-row collapsible-header">
        <button type="button" className="collapse-toggle" onClick={onToggle}>
          <span className="collapse-icon">{isOpen ? '▼' : '▶'}</span>
          <span>{title}</span>
        </button>
        {onAdd && (
          <button className="secondary-btn" type="button" onClick={onAdd}>+ Add</button>
        )}
      </div>
      {isOpen && <div className="collapsible-body">{children}</div>}
    </section>
  )
}

// ─── Shared resume building blocks ────────────────────────────────────────────

function ResumeSection({ title, children, settings }) {
  return (
    <section className="resume-section" style={{ marginBottom: settings.sectionSpacing }}>
      <h3>{title}</h3>
      {children}
    </section>
  )
}

// Renders bullets shared by all templates
function BulletList({ bullets }) {
  const filtered = (bullets || []).filter(Boolean)
  return filtered.length ? <ul>{filtered.map((b, i) => <li key={i}>{b}</li>)}</ul> : null
}

// Returns true when at least one item in the array has a truthy value for any of the given keys
function hasAny(arr, ...keys) {
  return (arr || []).some((item) => keys.some((k) => item[k]))
}

// ─── Resume templates ─────────────────────────────────────────────────────────

function ClassicResumeTemplate({ resume, settings }) {
  const skills = resume.skills.filter(Boolean)
  const { personal: p } = resume
  return (
    <div className="resume-page template-classic" id="document-preview" style={{ lineHeight: settings.lineHeight }}>
      <header className="resume-header">
        <h1>{p.fullName || 'Your Name'}</h1>
        <p className="resume-subtitle">{p.title}</p>
        <p>{[p.location, p.phone, p.email].filter(Boolean).join(' • ')}</p>
        <p>{[p.linkedin, p.website].filter(Boolean).join(' • ')}</p>
      </header>

      {resume.summary && (
        <ResumeSection title="Professional Summary" settings={settings}>
          <p style={{ marginBottom: settings.paragraphSpacing }}>{resume.summary}</p>
        </ResumeSection>
      )}

      {skills.length > 0 && (
        <ResumeSection title="Skills" settings={settings}>
          <p>{skills.join(' • ')}</p>
        </ResumeSection>
      )}

      {hasAny(resume.experience, 'company', 'role') && (
        <ResumeSection title="Experience" settings={settings}>
          {resume.experience.map((job, i) => (
            <div className="resume-item" key={i}>
              <div className="resume-item-top">
                <div>
                  <strong>{job.role}{job.company ? ` | ${job.company}` : ''}</strong>
                  <div>{job.location}</div>
                </div>
                <div>{[job.startDate, job.endDate].filter(Boolean).join(' - ')}</div>
              </div>
              <BulletList bullets={job.bullets} />
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.projects, 'name') && (
        <ResumeSection title="Projects" settings={settings}>
          {resume.projects.map((proj, i) => (
            <div className="resume-item" key={i}>
              <div className="resume-item-top">
                <strong>{proj.name}{proj.tech ? ` | ${proj.tech}` : ''}</strong>
              </div>
              <BulletList bullets={proj.bullets} />
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.education, 'school', 'degree') && (
        <ResumeSection title="Education" settings={settings}>
          {resume.education.map((edu, i) => (
            <div className="resume-item" key={i}>
              <div className="resume-item-top">
                <div><strong>{edu.school}</strong><div>{edu.degree}</div><div>{edu.location}</div></div>
                <div>{edu.graduationDate}</div>
              </div>
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.certifications, 'name') && (
        <ResumeSection title="Certifications" settings={settings}>
          {resume.certifications.map((cert, i) => (
            <div className="resume-item" key={i}>
              <div className="resume-item-top">
                <div><strong>{cert.name}</strong><div>{cert.issuer}</div></div>
                <div>{[cert.date, cert.expires && `Expires ${cert.expires}`].filter(Boolean).join(' • ')}</div>
              </div>
            </div>
          ))}
        </ResumeSection>
      )}
    </div>
  )
}

function ModernResumeTemplate({ resume, settings }) {
  const skills = resume.skills.filter(Boolean)
  const { personal: p } = resume
  return (
    <div className="resume-page template-modern" id="document-preview" style={{ lineHeight: settings.lineHeight }}>
      <header className="resume-header modern-header">
        <div>
          <h1>{p.fullName || 'Your Name'}</h1>
          <p className="resume-subtitle">{p.title}</p>
        </div>
        <div className="contact-block">
          {[p.location, p.phone, p.email, p.linkedin, p.website].filter(Boolean).map((v) => (
            <div key={v}>{v}</div>
          ))}
        </div>
      </header>

      {resume.summary && (
        <ResumeSection title="Profile" settings={settings}>
          <p style={{ marginBottom: settings.paragraphSpacing }}>{resume.summary}</p>
        </ResumeSection>
      )}

      {skills.length > 0 && (
        <ResumeSection title="Core Skills" settings={settings}>
          <div className="pill-row">
            {skills.map((skill) => <span className="skill-pill" key={skill}>{skill}</span>)}
          </div>
        </ResumeSection>
      )}

      {hasAny(resume.experience, 'company', 'role') && (
        <ResumeSection title="Professional Experience" settings={settings}>
          {resume.experience.map((job, i) => (
            <div className="resume-item modern-item" key={i}>
              <div className="resume-item-top">
                <div><strong>{job.role}</strong><div>{job.company}</div><div>{job.location}</div></div>
                <div>{[job.startDate, job.endDate].filter(Boolean).join(' - ')}</div>
              </div>
              <BulletList bullets={job.bullets} />
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.projects, 'name') && (
        <ResumeSection title="Projects" settings={settings}>
          {resume.projects.map((proj, i) => (
            <div className="resume-item modern-item" key={i}>
              <div className="resume-item-top">
                <div><strong>{proj.name}</strong><div>{proj.tech}</div></div>
              </div>
              <BulletList bullets={proj.bullets} />
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.certifications, 'name') && (
        <ResumeSection title="Certifications" settings={settings}>
          {resume.certifications.map((cert, i) => (
            <div className="resume-item modern-item" key={i}>
              <div className="resume-item-top">
                <div><strong>{cert.name}</strong><div>{cert.issuer}</div></div>
                <div>{cert.date}</div>
              </div>
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.education, 'school', 'degree') && (
        <ResumeSection title="Education" settings={settings}>
          {resume.education.map((edu, i) => (
            <div className="resume-item modern-item" key={i}>
              <div className="resume-item-top">
                <div><strong>{edu.school}</strong><div>{edu.degree}</div></div>
                <div>{edu.graduationDate}</div>
              </div>
            </div>
          ))}
        </ResumeSection>
      )}
    </div>
  )
}

function MinimalResumeTemplate({ resume, settings }) {
  const skills = resume.skills.filter(Boolean)
  const { personal: p } = resume
  return (
    <div className="resume-page template-minimal" id="document-preview" style={{ lineHeight: settings.lineHeight }}>
      <header className="resume-header minimal-header">
        <h1>{p.fullName || 'Your Name'}</h1>
        <p>{[p.title, p.location, p.email, p.phone].filter(Boolean).join(' • ')}</p>
      </header>

      {resume.summary && (
        <ResumeSection title="Summary" settings={settings}>
          <p style={{ marginBottom: settings.paragraphSpacing }}>{resume.summary}</p>
        </ResumeSection>
      )}

      {skills.length > 0 && (
        <ResumeSection title="Skills" settings={settings}>
          <p>{skills.join(' | ')}</p>
        </ResumeSection>
      )}

      {hasAny(resume.experience, 'company', 'role') && (
        <ResumeSection title="Experience" settings={settings}>
          {resume.experience.map((job, i) => (
            <div className="resume-item" key={i}>
              <strong>{job.role}{job.company ? `, ${job.company}` : ''}</strong>
              <div className="muted-line">{[job.location, job.startDate, job.endDate].filter(Boolean).join(' • ')}</div>
              <BulletList bullets={job.bullets} />
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.education, 'school', 'degree') && (
        <ResumeSection title="Education" settings={settings}>
          {resume.education.map((edu, i) => (
            <div className="resume-item" key={i}>
              <strong>{edu.school}</strong>
              <div className="muted-line">{[edu.degree, edu.location, edu.graduationDate].filter(Boolean).join(' • ')}</div>
            </div>
          ))}
        </ResumeSection>
      )}

      {hasAny(resume.certifications, 'name') && (
        <ResumeSection title="Certifications" settings={settings}>
          {resume.certifications.map((cert, i) => (
            <div className="resume-item" key={i}>
              <strong>{cert.name}</strong>
              <div className="muted-line">{[cert.issuer, cert.date, cert.expires].filter(Boolean).join(' • ')}</div>
            </div>
          ))}
        </ResumeSection>
      )}
    </div>
  )
}

function CoverLetterTemplate({ coverLetter: cl, settings }) {
  return (
    <div className="resume-page cover-letter-page" id="document-preview" style={{ lineHeight: settings.lineHeight }}>
      <div className="cover-header">
        <p>{cl.senderName}</p>
        <p>{cl.senderContact}</p>
        {cl.date && <p>{cl.date}</p>}
      </div>
      <div className="cover-header">
        {cl.recipientName && <p>{cl.recipientName}</p>}
        {cl.companyName  && <p>{cl.companyName}</p>}
        {cl.jobTitle     && <p>{cl.jobTitle}</p>}
      </div>
      {[cl.greeting, cl.opening, cl.body, cl.closing].map((para, i) => (
        <p key={i} style={{ marginBottom: settings.paragraphSpacing }}>{para}</p>
      ))}
      <p>{cl.signature}</p>
    </div>
  )
}

// ─── Template map — avoids useMemo returning a component reference ────────────

const RESUME_TEMPLATES = {
  classic: ClassicResumeTemplate,
  modern:  ModernResumeTemplate,
  minimal: MinimalResumeTemplate,
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [resume,       setResume]       = useState(loadState().resume)
  const [coverLetter,  setCoverLetter]  = useState(loadState().coverLetter)
  const [settings,     setSettings]     = useState(loadState().settings)
  const [openSections, setOpenSections] = useState(loadState().openSections)
  const [status,       setStatus]       = useState('Autosave enabled')
  const [importError,  setImportError]  = useState('')

  // Persist on every meaningful state change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ resume, coverLetter, settings, openSections }))
      setStatus('Saved locally in browser')
    } catch {
      setStatus('Could not save locally')
    }
  }, [resume, coverLetter, settings, openSections])

  // ── Updaters ──────────────────────────────────────────────────────────────

  const updatePersonal = useCallback((key, value) =>
    setResume((prev) => ({ ...prev, personal: { ...prev.personal, [key]: value } })), [])

  const updateCoverLetter = useCallback((key, value) =>
    setCoverLetter((prev) => ({ ...prev, [key]: value })), [])

  const updateSetting = useCallback((key, value) =>
    setSettings((prev) => ({ ...prev, [key]: value })), [])

  const updateArrayItem = useCallback((section, index, key, value) =>
    setResume((prev) => {
      const next = [...prev[section]]
      next[index] = { ...next[index], [key]: value }
      return { ...prev, [section]: next }
    }), [])

  const addItem = useCallback((section, factory) =>
    setResume((prev) => ({ ...prev, [section]: [...prev[section], factory()] })), [])

  const removeItem = useCallback((section, index) =>
    setResume((prev) => ({ ...prev, [section]: prev[section].filter((_, i) => i !== index) })), [])

  const toggleSection = useCallback((name) =>
    setOpenSections((prev) => ({ ...prev, [name]: !prev[name] })), [])

  const setAllSections = useCallback((isOpen) =>
    setOpenSections(Object.fromEntries(Object.keys(initialOpenSections).map((k) => [k, isOpen]))), [])

  // ── Actions ───────────────────────────────────────────────────────────────

  const exportPdf = async () => {
    const element = document.getElementById('document-preview')
    if (!element) return

    const canvas = await html2canvas(element, { scale: 2, useCORS: true, backgroundColor: '#ffffff' })
    const imgData = canvas.toDataURL('image/png')
    const pdf = new jsPDF('p', 'in', 'letter')

    const margin     = 0.25
    const pageWidth  = 8.5
    const pageHeight = 11
    const usableW    = pageWidth  - margin * 2
    const usableH    = pageHeight - margin * 2
    const imgH       = (canvas.height * usableW) / canvas.width

    let remaining = imgH
    let yOffset   = margin

    pdf.addImage(imgData, 'PNG', margin, yOffset, usableW, imgH, undefined, 'FAST')
    remaining -= usableH

    while (remaining > 0) {
      yOffset = margin - (imgH - remaining)
      pdf.addPage()
      pdf.addImage(imgData, 'PNG', margin, yOffset, usableW, imgH, undefined, 'FAST')
      remaining -= usableH
    }

    pdf.save(settings.documentType === 'resume' ? 'resume.pdf' : 'cover-letter.pdf')
  }

  const importData = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      if (parsed.resume || parsed.coverLetter || parsed.settings) {
        if (parsed.resume)        setResume((prev)       => ({ ...prev, ...parsed.resume }))
        if (parsed.coverLetter)   setCoverLetter((prev)  => ({ ...prev, ...parsed.coverLetter }))
        if (parsed.settings)      setSettings((prev)     => ({ ...prev, ...parsed.settings }))
        if (parsed.openSections)  setOpenSections((prev) => ({ ...prev, ...parsed.openSections }))
      } else {
        setResume((prev) => ({ ...prev, ...parsed }))
      }
      setImportError('')
      setStatus('Imported successfully')
    } catch {
      setImportError('Invalid JSON file. Import a valid exported JSON file.')
    }
  }

  // ── Derived values ────────────────────────────────────────────────────────

  const CurrentTemplate = settings.documentType === 'cover-letter'
    ? CoverLetterTemplate
    : (RESUME_TEMPLATES[settings.template] ?? ClassicResumeTemplate)

  const isResume = settings.documentType === 'resume'

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className={`app-shell theme-${settings.theme}`}>
      <aside className="editor-panel no-print">
        <div className="panel-header">
          <h1>Resume Editor Suite</h1>
          <p>Collapsible sections, templates, dark theme, certifications, and cover letters.</p>
        </div>

        <div className="toolbar toolbar-wrap">
          <button className="primary-btn"   type="button" onClick={exportPdf}>Export PDF</button>
          <button className="secondary-btn" type="button" onClick={() => window.print()}>Print</button>
          <button className="secondary-btn" type="button" onClick={() => exportJsonFile(isResume ? resume : coverLetter, isResume ? 'resume-data.json' : 'cover-letter-data.json')}>
            Export Current JSON
          </button>
          <button className="secondary-btn" type="button" onClick={() => exportJsonFile({ resume, coverLetter, settings, openSections }, 'resume-suite-data.json')}>
            Export Full Suite JSON
          </button>
          <label className="secondary-btn file-label">
            Import JSON
            <input type="file" accept="application/json" onChange={importData} />
          </label>
          <button className="secondary-btn" type="button" onClick={() => { isResume ? setResume(initialResume) : setCoverLetter(initialCoverLetter); setStatus('Current document reset') }}>
            Reset Current
          </button>
          <button className="secondary-btn" type="button" onClick={() => { localStorage.removeItem(STORAGE_KEY); setStatus('Local saved data cleared') }}>
            Clear Saved Data
          </button>
          <button className="secondary-btn" type="button" onClick={() => setAllSections(true)}>Expand All</button>
          <button className="secondary-btn" type="button" onClick={() => setAllSections(false)}>Collapse All</button>
        </div>

        <div className="status-row">
          <span>{status}</span>
          {importError && <span className="error-text">{importError}</span>}
        </div>

        <CollapsibleSection title="Document & Style Settings" isOpen={openSections.settings} onToggle={() => toggleSection('settings')}>
          <div className="grid two-col">
            <label className="field">
              <span>Document Type</span>
              <select value={settings.documentType} onChange={(e) => updateSetting('documentType', e.target.value)}>
                <option value="resume">Resume</option>
                <option value="cover-letter">Cover Letter</option>
              </select>
            </label>
            <label className="field">
              <span>Template</span>
              <select value={settings.template} onChange={(e) => updateSetting('template', e.target.value)} disabled={!isResume}>
                <option value="classic">Classic</option>
                <option value="modern">Modern</option>
                <option value="minimal">Minimal</option>
              </select>
            </label>
            <label className="field">
              <span>Theme</span>
              <select value={settings.theme} onChange={(e) => updateSetting('theme', e.target.value)}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <div className="field">
              <span>Template Notes</span>
              <div className="hint-box">Classic is balanced, Modern is more visual, Minimal is ATS-friendly.</div>
            </div>
            <RangeField label="Section Spacing"    min={8}   max={32} value={settings.sectionSpacing}    onChange={(e) => updateSetting('sectionSpacing',    Number(e.target.value))} />
            <RangeField label="Paragraph Spacing"  min={4}   max={24} value={settings.paragraphSpacing}  onChange={(e) => updateSetting('paragraphSpacing',  Number(e.target.value))} />
            <RangeField label="Line Height"        min={1.1} max={2}  step={0.05} value={settings.lineHeight} onChange={(e) => updateSetting('lineHeight', Number(e.target.value))} />
          </div>
        </CollapsibleSection>

        {isResume ? (
          <div className="editor-sections">
            <CollapsibleSection title="Personal Information" isOpen={openSections.personal} onToggle={() => toggleSection('personal')}>
              <div className="grid two-col">
                {[
                  ['Full Name',          'fullName'],
                  ['Professional Title', 'title'],
                  ['Email',              'email'],
                  ['Phone',              'phone'],
                  ['Location',           'location'],
                  ['LinkedIn',           'linkedin'],
                  ['Website',            'website'],
                ].map(([label, key]) => (
                  <Field key={key} label={label} value={resume.personal[key]} onChange={(e) => updatePersonal(key, e.target.value)} />
                ))}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Summary" isOpen={openSections.summary} onToggle={() => toggleSection('summary')}>
              <TextBlock label="Professional Summary" rows={5} value={resume.summary}
                onChange={(e) => setResume((prev) => ({ ...prev, summary: e.target.value }))} />
            </CollapsibleSection>

            <CollapsibleSection title="Skills" isOpen={openSections.skills} onToggle={() => toggleSection('skills')}>
              <TextBlock label="Skills (comma separated)" value={resume.skills.join(', ')}
                onChange={(e) => setResume((prev) => ({ ...prev, skills: e.target.value.split(',').map((s) => s.trim()) }))} />
            </CollapsibleSection>

            <CollapsibleSection title="Experience" isOpen={openSections.experience} onToggle={() => toggleSection('experience')} onAdd={() => addItem('experience', emptyExperience)}>
              <div className="stack">
                {resume.experience.map((job, i) => (
                  <div className="nested-card" key={i}>
                    <div className="nested-card-actions">
                      <button className="icon-btn danger" type="button" onClick={() => removeItem('experience', i)}>Remove</button>
                    </div>
                    <div className="grid two-col">
                      {[['Role', 'role'], ['Company', 'company'], ['Location', 'location'], ['Start Date', 'startDate'], ['End Date', 'endDate']].map(([label, key]) => (
                        <Field key={key} label={label} value={job[key]} onChange={(e) => updateArrayItem('experience', i, key, e.target.value)} />
                      ))}
                    </div>
                    <div className="field">
                      <span>Bullet Points</span>
                      <BulletEditor bullets={job.bullets} onChange={(bullets) => updateArrayItem('experience', i, 'bullets', bullets)} />
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Projects" isOpen={openSections.projects} onToggle={() => toggleSection('projects')} onAdd={() => addItem('projects', emptyProject)}>
              <div className="stack">
                {resume.projects.map((proj, i) => (
                  <div className="nested-card" key={i}>
                    <div className="nested-card-actions">
                      <button className="icon-btn danger" type="button" onClick={() => removeItem('projects', i)}>Remove</button>
                    </div>
                    <div className="grid two-col">
                      <Field label="Project Name" value={proj.name} onChange={(e) => updateArrayItem('projects', i, 'name', e.target.value)} />
                      <Field label="Tech Stack"   value={proj.tech} onChange={(e) => updateArrayItem('projects', i, 'tech', e.target.value)} />
                    </div>
                    <div className="field">
                      <span>Bullet Points</span>
                      <BulletEditor bullets={proj.bullets} onChange={(bullets) => updateArrayItem('projects', i, 'bullets', bullets)} />
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Education" isOpen={openSections.education} onToggle={() => toggleSection('education')} onAdd={() => addItem('education', emptyEducation)}>
              <div className="stack">
                {resume.education.map((edu, i) => (
                  <div className="nested-card" key={i}>
                    <div className="nested-card-actions">
                      <button className="icon-btn danger" type="button" onClick={() => removeItem('education', i)}>Remove</button>
                    </div>
                    <div className="grid two-col">
                      {[['School', 'school'], ['Degree / Program', 'degree'], ['Location', 'location'], ['Graduation Date', 'graduationDate']].map(([label, key]) => (
                        <Field key={key} label={label} value={edu[key]} onChange={(e) => updateArrayItem('education', i, key, e.target.value)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Certifications" isOpen={openSections.certifications} onToggle={() => toggleSection('certifications')} onAdd={() => addItem('certifications', emptyCertification)}>
              <div className="stack">
                {resume.certifications.map((cert, i) => (
                  <div className="nested-card" key={i}>
                    <div className="nested-card-actions">
                      <button className="icon-btn danger" type="button" onClick={() => removeItem('certifications', i)}>Remove</button>
                    </div>
                    <div className="grid two-col">
                      {[['Certification Name', 'name'], ['Issuer', 'issuer'], ['Date Earned', 'date'], ['Expiration', 'expires']].map(([label, key]) => (
                        <Field key={key} label={label} value={cert[key]} onChange={(e) => updateArrayItem('certifications', i, key, e.target.value)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          </div>
        ) : (
          <div className="editor-sections">
            <CollapsibleSection title="Cover Letter" isOpen={openSections.coverLetter} onToggle={() => toggleSection('coverLetter')}>
              <div className="grid two-col">
                {[
                  ['Sender Name',    'senderName'],
                  ['Sender Contact', 'senderContact'],
                  ['Date',           'date'],
                  ['Recipient Name', 'recipientName'],
                  ['Company Name',   'companyName'],
                  ['Job Title',      'jobTitle'],
                  ['Greeting',       'greeting'],
                  ['Signature',      'signature'],
                ].map(([label, key]) => (
                  <Field key={key} label={label} value={coverLetter[key]} onChange={(e) => updateCoverLetter(key, e.target.value)} />
                ))}
              </div>
              <TextBlock label="Opening Paragraph" rows={5} value={coverLetter.opening} onChange={(e) => updateCoverLetter('opening', e.target.value)} />
              <TextBlock label="Body Paragraph"    rows={8} value={coverLetter.body}    onChange={(e) => updateCoverLetter('body',    e.target.value)} />
              <TextBlock label="Closing Paragraph" rows={5} value={coverLetter.closing} onChange={(e) => updateCoverLetter('closing', e.target.value)} />
            </CollapsibleSection>
          </div>
        )}
      </aside>

      <main className="preview-panel">
        <CurrentTemplate resume={resume} coverLetter={coverLetter} settings={settings} />
      </main>
    </div>
  )
}
