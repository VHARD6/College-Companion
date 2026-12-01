import { ArrowLeft, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

interface Props {
  title: string
  showBack?: boolean
  showLogout?: boolean
  onBack?: () => void
}

export default function TopBar({ title, showBack = false, showLogout = false, onBack }: Props) {
  const navigate = useNavigate()
  const { signOut, profile } = useAuth()

  return (
    <header
      className="sticky top-0 z-30 bg-white border-b border-brand-100 transition-colors"
      style={{
        paddingTop: 'calc(0.75rem + env(safe-area-inset-top, 0px))',
        paddingBottom: '0.75rem',
        paddingLeft: 'calc(1rem + env(safe-area-inset-left, 0px))',
        paddingRight: 'calc(1rem + env(safe-area-inset-right, 0px))',
      }}
    >
      <div className="max-w-4xl mx-auto flex items-center gap-3 w-full">
        {showBack && (
          <button
            type="button"
            onClick={onBack ?? (() => navigate(-1))}
            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl hover:bg-brand-50 text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 transition-colors"
            aria-label="Go back"
          >
            <ArrowLeft size={20} />
          </button>
        )}
        <h1 className="flex-1 text-base sm:text-lg font-semibold text-gray-900 truncate">
          {title}
        </h1>
        {showLogout && profile && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 hidden sm:block truncate max-w-[140px]">
              {profile.name}
            </span>
            <button
              onClick={signOut}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-gray-100 active:bg-gray-200 text-gray-600 transition-colors"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={18} />
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
