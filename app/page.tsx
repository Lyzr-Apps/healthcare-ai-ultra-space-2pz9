'use client'

import React, { useState, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import parseLLMJson from '@/lib/jsonParser'
import { copyToClipboard } from '@/lib/clipboard'
import { FiCopy, FiCheck, FiRefreshCw, FiEdit3, FiSave, FiInfo, FiFileText, FiMessageCircle, FiThumbsUp, FiShare2 } from 'react-icons/fi'
import { HiOutlineSparkles } from 'react-icons/hi'
import { FaLinkedin } from 'react-icons/fa'

// ========================
// Constants
// ========================
const AGENT_ID = '699c540d3aff77bf1a4ebc33'

const TONES = ['Thought Leadership', 'Inspirational', 'Conversational', 'Formal'] as const
const LENGTHS = [
  { label: 'Short', desc: '~100 words' },
  { label: 'Medium', desc: '~200 words' },
  { label: 'Long', desc: '~300 words' },
] as const
const CAPABILITIES = [
  'Digital health records',
  'AI insights',
  'Interoperability',
  'Patient empowerment',
  'Provider partnerships',
  'Compliance',
] as const

// ========================
// Interfaces
// ========================
interface PostData {
  post_content: string
  hashtags: string[]
  word_count: number
  tone_used: string
}

// ========================
// Sample Data
// ========================
const SAMPLE_POST: PostData = {
  post_content: `Just wrapped up an incredible experience at #AISummit at Bharat Mandapam, Delhi!\n\nAs COO of MyDigiRecords, I had the privilege of engaging with some of the brightest minds in healthcare technology. The conversations around patient data management and interoperability were nothing short of transformative.\n\nHere are my key takeaways:\n\n1. Digital health records are no longer a luxury -- they are the backbone of modern healthcare delivery.\n2. AI-powered insights are enabling clinicians to make faster, more accurate decisions at the point of care.\n3. True interoperability means patients own their data and can seamlessly share it across providers.\n\nAt MyDigiRecords, we are building the infrastructure that makes this vision a reality. Our platform bridges the gap between providers, empowers patients, and ensures regulatory compliance every step of the way.\n\nThe future of healthcare is connected, intelligent, and patient-first. And we are just getting started.\n\nLet us connect if you are working on similar challenges. Together, we can accelerate the digital health revolution.`,
  hashtags: ['#AISummit', '#DigitalHealth', '#HealthcareAI', '#Interoperability', '#PatientEmpowerment', '#MyDigiRecords', '#HealthTech'],
  word_count: 168,
  tone_used: 'Thought Leadership',
}

// ========================
// ErrorBoundary
// ========================
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ========================
// Markdown Renderer
// ========================
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ========================
// Helper: Parse Agent Response
// ========================
function parseAgentResponse(result: any): PostData | null {
  if (!result?.success) return null

  const rawResult = result?.response?.result
  let parsed: any = rawResult

  if (typeof rawResult === 'string') {
    parsed = parseLLMJson(rawResult)
  } else if (rawResult && typeof rawResult === 'object') {
    if (rawResult.post_content) {
      parsed = rawResult
    } else if (rawResult.text) {
      parsed = parseLLMJson(rawResult.text)
    } else if (rawResult.response) {
      parsed = typeof rawResult.response === 'string' ? parseLLMJson(rawResult.response) : rawResult.response
    }
  }

  if (!parsed || typeof parsed !== 'object') return null

  return {
    post_content: parsed?.post_content || '',
    hashtags: Array.isArray(parsed?.hashtags) ? parsed.hashtags : [],
    word_count: typeof parsed?.word_count === 'number' ? parsed.word_count : 0,
    tone_used: parsed?.tone_used || '',
  }
}

// ========================
// Sub-Components
// ========================

function PillToggle({ options, selected, onSelect }: { options: readonly { label: string; desc?: string }[] | readonly string[]; selected: string; onSelect: (val: string) => void }) {
  const items = options.map((o) => (typeof o === 'string' ? { label: o, desc: undefined } : o))
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const isActive = selected === item.label
        return (
          <button
            key={item.label}
            onClick={() => onSelect(item.label)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 border ${isActive ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-secondary text-secondary-foreground border-border hover:bg-muted'}`}
          >
            {item.label}
            {item.desc ? <span className="ml-1 opacity-70 text-xs">({item.desc})</span> : null}
          </button>
        )
      })}
    </div>
  )
}

