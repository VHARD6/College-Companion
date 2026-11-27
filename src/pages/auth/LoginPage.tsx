import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { normalizeEmail, validateEmail, validatePassword } from '../../lib/authUtils'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import {
  GraduationCap,
  Briefcase,
  Sparkles,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  UserPlus,
  Hash,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  LogOut,
  ArrowRight,
} from 'lucide-react'
import toast from 'react-hot-toast'

type PortalRole = 'student' | 'staff'
type AuthMode = 'signin' | 'register' | 'forgot' | 'verify'

export default function LoginPage() {
  const {
    signInForPortal,
    signUp,
    resetPassword,
    resendVerification,
    signOut,
    refreshProfile,
    profile,
    profileError,
    user,
    loading,
    isProfilePending,
    configError,
  } = useAuth()
  const navigate = useNavigate()

  // Navigation & state
  const [portal, setPortal] = useState<PortalRole>('student')
  const [mode, setMode] = useState<AuthMode>('signin')

  // Form inputs
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [name, setName] = useState('')
  const [rollNo, setRollNo] = useState('')

  // UI state
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [suggestedPortal, setSuggestedPortal] = useState<PortalRole | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [checkingProfile, setCheckingProfile] = useState(false)
  const [registeredEmail, setRegisteredEmail] = useState('')
  const [forgotSent, setForgotSent] = useState(false)

  // Redirect if already authenticated with active profile and not in submission flow
  useEffect(() => {
    if (!loading && profile && !submitting) {
      const dest = {
        student: '/student',
        professor: '/professor',
        admin: '/admin',
      }[profile.role]
      navigate(dest, { replace: true })
    }
  }, [loading, profile, submitting, navigate])

  const isStudent = portal === 'student'

  // Configure native status bar to match the warm off-white minimalist theme
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    StatusBar.setStyle({ style: Style.Light }).catch(() => {})
    StatusBar.setBackgroundColor({ color: '#f4f5f0' }).catch(() => {})
  }, [portal])

  // Clear errors and mismatch flags when switching portal or mode
  const handlePortalChange = (newPortal: PortalRole) => {
    setPortal(newPortal)
    setMode('signin')
    setError(null)
    setSuggestedPortal(null)
  }

  const handleModeChange = (newMode: AuthMode) => {
    setMode(newMode)
    setError(null)
    setSuggestedPortal(null)
  }

  // Handle Sign In with strict Portal Role Enforcement
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuggestedPortal(null)

    const cleanEmail = normalizeEmail(email)
    const emailCheck = validateEmail(cleanEmail)
    if (!emailCheck.isValid) {
      setError(emailCheck.error || 'Please enter a valid email address.')
      return
    }

    const passCheck = validatePassword(password)
    if (!passCheck.isValid) {
      setError(passCheck.error || 'Please enter your password.')
      return
    }

    setSubmitting(true)
    try {
      const res = await signInForPortal(cleanEmail, password, portal)
      toast.success(
        isStudent ? 'Signed in! Opening student portal...' : 'Signed in! Opening staff portal...'
      )
      navigate(res.redirectPath, { replace: true })
    } catch (err: any) {
      const errMsg = err?.message || 'Authentication failed. Please verify your details.'
      setError(errMsg)
      if (err?.suggestedPortal) {
        setSuggestedPortal(err.suggestedPortal as PortalRole)
      } else {
        setSuggestedPortal(null)
      }
    } finally {
      setSubmitting(false)
    }
  }

  // Handle Student Registration (Student Portal only)
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuggestedPortal(null)

    const cleanName = name.trim()
    const cleanEmail = normalizeEmail(email)
    const cleanRollNo = rollNo.trim()

    if (!cleanName) {
      setError('Please enter your full name.')
      return
    }

    const emailCheck = validateEmail(cleanEmail)
    if (!emailCheck.isValid) {
      setError(emailCheck.error || 'Please enter a valid email address (e.g. name@gmail.com).')
      return
    }

    const passCheck = validatePassword(password)
    if (!passCheck.isValid) {
      setError(passCheck.error || 'Password must be at least 6 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-check.')
      return
    }

    setSubmitting(true)
    try {
      const res = await signUp(cleanEmail, password, {
        name: cleanName,
        rollNo: cleanRollNo || undefined,
      })

      if (res?.data?.session) {
        toast.success('Registration successful! Welcome to College Companion.')
      } else if (res?.data?.user) {
        setRegisteredEmail(cleanEmail)
        setMode('verify')
        toast.success('Account created! Please verify your email.')
      }
    } catch (err: any) {
      setError(err?.message || 'Registration failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Handle Forgot Password Request
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuggestedPortal(null)

    const cleanEmail = normalizeEmail(email)
    const emailCheck = validateEmail(cleanEmail)
    if (!emailCheck.isValid) {
      setError(emailCheck.error || 'Please enter a valid email address.')
      return
    }

    setSubmitting(true)
    try {
      await resetPassword(cleanEmail)
      setForgotSent(true)
      toast.success('Password reset instructions sent to your email.')
    } catch (err: any) {
      setError(err?.message || 'Unable to send reset email. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Handle Resend Verification
  const handleResendVerification = async () => {
    if (!registeredEmail) return
    setResending(true)
    try {
      await resendVerification(registeredEmail)
      toast.success('Verification email sent again. Check your inbox & spam folder.')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to resend verification email.')
    } finally {
      setResending(false)
    }
  }

  // Handle Profile Recheck
  const handleCheckProfile = async () => {
    setCheckingProfile(true)
    try {
      await refreshProfile()
    } finally {
      setCheckingProfile(false)
    }
  }

  return (
    <div
      className="min-h-screen min-h-[100dvh] relative bg-[#f4f5f0] text-[#142417] flex flex-col justify-center items-center p-4 selection:bg-[#8de459]/40 overflow-hidden"
      style={{
        paddingTop: 'calc(1.5rem + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'calc(1rem + env(safe-area-inset-left, 0px))',
        paddingRight: 'calc(1rem + env(safe-area-inset-right, 0px))',
      }}
    >
      {/* Background Decorative Rings/Curves inspired by Pinterest reference */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <svg
          className="absolute -top-32 -left-32 w-[160%] max-w-none h-[140%] text-[#e2e7dc]/60"
          viewBox="0 0 1000 1000"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="200" cy="200" r="280" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="200" cy="200" r="420" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="200" cy="200" r="580" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="200" cy="200" r="760" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="200" cy="200" r="960" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </div>

      <div className="relative w-full max-w-md bg-white rounded-[32px] p-6 sm:p-8 border border-[#e9ede4] shadow-[0_20px_50px_rgba(20,40,20,0.06)] transition-all">
        {/* Supabase Missing Configuration Banner */}
        {configError && (
          <div className="mb-6 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-800">
            <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900">Configuration Notice</p>
              <p>{configError}</p>
            </div>
          </div>
        )}

        {/* Portal Switcher (Student vs Faculty & Staff) */}
        <div className="bg-[#edf2e9] p-1.5 rounded-full flex items-center mb-6 border border-[#e2e8dd]">
          <button
            type="button"
            onClick={() => handlePortalChange('student')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 ${
              isStudent
                ? 'bg-[#16331c] text-white shadow-sm'
                : 'text-[#5d6a59] hover:text-[#16331c]'
            }`}
          >
            <GraduationCap size={16} className={isStudent ? 'text-[#8de459]' : ''} />
            <span>Student Portal</span>
          </button>
          <button
            type="button"
            onClick={() => handlePortalChange('staff')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 ${
              !isStudent
                ? 'bg-[#16331c] text-white shadow-sm'
                : 'text-[#5d6a59] hover:text-[#16331c]'
            }`}
          >
            <Briefcase size={16} className={!isStudent ? 'text-[#8de459]' : ''} />
            <span>Faculty &amp; Staff</span>
          </button>
        </div>

        {/* Student Mode Switcher (Sign In vs Create Account) */}
        {isStudent && mode !== 'verify' && mode !== 'forgot' && (
          <div className="flex bg-[#f4f7f1] p-1 rounded-2xl mb-6 border border-[#e5ece1]">
            <button
              type="button"
              onClick={() => handleModeChange('signin')}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold text-center rounded-xl transition-all duration-200 ${
                mode === 'signin'
                  ? 'bg-white text-[#16331c] shadow-xs'
                  : 'text-[#6e7b6b] hover:text-[#16331c]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('register')}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold text-center rounded-xl transition-all duration-200 ${
                mode === 'register'
                  ? 'bg-white text-[#16331c] shadow-xs'
                  : 'text-[#6e7b6b] hover:text-[#16331c]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {/* Hero Branding / Header */}
        <div className="flex flex-col items-center mb-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#16331c] text-white flex items-center justify-center mb-3 shadow-sm relative">
            {isStudent ? (
              mode === 'register' ? (
                <UserPlus size={28} className="text-[#8de459]" />
              ) : (
                <GraduationCap size={28} className="text-[#8de459]" />
              )
            ) : (
              <Briefcase size={28} className="text-[#8de459]" />
            )}
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-[#8de459] rounded-full border-2 border-white" />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#142417]">
            {isStudent
              ? mode === 'register'
                ? 'Create Account'
                : 'Student Login'
              : 'Faculty Sign In'}
          </h1>

          <p className="text-xs text-[#6e7b6b] mt-1 max-w-xs leading-relaxed">
            {isStudent
              ? mode === 'register'
                ? 'Register your profile for attendance tracking'
                : 'Sign in to access your attendance and academic timetable'
              : 'Official faculty attendance & session management'}
          </p>

          {/* Accent Feature Badge */}
          {isStudent && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 bg-[#edf5ea] border border-[#dce8d8] rounded-full text-[11px] text-[#1c3a22] font-medium">
              <Sparkles size={12} className="text-[#2b6637]" />
              <span>Personal &amp; college Gmail supported</span>
            </div>
          )}

          {!isStudent && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 bg-[#edf5ea] border border-[#dce8d8] rounded-full text-[11px] text-[#1c3a22] font-medium">
              <ShieldCheck size={12} className="text-[#2b6637]" />
              <span>Restricted Access &bull; Institutional Accounts Only</span>
            </div>
          )}
        </div>

        {/* ─── DATABASE VERIFICATION ERROR SCREEN ─── */}
        {user && !profile && !loading && profileError && profileError !== 'Profile record not found.' && (
          <div className="text-center py-4 space-y-4">
            <div className="w-14 h-14 bg-red-100 text-red-700 rounded-2xl flex items-center justify-center mx-auto">
              <AlertCircle size={28} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#142417]">Database Verification Issue</h2>
              <p className="text-xs text-[#6e7b6b] mt-1">
                Signed in as <span className="font-semibold">{user.email}</span>
              </p>
            </div>
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-800 text-left space-y-1.5 leading-relaxed">
              <p>{profileError}</p>
              <p className="text-[11px] text-red-700">
                <strong>For Administrators:</strong> If infinite recursion occurred, please run migration <code className="bg-red-100 px-1 py-0.5 rounded">007_fix_rls_recursion_and_profile_verification.sql</code> in the Supabase SQL Editor.
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={checkingProfile}
                onClick={handleCheckProfile}
                className="w-full py-3 px-6 rounded-full bg-[#16331c] hover:bg-[#1f4527] text-white font-semibold text-sm shadow-sm transition-all active:scale-[0.99] flex items-center justify-center gap-2"
              >
                <RefreshCw size={16} className={checkingProfile ? 'animate-spin' : ''} />
                <span>Retry Verification</span>
              </button>
              <button
                type="button"
                onClick={signOut}
                className="w-full py-3 px-6 rounded-full bg-[#edf2e9] hover:bg-[#e4ebd0] text-[#16331c] font-semibold text-xs transition-colors flex items-center justify-center gap-2"
              >
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}

        {/* ─── PENDING PROFILE RECONCILIATION SCREEN ─── */}
        {isProfilePending && user && (
          <div className="text-center py-4 space-y-4">
            <div className="w-14 h-14 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto">
              <AlertCircle size={28} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#142417]">Profile Initializing</h2>
              <p className="text-xs text-[#6e7b6b] mt-1">
                Signed in as <span className="font-semibold">{user.email}</span>
              </p>
            </div>
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800 text-left space-y-1.5 leading-relaxed">
              <p>Your authentication succeeded, but your user profile has not been initialized in the database yet.</p>
              <p className="text-[11px] text-amber-700">
                <strong>For Administrators:</strong> Please ensure migration <code className="bg-amber-100 px-1 py-0.5 rounded">007_fix_rls_recursion_and_profile_verification.sql</code> has been run in the Supabase SQL Editor.
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={checkingProfile}
                onClick={handleCheckProfile}
                className="w-full py-3 px-6 rounded-full bg-[#16331c] hover:bg-[#1f4527] text-white font-semibold text-sm shadow-sm transition-all active:scale-[0.99] flex items-center justify-center gap-2"
              >
                <RefreshCw size={16} className={checkingProfile ? 'animate-spin' : ''} />
                <span>Retry Profile Check</span>
              </button>
              <button
                type="button"
                onClick={signOut}
                className="w-full py-3 px-6 rounded-full bg-[#edf2e9] hover:bg-[#e4ebd0] text-[#16331c] font-semibold text-xs transition-colors flex items-center justify-center gap-2"
              >
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}

        {/* If not pending profile and no active user database error, show normal portal flows */}
        {(!user || profile) && (
          <>
            {/* ─── ROLE MISMATCH / ERROR BANNER WITH QUICK SWITCH ACTION ─── */}
            {error && (
              <div className="mb-4 p-3.5 rounded-2xl border border-red-200/80 bg-red-50/80 text-xs text-red-800 space-y-2.5 transition-all text-left">
                <div className="flex items-start gap-2">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" />
                  <div className="leading-relaxed">
                    <p className="font-semibold">{error}</p>
                  </div>
                </div>

                {/* Actionable Switch Button when Role Mismatch is detected */}
                {suggestedPortal && (
                  <button
                    type="button"
                    onClick={() => handlePortalChange(suggestedPortal)}
                    className="w-full py-2.5 px-4 rounded-full font-semibold text-xs flex items-center justify-center gap-2 transition-all bg-[#16331c] text-white hover:bg-[#1f4527] shadow-xs active:scale-[0.99]"
                  >
                    {suggestedPortal === 'student' ? (
                      <>
                        <GraduationCap size={15} className="text-[#8de459]" />
                        <span>Switch to Student Portal</span>
                        <ArrowRight size={14} className="ml-auto" />
                      </>
                    ) : (
                      <>
                        <Briefcase size={15} className="text-[#8de459]" />
                        <span>Switch to Faculty &amp; Staff Portal</span>
                        <ArrowRight size={14} className="ml-auto" />
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* ─── VIEW 1: EMAIL VERIFICATION REQUIRED SCREEN ─── */}
            {mode === 'verify' && (
              <div className="text-center py-2 space-y-4">
                <div className="w-14 h-14 bg-[#16331c] text-white rounded-2xl flex items-center justify-center mx-auto shadow-sm relative">
                  <Mail size={28} className="text-[#8de459]" />
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-[#8de459] rounded-full border-2 border-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#142417]">Verify Your Email</h2>
                  <p className="text-xs text-[#6e7b6b] mt-1">
                    We sent a confirmation link to:
                  </p>
                  <p className="text-sm font-semibold text-[#16331c] mt-0.5">{registeredEmail}</p>
                </div>
                <div className="p-3.5 bg-[#edf5ea] border border-[#dce8d8] rounded-2xl text-xs text-[#1c3a22] text-left space-y-1.5 leading-relaxed">
                  <p>&bull; Check your inbox and click the verification link.</p>
                  <p>&bull; If you don't see it, check your spam/junk folder.</p>
                  <p>&bull; Once confirmed, return here to sign in.</p>
                </div>
                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendVerification}
                    className="w-full py-3 px-6 rounded-full bg-[#8de459] hover:bg-[#82d64f] text-[#142816] font-semibold text-xs sm:text-sm shadow-xs transition-all active:scale-[0.99] flex items-center justify-center gap-2"
                  >
                    {resending ? 'Sending...' : 'Resend Verification Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange('signin')}
                    className="w-full py-3 px-6 rounded-full bg-[#16331c] hover:bg-[#1f4527] text-white font-semibold text-xs sm:text-sm shadow-sm transition-all active:scale-[0.99]"
                  >
                    Back to Sign In
                  </button>
                </div>
              </div>
            )}

            {/* ─── VIEW 2: FORGOT PASSWORD ─── */}
            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => handleModeChange('signin')}
                    className="p-1.5 rounded-full text-[#5e6b5c] hover:text-[#16331c] hover:bg-[#edf2e9] transition-colors"
                    aria-label="Back to sign in"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <h2 className="text-base font-bold text-[#142417]">
                    Reset Your Password
                  </h2>
                </div>
                <p className="text-xs text-[#6e7b6b] leading-relaxed text-left">
                  Enter the email address associated with your account. We will send you instructions to reset your password.
                </p>

                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-semibold text-[#253928] pl-1">
                    Account Email
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <Mail size={18} />
                    </div>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder={isStudent ? 'student@gmail.com' : 'faculty@college.edu'}
                      required
                      autoComplete="email"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-4 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {forgotSent && (
                  <div className="p-3 bg-[#edf5ea] border border-[#dce8d8] rounded-2xl text-xs text-[#1c3a22] flex items-start gap-2 text-left">
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-[#2b6637]" />
                    <span>If an account exists for this email, reset instructions have been sent.</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-full bg-[#16331c] hover:bg-[#1f4527] active:bg-[#102414] text-white font-semibold text-sm shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>Send Reset Link</span>
                  )}
                </button>

                <button
                  type="button"
                  className="w-full py-3 px-6 rounded-full bg-[#edf2e9] hover:bg-[#e4ebd0] text-[#16331c] font-semibold text-xs transition-colors"
                  onClick={() => handleModeChange('signin')}
                >
                  Cancel and Return to Sign In
                </button>
              </form>
            )}

            {/* ─── VIEW 3: STUDENT REGISTRATION (STUDENT PORTAL ONLY) ─── */}
            {isStudent && mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-semibold text-[#253928] pl-1">
                    Full Name
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <User size={18} />
                    </div>
                    <input
                      type="text"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="e.g. Aakash Sharma"
                      required
                      autoComplete="name"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-4 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-semibold text-[#253928] pl-1">
                    Email Address
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <Mail size={18} />
                    </div>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="student@gmail.com"
                      required
                      autoComplete="email"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-4 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-semibold text-[#253928] pl-1">
                    Roll / Student ID <span className="font-normal text-[#788574]">(Optional)</span>
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <Hash size={18} />
                    </div>
                    <input
                      type="text"
                      value={rollNo}
                      onChange={e => setRollNo(e.target.value)}
                      placeholder="e.g. CS2026-042"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-4 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-semibold text-[#253928] pl-1">
                    Password <span className="font-normal text-[#788574]">(min. 6 characters)</span>
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <Lock size={18} />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      autoComplete="new-password"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-11 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 text-[#788574] hover:text-[#16331c] transition-colors p-1"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-semibold text-[#253928] pl-1">
                    Confirm Password
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <Lock size={18} />
                    </div>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      autoComplete="new-password"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-11 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3.5 text-[#788574] hover:text-[#16331c] transition-colors p-1"
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {/* Primary Action Button (Forest Green Pill) */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 py-3.5 px-6 rounded-full bg-[#16331c] hover:bg-[#1f4527] active:bg-[#102414] text-white font-semibold text-sm sm:text-base shadow-sm transition-all duration-200 active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>Create Student Account</span>
                  )}
                </button>

                {/* DPDP Consent Text */}
                <p className="text-[11px] text-[#717c6e] text-center leading-relaxed px-2">
                  By registering, you acknowledge our{' '}
                  <Link to="/privacy" className="text-[#16331c] underline font-medium hover:text-[#1e4225]">
                    Institutional Data Protection Policy
                  </Link>{' '}
                  pursuant to the DPDP Act 2023.
                </p>

                {/* Bottom Link matching Pinterest style */}
                <p className="text-center text-xs text-[#6e7b6b] pt-1">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => handleModeChange('signin')}
                    className="text-[#16331c] font-bold hover:underline"
                  >
                    Log in
                  </button>
                </p>
              </form>
            )}

            {/* ─── VIEW 4: SIGN IN (STUDENT OR STAFF) ─── */}
            {mode === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-semibold text-[#253928] pl-1">
                    {isStudent ? 'Student Email' : 'Faculty / Staff Email'}
                  </label>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <Mail size={18} />
                    </div>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder={isStudent ? 'student@gmail.com' : 'faculty@college.edu'}
                      required
                      autoComplete="email"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-4 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-left">
                  <div className="flex items-center justify-between pl-1">
                    <label className="block text-xs font-semibold text-[#253928]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => handleModeChange('forgot')}
                      className="text-xs font-medium text-[#16331c] hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <div className="absolute left-4 text-[#788574] pointer-events-none">
                      <Lock size={18} />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      autoComplete="current-password"
                      className="w-full bg-[#fafbf9] border border-[#e2e7de] focus:border-[#16331c] focus:bg-white focus:ring-2 focus:ring-[#8de459]/30 rounded-2xl pl-11 pr-11 py-3 text-sm text-[#142417] placeholder-[#9aa596] outline-none transition-all shadow-2xs"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 text-[#788574] hover:text-[#16331c] transition-colors p-1"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {/* Primary Action Button (Forest Green Pill) */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 py-3.5 px-6 rounded-full bg-[#16331c] hover:bg-[#1f4527] active:bg-[#102414] text-white font-semibold text-sm sm:text-base shadow-sm transition-all duration-200 active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>
                      {isStudent ? 'Sign In to Student Portal' : 'Sign In to Faculty Portal'}
                    </span>
                  )}
                </button>

                {/* Pinterest Reference Divider */}
                <div className="relative my-4 flex items-center justify-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#e8ece4]" />
                  </div>
                  <span className="relative px-3 bg-white text-xs text-[#8c9788] uppercase tracking-wider">
                    or
                  </span>
                </div>

                {/* Secondary Pill Button */}
                {isStudent ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleModeChange('register')}
                      className="w-full py-3 px-6 rounded-full bg-[#8de459] hover:bg-[#82d64f] active:bg-[#77c945] text-[#142816] font-semibold text-xs sm:text-sm shadow-xs transition-all duration-200 active:scale-[0.99] flex items-center justify-center gap-2"
                    >
                      <UserPlus size={16} />
                      <span>Create Student Account</span>
                    </button>

                    <p className="text-center text-xs text-[#6e7b6b] pt-1">
                      Need an account?{' '}
                      <button
                        type="button"
                        onClick={() => handleModeChange('register')}
                        className="text-[#16331c] font-bold hover:underline"
                      >
                        Sign up
                      </button>
                    </p>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handlePortalChange('student')}
                    className="w-full py-3 px-6 rounded-full bg-[#edf2e9] hover:bg-[#e4ebd0] active:bg-[#dbe3c6] text-[#16331c] font-semibold text-xs sm:text-sm transition-all duration-200 active:scale-[0.99] flex items-center justify-center gap-2"
                  >
                    <GraduationCap size={16} className="text-[#16331c]" />
                    <span>Enrolled student? Switch to Student Portal</span>
                  </button>
                )}
              </form>
            )}

            {/* Footer Guidance & Compliance */}
            <div className="mt-6 pt-4 border-t border-[#e8ece4] text-center text-xs text-[#717c6e] space-y-2">
              <p>
                {isStudent
                  ? 'Faculty member or Administrator? Switch to Faculty & Staff above.'
                  : 'Enrolled student? Switch to Student Portal above to sign in or register.'}
              </p>
              <div>
                <Link
                  to="/privacy"
                  className="text-[11px] text-[#5e6b5c] hover:text-[#16331c] underline transition-colors"
                >
                  Institutional Data Protection &amp; Student Privacy Rights (DPDP Act 2023)
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
