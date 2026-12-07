import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { normalizeEmail, validateEmail, validatePassword } from '../../lib/authUtils'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import SoftAurora from '../../components/reactbits/SoftAurora'
import ShinyText from '../../components/reactbits/ShinyText'
import {
  GraduationCap,
  Briefcase,
  Eye,
  EyeOff,
  Mail,
  Phone,
  Lock,
  User,
  Hash,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  LogOut,
  ArrowRight,
  X,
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

  // Toggle between cosmetic Google/Phone landing and temporary Email Login sheet
  const [showEmailModal, setShowEmailModal] = useState(false)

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

  // Configure native status bar to match deep navy atmospheric theme
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
    StatusBar.setBackgroundColor({ color: '#0a1438' }).catch(() => {})
  }, [])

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

  const handleCheckProfile = async () => {
    setCheckingProfile(true)
    try {
      await refreshProfile()
    } finally {
      setCheckingProfile(false)
    }
  }

  const showProfileIssue = Boolean(user && !profile && !loading)

  return (
    <div
      className="min-h-screen min-h-[100dvh] relative bg-brand-900 text-white flex flex-col justify-between overflow-hidden"
      style={{
        paddingTop: 'calc(1.5rem + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'calc(1.25rem + env(safe-area-inset-left, 0px))',
        paddingRight: 'calc(1.25rem + env(safe-area-inset-right, 0px))',
      }}
    >
      {/* Atmospheric Royal Navy Glow Background (React Bits SoftAurora) */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <SoftAurora
          color1="#273A87"
          color2="#3d56b3"
          brightness={1.15}
          speed={0.45}
          scale={1.4}
          enableMouseInteraction={false}
          clickPulse={false}
          opacity={0.95}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-900/35 via-transparent to-brand-900/80" />
      </div>

      {/* Top Spacer / Config Warning */}
      <div className="relative z-10 w-full max-w-md mx-auto">
        {configError && (
          <div className="p-3 bg-amber-950/70 border border-amber-400/40 rounded-2xl flex items-start gap-2.5 text-xs text-amber-100 backdrop-blur-md">
            <AlertCircle size={16} className="text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Configuration Notice</p>
              <p className="opacity-90">{configError}</p>
            </div>
          </div>
        )}
      </div>

      {/* Center Hero Brand */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-2 py-8">
        <div className="p-2.5 rounded-3xl bg-white/95 shadow-xl border border-white/30 mb-5">
          <img
            src="/mes_logo.png"
            alt="MES Mukunddas Lohia College of Engineering logo"
            className="w-16 h-16 object-contain"
          />
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
          <ShinyText
            text="College Companion"
            color="#ffffff"
            shineColor="#DAB56E"
            speed={3}
          />
        </h1>
        <p className="mt-3 text-sm sm:text-base text-white/85 max-w-xs leading-relaxed">
          MES Mukunddas Lohia College of Engineering. Attendance &amp; timetable in one place.
        </p>
      </div>

      {/* Bottom Action Stack: Google + Phone + Small Circle Temporary Email */}
      <div className="relative z-10 w-full max-w-md mx-auto space-y-3 pb-2">
        <button
          type="button"
          onClick={() => toast('Google Sign-In will be enabled soon.')}
          className="w-full min-h-[52px] px-6 rounded-full bg-white text-gray-900 font-semibold text-sm sm:text-base shadow-lg hover:bg-gray-50 active:scale-[0.99] transition-colors flex items-center justify-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-brand-900"
        >
          <GoogleMark />
          <span>Continue with Google</span>
        </button>

        <button
          type="button"
          onClick={() => toast('Phone OTP Sign-In will be enabled soon.')}
          className="w-full min-h-[52px] px-6 rounded-full bg-white text-gray-900 font-semibold text-sm sm:text-base shadow-lg hover:bg-gray-50 active:scale-[0.99] transition-colors flex items-center justify-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-brand-900"
        >
          <Phone size={18} className="text-brand-600" />
          <span>Continue with Phone</span>
        </button>

        {/* Small circle for temporary Email Login access */}
        <div className="pt-2 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowEmailModal(true)}
            aria-label="Temporary Email Sign-In"
            title="Temporary Email Sign-In"
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white backdrop-blur-md flex items-center justify-center transition-colors active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-brand-900"
          >
            <Mail size={18} />
          </button>
          <span className="text-xs text-white/65">Temporary email access</span>
        </div>

        <div className="pt-2 flex items-center justify-center">
          <Link
            to="/privacy"
            className="text-xs text-white/75 hover:text-white underline underline-offset-4 transition-colors text-center"
          >
            Institutional Data Protection Policy (DPDP Act 2023)
          </Link>
        </div>
      </div>

      {/* ─── TEMPORARY EMAIL LOGIN / PROFILE RECOVERY MODAL ─── */}
      {(showEmailModal || showProfileIssue) && (
        <div
          className="fixed inset-0 z-50 bg-brand-900/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Temporary Email Sign-In"
        >
          <div className="relative w-full max-w-md bg-white text-gray-900 rounded-3xl p-6 sm:p-7 shadow-2xl border border-brand-100 my-auto">
            {!showProfileIssue && (
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                aria-label="Close email login"
                className="absolute top-4 right-4 w-11 h-11 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <X size={20} />
              </button>
            )}

            {/* Database Verification Error Screen */}
            {user && !profile && !loading && profileError && profileError !== 'Profile record not found.' ? (
              <div className="text-center py-2 space-y-4">
                <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle size={28} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Database Verification Issue</h2>
                  <p className="text-xs text-gray-600 mt-1">
                    Signed in as <span className="font-semibold">{user.email}</span>
                  </p>
                </div>
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 text-left leading-relaxed">
                  <p>{profileError}</p>
                </div>
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCheckProfile}
                    className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <RefreshCw size={16} className={checkingProfile ? 'motion-safe:animate-spin' : ''} />
                    <span>Retry Verification</span>
                  </button>
                  <button
                    type="button"
                    className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                    onClick={() => signOut()}
                  >
                    <LogOut size={16} />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : user && !profile && !loading && (isProfilePending || profileError === 'Profile record not found.') ? (
              <div className="text-center py-2 space-y-4">
                <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle size={28} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Profile Setup Pending</h2>
                  <p className="text-xs text-gray-600 mt-1">
                    Signed in as <span className="font-semibold">{user.email}</span>, but no college profile was found yet.
                  </p>
                </div>
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCheckProfile}
                    className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <RefreshCw size={16} className={checkingProfile ? 'motion-safe:animate-spin' : ''} />
                    <span>Retry Profile Check</span>
                  </button>
                  <button
                    type="button"
                    className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                    onClick={() => signOut()}
                  >
                    <LogOut size={16} />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-5 pr-8">
                  <h2 className="text-lg font-bold text-gray-900">Temporary Email Access</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Use your existing email credentials while Google &amp; Phone sign-in are being configured.
                  </p>
                </div>

                {/* Portal Switcher (Student vs Staff) */}
                <div className="p-1 rounded-2xl bg-gray-100 border border-gray-200 flex items-center mb-4">
                  <button
                    type="button"
                    onClick={() => handlePortalChange('student')}
                    className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                      isStudent
                        ? 'bg-white text-brand-700 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <GraduationCap size={16} />
                    <span>Student</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePortalChange('staff')}
                    className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                      !isStudent
                        ? 'bg-white text-brand-700 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <Briefcase size={16} />
                    <span>Staff / Faculty</span>
                  </button>
                </div>

                {!isStudent && mode === 'signin' && (
                  <div className="mb-4 p-3 bg-brand-50 border border-brand-100 rounded-2xl flex items-start gap-2.5 text-xs text-brand-800">
                    <ShieldCheck size={16} className="text-brand-600 shrink-0 mt-0.5" />
                    <p>Faculty &amp; Admin accounts are provisioned by college administration.</p>
                  </div>
                )}

                {isStudent && mode !== 'verify' && mode !== 'forgot' && (
                  <div className="flex border-b border-gray-200 mb-4">
                    <button
                      type="button"
                      onClick={() => handleModeChange('signin')}
                      className={`flex-1 min-h-[44px] py-2 text-sm font-semibold text-center border-b-2 transition-colors ${
                        mode === 'signin'
                          ? 'border-brand-600 text-brand-600'
                          : 'border-transparent text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('register')}
                      className={`flex-1 min-h-[44px] py-2 text-sm font-semibold text-center border-b-2 transition-colors ${
                        mode === 'register'
                          ? 'border-brand-600 text-brand-600'
                          : 'border-transparent text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                )}

                {error && (
                  <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle size={15} className="text-red-600 shrink-0 mt-0.5" />
                      <p className="font-semibold">{error}</p>
                    </div>
                    {suggestedPortal && (
                      <button
                        type="button"
                        onClick={() => handlePortalChange(suggestedPortal)}
                        className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                      >
                        <span>
                          {suggestedPortal === 'student'
                            ? 'Switch to Student Portal'
                            : 'Switch to Staff / Faculty Portal'}
                        </span>
                        <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                )}

                {mode === 'verify' && (
                  <div className="text-center py-2 space-y-4">
                    <div className="w-12 h-12 bg-brand-50 text-brand-600 rounded-2xl flex items-center justify-center mx-auto">
                      <Mail size={24} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Check Your Email</h3>
                      <p className="text-xs text-gray-600 mt-1">
                        Verification link sent to <span className="font-semibold">{registeredEmail}</span>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resending}
                      className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs transition-colors disabled:opacity-60"
                    >
                      {resending ? 'Sending...' : 'Resend Verification Email'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('signin')}
                      className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors"
                    >
                      Back to Sign In
                    </button>
                  </div>
                )}

                {mode === 'forgot' && (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleModeChange('signin')}
                        className="w-11 h-11 rounded-full hover:bg-gray-100 text-gray-600 flex items-center justify-center transition-colors"
                        aria-label="Back to sign in"
                      >
                        <ArrowLeft size={18} />
                      </button>
                      <h3 className="text-base font-bold text-gray-900">Reset Password</h3>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-800 mb-1.5">Email Address</label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        placeholder={isStudent ? 'student@gmail.com' : 'faculty@gmail.com'}
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                      />
                    </div>
                    {forgotSent && (
                      <div className="p-3 bg-green-50 border border-green-200 rounded-xl flex items-start gap-2 text-xs text-green-800">
                        <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                        <p>If an account exists for that email, a reset link has been sent.</p>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center"
                    >
                      {submitting ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full motion-safe:animate-spin" />
                      ) : (
                        <span>Send Reset Link</span>
                      )}
                    </button>
                  </form>
                )}

                {mode === 'register' && isStudent && (
                  <form onSubmit={handleRegister} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-800 mb-1">Full Name</label>
                      <div className="relative flex items-center">
                        <User size={16} className="absolute left-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          required
                          autoComplete="name"
                          placeholder="e.g. Aarav Sharma"
                          value={name}
                          onChange={e => setName(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-800 mb-1">Email Address</label>
                      <div className="relative flex items-center">
                        <Mail size={16} className="absolute left-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="student@gmail.com"
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-800 mb-1">
                        Roll Number <span className="font-normal text-gray-500">(Optional)</span>
                      </label>
                      <div className="relative flex items-center">
                        <Hash size={16} className="absolute left-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="e.g. 24CS042"
                          value={rollNo}
                          onChange={e => setRollNo(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-800 mb-1">Password</label>
                      <div className="relative flex items-center">
                        <Lock size={16} className="absolute left-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          placeholder="Minimum 6 characters"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-11 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2 w-9 h-9 flex items-center justify-center text-gray-500 hover:text-gray-800"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-800 mb-1">Confirm Password</label>
                      <div className="relative flex items-center">
                        <Lock size={16} className="absolute left-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          placeholder="Re-enter password"
                          value={confirmPassword}
                          onChange={e => setConfirmPassword(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-11 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-2 w-9 h-9 flex items-center justify-center text-gray-500 hover:text-gray-800"
                          aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                        >
                          {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center"
                    >
                      {submitting ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full motion-safe:animate-spin" />
                      ) : (
                        <span>Create Student Account</span>
                      )}
                    </button>
                  </form>
                )}

                {mode === 'signin' && (
                  <form onSubmit={handleSignIn} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-gray-800 mb-1">Email Address</label>
                      <div className="relative flex items-center">
                        <Mail size={16} className="absolute left-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          placeholder={isStudent ? 'student@gmail.com' : 'faculty@gmail.com'}
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-gray-800">Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotSent(false)
                            handleModeChange('forgot')
                          }}
                          className="text-xs font-medium text-brand-600 hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative flex items-center">
                        <Lock size={16} className="absolute left-3.5 text-gray-400 pointer-events-none" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          placeholder="••••••••"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-11 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2 w-9 h-9 flex items-center justify-center text-gray-500 hover:text-gray-800"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center"
                    >
                      {submitting ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full motion-safe:animate-spin" />
                      ) : (
                        <span>
                          {isStudent ? 'Sign In to Student Portal' : 'Sign In to Faculty Portal'}
                        </span>
                      )}
                    </button>
                  </form>
                )}

                <p className="text-xs text-gray-500 text-center mt-4 leading-relaxed">
                  By continuing, you agree to the{' '}
                  <Link to="/privacy" className="text-brand-600 underline font-medium">
                    Institutional Data Protection Policy
                  </Link>
                  .
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  )
}