function CapabilityChips({ capabilities, selected, onToggle }: { capabilities: readonly string[]; selected: string[]; onToggle: (cap: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {capabilities.map((cap) => {
        const isChecked = selected.includes(cap)
        return (
          <button
            key={cap}
            onClick={() => onToggle(cap)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 border ${isChecked ? 'bg-primary/10 text-primary border-primary/50' : 'bg-muted text-muted-foreground border-transparent hover:bg-secondary'}`}
          >
            {isChecked && <span className="mr-1">&#10003;</span>}
            {cap}
          </button>
        )
      })}
    </div>
  )
}

function SkeletonLoader() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-muted" />
        <div className="space-y-2 flex-1">
          <div className="h-4 bg-muted rounded w-32" />
          <div className="h-3 bg-muted rounded w-44" />
        </div>
      </div>
      <div className="space-y-2 mt-4">
        <div className="h-3 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-5/6" />
        <div className="h-3 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-4/5" />
        <div className="h-3 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-3/4" />
      </div>
      <div className="flex gap-2 mt-3">
        <div className="h-5 bg-muted rounded-full w-20" />
        <div className="h-5 bg-muted rounded-full w-24" />
        <div className="h-5 bg-muted rounded-full w-16" />
      </div>
    </div>
  )
}

function LinkedInPostCard({
  postData,
  isEditing,
  editedContent,
  onEditContent,
  onSaveEdit,
  onCancelEdit,
}: {
  postData: PostData
  isEditing: boolean
  editedContent: string
  onEditContent: (val: string) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
}) {
  const hashtags = Array.isArray(postData?.hashtags) ? postData.hashtags : []
  const postContent = postData?.post_content || ''
  const wordCount = postData?.word_count || 0
  const toneUsed = postData?.tone_used || ''

  return (
    <div className="space-y-4">
      {/* Profile Header */}
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg flex-shrink-0">
          VA
        </div>
        <div>
          <p className="font-semibold text-foreground text-sm">Viren Aggarwal</p>
          <p className="text-xs text-muted-foreground">COO at MyDigiRecords</p>
          <p className="text-xs text-muted-foreground mt-0.5">Just now</p>
        </div>
      </div>

      {/* Post Body */}
      {isEditing ? (
        <div className="space-y-3">
          <textarea
            value={editedContent}
            onChange={(e) => onEditContent(e.target.value)}
            className="w-full min-h-[250px] p-3 rounded-lg border border-border bg-background text-foreground text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex gap-2">
            <button
              onClick={onSaveEdit}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-all"
            >
              <FiSave className="w-3.5 h-3.5" />
              Save Edits
            </button>
            <button
              onClick={onCancelEdit}
              className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:bg-muted transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
          {postContent}
        </div>
      )}

      {/* Hashtags */}
      {hashtags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {hashtags.map((tag, idx) => (
            <span
              key={idx}
              className="text-xs font-medium text-primary hover:underline cursor-default"
            >
              {tag.startsWith('#') ? tag : `#${tag}`}
            </span>
          ))}
        </div>
      )}

      {/* Meta Info */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1 border-t border-border">
        <span className="flex items-center gap-1">
          <FiFileText className="w-3 h-3" />
          {wordCount} words
        </span>
        {toneUsed && (
          <span className="flex items-center gap-1">
            <FiMessageCircle className="w-3 h-3" />
            {toneUsed}
          </span>
        )}
      </div>

      {/* Engagement Bar (visual only) */}
      <div className="flex items-center justify-around pt-2 border-t border-border">
        <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-muted-foreground hover:bg-muted transition-all text-xs font-medium cursor-default">
          <FiThumbsUp className="w-4 h-4" />
          Like
        </button>
        <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-muted-foreground hover:bg-muted transition-all text-xs font-medium cursor-default">
          <FiMessageCircle className="w-4 h-4" />
          Comment
        </button>
        <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-muted-foreground hover:bg-muted transition-all text-xs font-medium cursor-default">
          <FiShare2 className="w-4 h-4" />
          Share
        </button>
      </div>
    </div>
  )
}

function AgentStatusBar({ isActive }: { isActive: boolean }) {
  return (
    <div className="backdrop-blur-[16px] bg-white/60 border border-white/20 rounded-[0.875rem] p-4 shadow-md">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40'}`} />
            <span className="text-xs font-medium text-foreground">LinkedIn Post Writer Agent</span>
          </div>
        </div>
        <span className="text-[10px] text-muted-foreground font-mono">ID: {AGENT_ID.slice(0, 8)}...</span>
      </div>
      <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
        Generates professional LinkedIn posts with customizable tone, length, and emphasis areas.
      </p>
    </div>
  )
}

// ========================
// Main Page Component
// ========================
export default function Page() {
  // Form state
  const [selectedTone, setSelectedTone] = useState<string>('Thought Leadership')
  const [selectedLength, setSelectedLength] = useState<string>('Medium')
  const [selectedCapabilities, setSelectedCapabilities] = useState<string[]>([...CAPABILITIES])

  // Output state
  const [postData, setPostData] = useState<PostData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Action state
  const [copied, setCopied] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editedContent, setEditedContent] = useState('')

  // Sample data toggle
  const [showSample, setShowSample] = useState(false)

  // Current params ref for regenerate
  const lastParamsRef = useRef({ tone: 'Thought Leadership', length: 'Medium', caps: [...CAPABILITIES] as string[] })

  const toggleCapability = useCallback((cap: string) => {
    setSelectedCapabilities((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]
    )
  }, [])

  const buildMessage = useCallback((tone: string, length: string, caps: string[]) => {
    return `Generate a LinkedIn post with the following parameters:
- Tone: ${tone}
- Length: ${length}
- Capabilities to emphasize: ${caps.join(', ')}

Context:
- Author: Viren Aggarwal, COO, MyDigiRecords
- Event: AISummit at Bharat Mandapam, Delhi
- Focus: Patient data management & interoperability
- Company capabilities: Digital health records, AI-powered insights, Interoperability, Patient empowerment, Provider partnerships, Regulatory compliance`
  }, [])

  const handleGenerate = useCallback(async () => {
    setLoading(true)
    setError(null)
    setIsEditing(false)
    setPostData(null)
    setActiveAgentId(AGENT_ID)
    setShowSample(false)

    lastParamsRef.current = { tone: selectedTone, length: selectedLength, caps: [...selectedCapabilities] }
    const message = buildMessage(selectedTone, selectedLength, selectedCapabilities)

    try {
      const result = await callAIAgent(message, AGENT_ID)
      const parsed = parseAgentResponse(result)

      if (parsed && parsed.post_content) {
        setPostData(parsed)
        setEditedContent(parsed.post_content)
      } else {
        setError(result?.error || result?.response?.message || 'Failed to generate post. The agent did not return valid content. Please try again.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [selectedTone, selectedLength, selectedCapabilities, buildMessage])

  const handleRegenerate = useCallback(async () => {
    const { tone, length, caps } = lastParamsRef.current
    setLoading(true)
    setError(null)
    setIsEditing(false)
    setPostData(null)
    setActiveAgentId(AGENT_ID)
    setShowSample(false)

    const message = buildMessage(tone, length, caps)

    try {
      const result = await callAIAgent(message, AGENT_ID)
      const parsed = parseAgentResponse(result)

      if (parsed && parsed.post_content) {
        setPostData(parsed)
        setEditedContent(parsed.post_content)
      } else {
        setError(result?.error || result?.response?.message || 'Failed to regenerate post. Please try again.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [buildMessage])

  const handleCopy = useCallback(async () => {
    const content = postData?.post_content || ''
    const hashtags = Array.isArray(postData?.hashtags) ? postData.hashtags : []
    const fullText = content + (hashtags.length > 0 ? '\n\n' + hashtags.join(' ') : '')
    const success = await copyToClipboard(fullText)
    if (success) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }, [postData])

  const handleSaveEdit = useCallback(() => {
    if (postData) {
      setPostData({ ...postData, post_content: editedContent })
    }
    setIsEditing(false)
  }, [postData, editedContent])

  const handleCancelEdit = useCallback(() => {
    setEditedContent(postData?.post_content || '')
    setIsEditing(false)
  }, [postData])

  const handleToggleSample = useCallback((checked: boolean) => {
    setShowSample(checked)
    if (checked) {
      setPostData(SAMPLE_POST)
      setEditedContent(SAMPLE_POST.post_content)
      setError(null)
      setIsEditing(false)
    } else {
      setPostData(null)
      setEditedContent('')
      setError(null)
      setIsEditing(false)
    }
  }, [])

  const displayPost = postData

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gradient-to-br from-[hsl(160,40%,94%)] via-[hsl(180,35%,93%)] to-[hsl(140,40%,94%)]">
        {/* Header */}
        <header className="sticky top-0 z-10 backdrop-blur-[16px] bg-white/60 border-b border-white/20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[0.875rem] bg-primary flex items-center justify-center">
                <FaLinkedin className="w-5 h-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="font-serif text-lg font-bold text-foreground tracking-tight leading-tight">MyDigiRecords</h1>
                <p className="text-xs text-muted-foreground">AI Healthcare Post Generator</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground mr-1">Sample Data</span>
              <button
                role="switch"
                aria-checked={showSample}
                onClick={() => handleToggleSample(!showSample)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 ${showSample ? 'bg-primary' : 'bg-muted'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${showSample ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10">
          <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
            {/* Left Panel - Controls (40%) */}
            <div className="w-full lg:w-[40%] space-y-5">
              {/* Context Summary Card */}
              <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-[0.875rem] p-5 shadow-md">
                <div className="flex items-center gap-2 mb-4">
                  <FiInfo className="w-4 h-4 text-primary" />
                  <h2 className="font-serif text-sm font-bold text-foreground">Context Summary</h2>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Author</span>
                    <span className="font-medium text-foreground">Viren Aggarwal</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Role</span>
                    <span className="font-medium text-foreground">COO, MyDigiRecords</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Event</span>
                    <span className="font-medium text-foreground">AISummit, Delhi</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Venue</span>
                    <span className="font-medium text-foreground">Bharat Mandapam</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs block mb-2">Focus Areas</span>
                    <div className="flex flex-wrap gap-1.5">
                      {['Patient Data Mgmt', 'Interoperability', 'Healthcare AI'].map((tag) => (
                        <span key={tag} className="px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-medium">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tone Selector */}
              <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-[0.875rem] p-5 shadow-md">
                <h3 className="text-sm font-bold text-foreground mb-3 font-serif">Tone</h3>
                <PillToggle
                  options={TONES}
                  selected={selectedTone}
                  onSelect={setSelectedTone}
                />
              </div>

              {/* Post Length Selector */}
              <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-[0.875rem] p-5 shadow-md">
                <h3 className="text-sm font-bold text-foreground mb-3 font-serif">Post Length</h3>
                <PillToggle
                  options={LENGTHS}
                  selected={selectedLength}
                  onSelect={setSelectedLength}
                />
              </div>

              {/* Emphasis Capabilities */}
              <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-[0.875rem] p-5 shadow-md">
                <h3 className="text-sm font-bold text-foreground mb-3 font-serif">Emphasis Areas</h3>
                <CapabilityChips
                  capabilities={CAPABILITIES}
                  selected={selectedCapabilities}
                  onToggle={toggleCapability}
                />
              </div>

              {/* Generate Button */}
              <button
                onClick={handleGenerate}
                disabled={loading || selectedCapabilities.length === 0}
                className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-[0.875rem] bg-primary text-primary-foreground font-semibold text-sm shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.01] active:scale-[0.99]"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Generating...
                  </>
                ) : (
                  <>
                    <HiOutlineSparkles className="w-5 h-5" />
                    Generate Post
                  </>
                )}
              </button>
            </div>

            {/* Right Panel - Preview (60%) */}
            <div className="w-full lg:w-[60%] space-y-5">
              {/* Preview Card */}
              <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-[0.875rem] shadow-md overflow-hidden">
                {/* Card Header */}
                <div className="px-5 py-3 border-b border-border/40 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FaLinkedin className="w-4 h-4 text-[#0A66C2]" />
                    <span className="text-sm font-semibold text-foreground">Post Preview</span>
                  </div>
                  {displayPost && !loading && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={handleCopy}
                        className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
                        title="Copy post"
                      >
                        {copied ? <FiCheck className="w-4 h-4 text-green-600" /> : <FiCopy className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={handleRegenerate}
                        className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
                        title="Regenerate"
                        disabled={loading}
                      >
                        <FiRefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        onClick={() => {
                          if (isEditing) {
                            handleCancelEdit()
                          } else {
                            setEditedContent(displayPost?.post_content || '')
                            setIsEditing(true)
                          }
                        }}
                        className={`p-2 rounded-lg transition-all ${isEditing ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                        title={isEditing ? 'Cancel editing' : 'Edit post'}
                      >
                        <FiEdit3 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-5">
                  {loading ? (
                    <SkeletonLoader />
                  ) : error ? (
                    <div className="text-center py-12 space-y-4">
                      <div className="w-14 h-14 mx-auto rounded-full bg-destructive/10 flex items-center justify-center">
                        <FiInfo className="w-6 h-6 text-destructive" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-destructive mb-1">Generation Failed</p>
                        <p className="text-xs text-muted-foreground max-w-sm mx-auto">{error}</p>
                      </div>
                      <button
                        onClick={handleGenerate}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-all"
                      >
                        <FiRefreshCw className="w-3.5 h-3.5" />
                        Try Again
                      </button>
                    </div>
                  ) : displayPost ? (
                    <LinkedInPostCard
                      postData={displayPost}
                      isEditing={isEditing}
                      editedContent={editedContent}
                      onEditContent={setEditedContent}
                      onSaveEdit={handleSaveEdit}
                      onCancelEdit={handleCancelEdit}
                    />
                  ) : (
                    <div className="text-center py-16 space-y-4">
                      <div className="w-16 h-16 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
                        <FaLinkedin className="w-8 h-8 text-primary/60" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground mb-1">Your LinkedIn post will appear here</p>
                        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                          Configure your preferences on the left and click Generate to create a professional healthcare-focused LinkedIn post.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Copy Confirmation */}
                {copied && (
                  <div className="px-5 pb-3">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-50 border border-green-200 text-green-700 text-xs font-medium">
                      <FiCheck className="w-3.5 h-3.5" />
                      Post copied to clipboard
                    </div>
                  </div>
                )}
              </div>

              {/* Agent Status */}
              <AgentStatusBar isActive={!!activeAgentId} />
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
